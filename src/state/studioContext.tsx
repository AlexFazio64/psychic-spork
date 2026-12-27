import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { transitionBatchRow } from '../domain/batch.ts';
import { computeGridMetrics, type GridMetrics } from '../domain/layout.ts';
import { moveSlotToIndex, shuffleSlots } from '../domain/reorder.ts';
import {
  createDefaultGlobalStyle,
  createDefaultProject,
  createEmptySlot,
  createId,
  type AppSettings,
  type BatchRow,
  type GlobalStyle,
  type GridConfig,
  type ImageSource,
  type Project,
  type ProjectsIndex,
  type SlotItem,
  type SlotStyleOverride,
} from '../domain/types.ts';
import { getLocalAsset } from '../storage/indexedDb.ts';
import {
  bootstrapActiveProject,
  clearAllLocalStorageAppKeys,
  deleteProject,
  loadProject,
  loadProjectsIndex,
  loadSettings,
  saveProject,
  saveSettings,
  shouldAutoOpenOnboarding,
} from '../storage/localStore.ts';

interface StudioState {
  settings: AppSettings;
  projectsIndex: ProjectsIndex;
  project: Project;
  selectedSlotId: string | null;
  previousItemsOrder: string[] | null;
  zoom: number; // 0 = auto-fit preview
  toast: { message: string; tone: 'ok' | 'warn' | 'danger' | 'info' } | null;
  shouldAutoOpenOnboarding: boolean;
}

export type StudioAction =
  | { type: 'SET_SETTINGS'; settings: AppSettings }
  | { type: 'SET_PROJECT'; project: Project; index?: ProjectsIndex }
  | { type: 'SET_PROJECTS_INDEX'; index: ProjectsIndex }
  | { type: 'RENAME_PROJECT'; name: string }
  | { type: 'SELECT_SLOT'; slotId: string | null }
  | { type: 'SET_ZOOM'; zoom: number }
  | { type: 'SET_TOAST'; toast: StudioState['toast'] }
  | { type: 'UPDATE_GRID'; patch: Partial<GridConfig> }
  | { type: 'UPDATE_GLOBAL_STYLE'; patch: Partial<GlobalStyle> }
  | { type: 'ADD_SLOT'; slot: SlotItem; select?: boolean }
  | { type: 'UPDATE_SLOT'; slotId: string; patch: Partial<SlotItem> }
  | { type: 'SET_SLOT_IMAGE'; slotId: string; image: ImageSource | null; status?: SlotItem['status'] }
  | { type: 'UPDATE_SLOT_OVERRIDE'; slotId: string; patch: SlotStyleOverride }
  | { type: 'RESET_SLOT_OVERRIDE'; slotId: string }
  | { type: 'UPDATE_SLOT_CUSTOM_CSS'; slotId: string; css: string }
  | { type: 'REMOVE_SLOT'; slotId: string }
  | { type: 'DUPLICATE_SLOT'; slotId: string }
  | { type: 'REORDER_SLOTS'; fromSlotId: string; toSlotId: string }
  | { type: 'MOVE_SLOT_BY'; slotId: string; delta: -1 | 1 }
  | { type: 'MOVE_SLOT_TO_INDEX'; fromIndex: number; toIndex: number }
  | { type: 'SWAP_SLOTS'; slotAId: string; slotBId: string }
  | { type: 'SHUFFLE_SLOTS' }
  | { type: 'SET_ITEMS_ORDER'; orderedIds: string[] }
  | { type: 'UNDO_ITEMS_ORDER' }
  | { type: 'UPDATE_MOVIE_RUNTIMES'; runtimes: Record<number, number | null> }
  | { type: 'ADD_BATCH_ROWS'; rows: BatchRow[] }
  | {
      type: 'UPDATE_BATCH_ROW';
      rowId: string;
      patch: Partial<Pick<BatchRow, 'status' | 'linkedSlotId' | 'lastError' | 'rawQuery' | 'parsedTitle' | 'parsedYear'>>;
    }
  | { type: 'REMOVE_BATCH_ROW'; rowId: string }
  | { type: 'CLEAR_BATCH_QUEUE' };

function touch(project: Project): Project {
  return { ...project, updatedAt: new Date().toISOString() };
}

function studioReducer(state: StudioState, action: StudioAction): StudioState {
  switch (action.type) {
    case 'SET_SETTINGS':
      return { ...state, settings: action.settings };
    case 'SET_PROJECT':
      return {
        ...state,
        project: action.project,
        projectsIndex: action.index ?? state.projectsIndex,
        selectedSlotId: action.project.items[0]?.slotId ?? null,
        previousItemsOrder: null,
      };
    case 'SET_PROJECTS_INDEX':
      return {
        ...state,
        projectsIndex: action.index,
      };
    case 'RENAME_PROJECT':
      return {
        ...state,
        project: touch({ ...state.project, name: action.name.trim() || 'Senza titolo' }),
      };
    case 'SELECT_SLOT':
      return { ...state, selectedSlotId: action.slotId };
    case 'SET_ZOOM':
      return { ...state, zoom: action.zoom };
    case 'SET_TOAST':
      return { ...state, toast: action.toast };
    case 'UPDATE_GRID':
      return {
        ...state,
        project: touch({
          ...state.project,
          grid: { ...state.project.grid, ...action.patch },
        }),
      };
    case 'UPDATE_GLOBAL_STYLE':
      return {
        ...state,
        project: touch({
          ...state.project,
          globalStyle: { ...state.project.globalStyle, ...action.patch },
        }),
      };
    case 'ADD_SLOT':
      return {
        ...state,
        project: touch({
          ...state.project,
          items: [...state.project.items, action.slot],
        }),
        selectedSlotId: action.select === false ? state.selectedSlotId : action.slot.slotId,
      };
    case 'UPDATE_SLOT':
      return {
        ...state,
        project: touch({
          ...state.project,
          items: state.project.items.map((item) =>
            item.slotId === action.slotId ? { ...item, ...action.patch } : item,
          ),
        }),
      };
    case 'SET_SLOT_IMAGE':
      return {
        ...state,
        project: touch({
          ...state.project,
          items: state.project.items.map((item) =>
            item.slotId === action.slotId
              ? {
                  ...item,
                  image: action.image,
                  status: action.status ?? item.status,
                }
              : item,
          ),
        }),
      };
    case 'UPDATE_SLOT_OVERRIDE':
      return {
        ...state,
        project: touch({
          ...state.project,
          items: state.project.items.map((item) => {
            if (item.slotId !== action.slotId) return item;
            const prev = item.styleOverride;
            return {
              ...item,
              styleOverride: {
                ...prev,
                ...action.patch,
                slotBackground: action.patch.slotBackground
                  ? { ...prev.slotBackground, ...action.patch.slotBackground }
                  : prev.slotBackground,
                slotPadding: action.patch.slotPadding
                  ? { ...prev.slotPadding, ...action.patch.slotPadding }
                  : prev.slotPadding,
                border: action.patch.border
                  ? {
                      ...prev.border,
                      ...action.patch.border,
                      radius: action.patch.border.radius
                        ? { ...prev.border?.radius, ...action.patch.border.radius }
                        : prev.border?.radius,
                    }
                  : prev.border,
                caption: action.patch.caption
                  ? { ...prev.caption, ...action.patch.caption }
                  : prev.caption,
                yearBadge: action.patch.yearBadge
                  ? { ...prev.yearBadge, ...action.patch.yearBadge }
                  : prev.yearBadge,
              },
            };
          }),
        }),
      };
    case 'RESET_SLOT_OVERRIDE':
      return {
        ...state,
        project: touch({
          ...state.project,
          items: state.project.items.map((item) =>
            item.slotId === action.slotId
              ? { ...item, styleOverride: {}, customCss: '' }
              : item,
          ),
        }),
      };
    case 'UPDATE_SLOT_CUSTOM_CSS':
      return {
        ...state,
        project: touch({
          ...state.project,
          items: state.project.items.map((item) =>
            item.slotId === action.slotId ? { ...item, customCss: action.css } : item,
          ),
        }),
      };
    case 'REMOVE_SLOT': {
      const nextItems = state.project.items.filter((i) => i.slotId !== action.slotId);
      const nextSelected =
        state.selectedSlotId === action.slotId ? (nextItems[0]?.slotId ?? null) : state.selectedSlotId;
      return {
        ...state,
        project: touch({ ...state.project, items: nextItems }),
        selectedSlotId: nextSelected,
      };
    }
    case 'DUPLICATE_SLOT': {
      const idx = state.project.items.findIndex((i) => i.slotId === action.slotId);
      if (idx === -1) return state;
      const source = state.project.items[idx]!;
      const copy: SlotItem = {
        ...source,
        slotId: createId('slot'),
        styleOverride: JSON.parse(JSON.stringify(source.styleOverride)),
      };
      const nextItems = [...state.project.items];
      nextItems.splice(idx + 1, 0, copy);
      return {
        ...state,
        project: touch({ ...state.project, items: nextItems }),
        selectedSlotId: copy.slotId,
      };
    }
    case 'REORDER_SLOTS': {
      const { fromSlotId, toSlotId } = action;
      if (fromSlotId === toSlotId) return state;
      const items = [...state.project.items];
      const fromIdx = items.findIndex((i) => i.slotId === fromSlotId);
      const toIdx = items.findIndex((i) => i.slotId === toSlotId);
      if (fromIdx === -1 || toIdx === -1) return state;
      const [moved] = items.splice(fromIdx, 1);
      if (!moved) return state;
      items.splice(toIdx, 0, moved);
      return {
        ...state,
        project: touch({ ...state.project, items }),
      };
    }
    case 'MOVE_SLOT_BY': {
      const { slotId, delta } = action;
      const items = [...state.project.items];
      const idx = items.findIndex((i) => i.slotId === slotId);
      const targetIdx = idx + delta;
      if (idx === -1 || targetIdx < 0 || targetIdx >= items.length) return state;
      const temp = items[idx]!;
      items[idx] = items[targetIdx]!;
      items[targetIdx] = temp;
      return {
        ...state,
        project: touch({ ...state.project, items }),
      };
    }
    case 'MOVE_SLOT_TO_INDEX': {
      const items = moveSlotToIndex(state.project.items, action.fromIndex, action.toIndex);
      if (
        items.every((item, idx) => item.slotId === state.project.items[idx]?.slotId)
      ) {
        return state;
      }
      return {
        ...state,
        project: touch({ ...state.project, items }),
      };
    }
    case 'SWAP_SLOTS': {
      const { slotAId, slotBId } = action;
      if (slotAId === slotBId) return state;
      const items = [...state.project.items];
      const idxA = items.findIndex((i) => i.slotId === slotAId);
      const idxB = items.findIndex((i) => i.slotId === slotBId);
      if (idxA === -1 || idxB === -1) return state;
      const temp = items[idxA]!;
      items[idxA] = items[idxB]!;
      items[idxB] = temp;
      return {
        ...state,
        project: touch({ ...state.project, items }),
      };
    }
    case 'SHUFFLE_SLOTS': {
      if (state.project.items.length <= 1) return state;
      const previousItemsOrder = state.project.items.map((i) => i.slotId);
      const items = shuffleSlots(state.project.items);
      return {
        ...state,
        project: touch({ ...state.project, items }),
        previousItemsOrder,
      };
    }
    case 'SET_ITEMS_ORDER': {
      const byId = new Map(state.project.items.map((item) => [item.slotId, item]));
      const nextItems: SlotItem[] = [];
      for (const id of action.orderedIds) {
        const found = byId.get(id);
        if (found) {
          nextItems.push(found);
          byId.delete(id);
        }
      }
      for (const remaining of byId.values()) {
        nextItems.push(remaining);
      }
      const changed = nextItems.some((item, idx) => item.slotId !== state.project.items[idx]?.slotId);
      if (!changed) return state;
      return {
        ...state,
        project: touch({ ...state.project, items: nextItems }),
        previousItemsOrder: state.project.items.map((i) => i.slotId),
      };
    }
    case 'UNDO_ITEMS_ORDER': {
      if (!state.previousItemsOrder) return state;
      const byId = new Map(state.project.items.map((item) => [item.slotId, item]));
      const restored: SlotItem[] = [];
      for (const id of state.previousItemsOrder) {
        const found = byId.get(id);
        if (found) {
          restored.push(found);
          byId.delete(id);
        }
      }
      for (const remaining of byId.values()) {
        restored.push(remaining);
      }
      return {
        ...state,
        project: touch({ ...state.project, items: restored }),
        previousItemsOrder: null,
      };
    }
    case 'UPDATE_MOVIE_RUNTIMES': {
      let anyChanged = false;
      const nextItems = state.project.items.map((item) => {
        if (!item.tmdb) return item;
        if (!(item.tmdb.id in action.runtimes)) return item;
        const nextRuntime = action.runtimes[item.tmdb.id] ?? null;
        if (item.tmdb.runtime === nextRuntime) return item;
        anyChanged = true;
        return {
          ...item,
          tmdb: { ...item.tmdb, runtime: nextRuntime },
        };
      });
      if (!anyChanged) return state;
      return {
        ...state,
        project: touch({ ...state.project, items: nextItems }),
      };
    }
    case 'ADD_BATCH_ROWS':
      return {
        ...state,
        project: touch({
          ...state.project,
          batchQueue: [...state.project.batchQueue, ...action.rows],
        }),
      };
    case 'UPDATE_BATCH_ROW':
      return {
        ...state,
        project: touch({
          ...state.project,
          batchQueue: transitionBatchRow(state.project.batchQueue, action.rowId, action.patch),
        }),
      };
    case 'REMOVE_BATCH_ROW':
      return {
        ...state,
        project: touch({
          ...state.project,
          batchQueue: state.project.batchQueue.filter((r) => r.id !== action.rowId),
        }),
      };
    case 'CLEAR_BATCH_QUEUE':
      return {
        ...state,
        project: touch({ ...state.project, batchQueue: [] }),
      };
    default:
      return state;
  }
}

interface StudioContextValue {
  state: StudioState;
  metrics: GridMetrics;
  selectedSlot: SlotItem | null;
  localAssetUrls: Record<string, string>;
  dispatch: React.Dispatch<StudioAction>;
  notify: (message: string, tone?: 'ok' | 'warn' | 'danger' | 'info') => void;
  updateSettings: (next: AppSettings) => void;
  createNewProject: (name?: string) => void;
  switchProject: (projectId: string) => void;
  duplicateActiveProject: () => void;
  deleteActiveProject: () => void;
  applyImportedProject: (project: Project) => void;
  resetAllLocalData: () => void;
  registerLocalAssetUrl: (assetId: string, blob: Blob) => string;
  openImagePickerForSlot: (slotId: string, initialTab?: 'tmdb' | 'local' | 'remote' | 'placeholder') => void;
  pickerRequest: { slotId: string; initialTab: 'tmdb' | 'local' | 'remote' | 'placeholder' } | null;
  closeImagePicker: () => void;
  addPlaceholderSlot: (rawQuery?: string, status?: SlotItem['status']) => SlotItem;
  onboardingResetNonce: number;
}

const StudioContext = createContext<StudioContextValue | null>(null);

function initState(): StudioState {
  const settings = loadSettings();
  const autoOpenOnboarding = shouldAutoOpenOnboarding();
  const { index, activeProject } = bootstrapActiveProject();
  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 1024;
  return {
    settings,
    projectsIndex: index,
    project: activeProject,
    selectedSlotId: isMobile ? null : (activeProject.items[0]?.slotId ?? null),
    previousItemsOrder: null,
    zoom: 0,
    toast: null,
    shouldAutoOpenOnboarding: autoOpenOnboarding,
  };
}

export function StudioProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(studioReducer, undefined, initState);
  const [onboardingResetNonce, setOnboardingResetNonce] = useState(0);
  const [localAssetUrls, setLocalAssetUrls] = useState<Record<string, string>>({});
  const objectUrlsRef = useRef<Map<string, string>>(new Map());
  const toastTimerRef = useRef<number | null>(null);
  const [pickerRequest, setPickerRequest] = useState<{
    slotId: string;
    initialTab: 'tmdb' | 'local' | 'remote' | 'placeholder';
  } | null>(null);

  const metrics = useMemo(
    () =>
      computeGridMetrics(
        state.project.grid,
        state.project.globalStyle,
        state.project.items.length,
        state.project.items,
      ),
    [state.project.grid, state.project.globalStyle, state.project.items],
  );

  const selectedSlot = useMemo(
    () => state.project.items.find((i) => i.slotId === state.selectedSlotId) ?? null,
    [state.project.items, state.selectedSlotId],
  );

  // Autosave progetto con debounce in localStorage
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveProject(state.project);
      const updatedIndex = loadProjectsIndex();
      const prevEntry = state.projectsIndex.projects.find((p) => p.id === state.project.id);
      const nextEntry = updatedIndex.projects.find((p) => p.id === state.project.id);
      if (
        updatedIndex.projects.length !== state.projectsIndex.projects.length ||
        updatedIndex.activeProjectId !== state.projectsIndex.activeProjectId ||
        prevEntry?.name !== nextEntry?.name ||
        prevEntry?.itemCount !== nextEntry?.itemCount
      ) {
        dispatch({ type: 'SET_PROJECTS_INDEX', index: updatedIndex });
      }
    }, 260);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.project]);

  // Risoluzione object URL per gli upload locali da IndexedDB
  useEffect(() => {
    let cancelled = false;
    const needed = new Set<string>();
    for (const item of state.project.items) {
      if (item.image?.kind === 'local' && item.image.localAssetId) {
        needed.add(item.image.localAssetId);
      }
    }

    const loadMissing = async () => {
      const additions: Record<string, string> = {};
      for (const assetId of needed) {
        if (objectUrlsRef.current.has(assetId)) continue;
        try {
          const rec = await getLocalAsset(assetId);
          if (!rec || cancelled) continue;
          const url = URL.createObjectURL(rec.blob);
          objectUrlsRef.current.set(assetId, url);
          additions[assetId] = url;
        } catch {
          // ignore missing asset
        }
      }
      if (!cancelled && Object.keys(additions).length > 0) {
        setLocalAssetUrls((prev) => ({ ...prev, ...additions }));
      }
    };

    void loadMissing();
    return () => {
      cancelled = true;
    };
  }, [state.project.items]);

  // Cleanup URL blob on unmount
  useEffect(() => {
    const map = objectUrlsRef.current;
    return () => {
      for (const url of map.values()) {
        URL.revokeObjectURL(url);
      }
      map.clear();
    };
  }, []);

  const notify = useCallback(
    (message: string, tone: 'ok' | 'warn' | 'danger' | 'info' = 'info') => {
      dispatch({ type: 'SET_TOAST', toast: { message, tone } });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => {
        dispatch({ type: 'SET_TOAST', toast: null });
      }, 3600);
    },
    [],
  );

  const updateSettings = useCallback((next: AppSettings) => {
    saveSettings(next);
    dispatch({ type: 'SET_SETTINGS', settings: next });
  }, []);

  const createNewProject = useCallback((name?: string) => {
    const fresh = createDefaultProject(name || `Collage ${new Date().toLocaleDateString('it-IT')}`);
    saveProject(fresh);
    dispatch({ type: 'SET_PROJECT', project: fresh, index: loadProjectsIndex() });
    notify('Nuovo progetto creato.', 'ok');
  }, [notify]);

  const switchProject = useCallback((projectId: string) => {
    const target = loadProject(projectId);
    if (!target) {
      notify('Progetto non trovato.', 'danger');
      return;
    }
    saveProject(target);
    dispatch({ type: 'SET_PROJECT', project: target, index: loadProjectsIndex() });
  }, [notify]);

  const duplicateActiveProject = useCallback(() => {
    const copy: Project = {
      ...JSON.parse(JSON.stringify(state.project)),
      id: createId('proj'),
      name: `${state.project.name} (copia)`,
      updatedAt: new Date().toISOString(),
    };
    saveProject(copy);
    dispatch({ type: 'SET_PROJECT', project: copy, index: loadProjectsIndex() });
    notify('Progetto duplicato.', 'ok');
  }, [notify, state.project]);

  const deleteActiveProject = useCallback(() => {
    deleteProject(state.project.id);
    const { index, activeProject } = bootstrapActiveProject();
    dispatch({ type: 'SET_PROJECT', project: activeProject, index });
    notify('Progetto eliminato.', 'info');
  }, [notify, state.project.id]);

  const applyImportedProject = useCallback((project: Project) => {
    saveProject(project);
    dispatch({ type: 'SET_PROJECT', project, index: loadProjectsIndex() });
    notify(`Progetto "${project.name}" importato.`, 'ok');
  }, [notify]);

  const resetAllLocalData = useCallback(() => {
    for (const url of objectUrlsRef.current.values()) {
      URL.revokeObjectURL(url);
    }
    objectUrlsRef.current.clear();
    setLocalAssetUrls({});
    clearAllLocalStorageAppKeys();
    const { index, activeProject } = bootstrapActiveProject();
    dispatch({
      type: 'SET_SETTINGS',
      settings: loadSettings(),
    });
    dispatch({ type: 'SET_PROJECT', project: activeProject, index });
    dispatch({
      type: 'UPDATE_GLOBAL_STYLE',
      patch: createDefaultGlobalStyle(),
    });
    setOnboardingResetNonce((n) => n + 1);
    notify('Tutti i dati locali sono stati azzerati.', 'info');
  }, [notify]);

  const registerLocalAssetUrl = useCallback((assetId: string, blob: Blob): string => {
    const existing = objectUrlsRef.current.get(assetId);
    if (existing) URL.revokeObjectURL(existing);
    const url = URL.createObjectURL(blob);
    objectUrlsRef.current.set(assetId, url);
    setLocalAssetUrls((prev) => ({ ...prev, [assetId]: url }));
    return url;
  }, []);

  const openImagePickerForSlot = useCallback(
    (slotId: string, initialTab: 'tmdb' | 'local' | 'remote' | 'placeholder' = 'tmdb') => {
      setPickerRequest({ slotId, initialTab });
    },
    [],
  );

  const closeImagePicker = useCallback(() => setPickerRequest(null), []);

  const addPlaceholderSlot = useCallback(
    (rawQuery = '', status: SlotItem['status'] = 'placeholder') => {
      const slot = createEmptySlot(rawQuery, status);
      dispatch({ type: 'ADD_SLOT', slot, select: true });
      return slot;
    },
    [],
  );

  const value = useMemo<StudioContextValue>(
    () => ({
      state,
      metrics,
      selectedSlot,
      localAssetUrls,
      dispatch,
      notify,
      updateSettings,
      createNewProject,
      switchProject,
      duplicateActiveProject,
      deleteActiveProject,
      applyImportedProject,
      resetAllLocalData,
      registerLocalAssetUrl,
      openImagePickerForSlot,
      pickerRequest,
      closeImagePicker,
      addPlaceholderSlot,
      onboardingResetNonce,
    }),
    [
      state,
      metrics,
      selectedSlot,
      localAssetUrls,
      notify,
      updateSettings,
      createNewProject,
      switchProject,
      duplicateActiveProject,
      deleteActiveProject,
      applyImportedProject,
      resetAllLocalData,
      registerLocalAssetUrl,
      openImagePickerForSlot,
      pickerRequest,
      closeImagePicker,
      addPlaceholderSlot,
      onboardingResetNonce,
    ],
  );

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio deve essere usato dentro StudioProvider.');
  return ctx;
}

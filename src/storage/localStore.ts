import { parseProjectJson, sanitizeProjectForExport } from '../domain/schema.ts';
import {
  createDefaultProject,
  createDefaultSettings,
  type AppSettings,
  type Project,
  type ProjectIndexEntry,
  type ProjectsIndex,
} from '../domain/types.ts';

export const SETTINGS_STORAGE_KEY = 'ps_tmdb_settings_v1';
export const PROJECTS_INDEX_KEY = 'ps_projects_index_v1';
export const PROJECT_KEY_PREFIX = 'ps_project_';
export const PROJECT_KEY_SUFFIX = '_v1';
export const ONBOARDING_DONE_KEY = 'ps_onboarding_done_v1';

export function getProjectKey(id: string): string {
  return `${PROJECT_KEY_PREFIX}${id}${PROJECT_KEY_SUFFIX}`;
}

export function isOnboardingDone(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markOnboardingDone(): void {
  try {
    localStorage.setItem(ONBOARDING_DONE_KEY, '1');
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Va chiamata prima di bootstrapActiveProject(). Si apre se l'onboarding
 * non è già stato completato/saltato e non ci sono ancora locandine salvate
 * (0 raccolte oppure una sola raccolta vuota).
 */
export function shouldAutoOpenOnboarding(): boolean {
  if (isOnboardingDone()) return false;
  const { projects } = loadProjectsIndex();
  if (projects.length === 0) return true;
  return projects.length === 1 && projects[0]!.itemCount === 0;
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return createDefaultSettings();
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const defaults = createDefaultSettings();
    const ttl =
      typeof parsed.cacheTtlDays === 'number' && Number.isFinite(parsed.cacheTtlDays)
        ? Math.min(180, Math.max(1, Math.round(parsed.cacheTtlDays)))
        : defaults.cacheTtlDays;

    return {
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : defaults.apiKey,
      authType: parsed.authType === 'v3_key' ? 'v3_key' : 'v4_bearer',
      primaryLanguage:
        typeof parsed.primaryLanguage === 'string' && parsed.primaryLanguage.trim()
          ? parsed.primaryLanguage.trim()
          : defaults.primaryLanguage,
      secondaryLanguage:
        typeof parsed.secondaryLanguage === 'string' && parsed.secondaryLanguage.trim()
          ? parsed.secondaryLanguage.trim()
          : defaults.secondaryLanguage,
      previewQuality: parsed.previewQuality === 'original' ? 'original' : 'balanced',
      cacheTtlDays: ttl,
    };
  } catch {
    return createDefaultSettings();
  }
}

export function saveSettings(settings: AppSettings): void {
  const safe: AppSettings = {
    ...settings,
    cacheTtlDays: Math.min(180, Math.max(1, Math.round(settings.cacheTtlDays || 7))),
  };
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(safe));
}

export function loadProjectsIndex(): ProjectsIndex {
  try {
    const raw = localStorage.getItem(PROJECTS_INDEX_KEY);
    if (!raw) return { activeProjectId: null, projects: [] };
    const parsed = JSON.parse(raw) as Partial<ProjectsIndex>;
    return {
      activeProjectId:
        typeof parsed.activeProjectId === 'string' ? parsed.activeProjectId : null,
      projects: Array.isArray(parsed.projects)
        ? parsed.projects.filter(
            (e): e is ProjectIndexEntry =>
              Boolean(e && typeof e.id === 'string' && typeof e.name === 'string'),
          )
        : [],
    };
  } catch {
    return { activeProjectId: null, projects: [] };
  }
}

export function saveProjectsIndex(index: ProjectsIndex): void {
  localStorage.setItem(PROJECTS_INDEX_KEY, JSON.stringify(index));
}

export function loadProject(id: string): Project | null {
  try {
    const raw = localStorage.getItem(getProjectKey(id));
    if (!raw) return null;
    const result = parseProjectJson(raw);
    return result.ok ? result.project : null;
  } catch {
    return null;
  }
}

export function saveProject(project: Project): void {
  const clean = sanitizeProjectForExport(project);
  localStorage.setItem(getProjectKey(clean.id), JSON.stringify(clean));

  const index = loadProjectsIndex();
  const entry: ProjectIndexEntry = {
    id: clean.id,
    name: clean.name,
    updatedAt: clean.updatedAt,
    itemCount: clean.items.length,
  };
  const exists = index.projects.some((p) => p.id === clean.id);
  const nextProjects = exists
    ? index.projects.map((p) => (p.id === clean.id ? entry : p))
    : [entry, ...index.projects];

  saveProjectsIndex({
    activeProjectId: clean.id,
    projects: nextProjects,
  });
}

export function deleteProject(id: string): void {
  localStorage.removeItem(getProjectKey(id));
  const index = loadProjectsIndex();
  const nextProjects = index.projects.filter((p) => p.id !== id);
  const nextActive =
    index.activeProjectId === id ? (nextProjects[0]?.id ?? null) : index.activeProjectId;
  saveProjectsIndex({
    activeProjectId: nextActive,
    projects: nextProjects,
  });
}

export function loadAllReferencedLocalAssetIds(): Set<string> {
  const ids = new Set<string>();
  const index = loadProjectsIndex();
  for (const entry of index.projects) {
    const proj = loadProject(entry.id);
    if (!proj) continue;
    for (const item of proj.items) {
      if (item.image?.kind === 'local' && item.image.localAssetId) {
        ids.add(item.image.localAssetId);
      }
    }
  }
  return ids;
}

export function bootstrapActiveProject(): { index: ProjectsIndex; activeProject: Project } {
  const index = loadProjectsIndex();
  if (index.activeProjectId) {
    const active = loadProject(index.activeProjectId);
    if (active) {
      return { index, activeProject: active };
    }
  }

  for (const entry of index.projects) {
    const loaded = loadProject(entry.id);
    if (loaded) {
      saveProjectsIndex({ ...index, activeProjectId: loaded.id });
      return { index: { ...index, activeProjectId: loaded.id }, activeProject: loaded };
    }
  }

  const fresh = createDefaultProject('I miei film preferiti');
  saveProject(fresh);
  return {
    index: loadProjectsIndex(),
    activeProject: fresh,
  };
}

export function estimateLocalStorageBytes(): number {
  let total = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key.startsWith('ps_')) {
        const value = localStorage.getItem(key) ?? '';
        // Approssimazione UTF-16 byte size
        total += (key.length + value.length) * 2;
      }
    }
  } catch {
    return 0;
  }
  return total;
}

export function clearAllLocalStorageAppKeys(): void {
  const keysToRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith('ps_')) {
      keysToRemove.push(key);
    }
  }
  for (const key of keysToRemove) {
    localStorage.removeItem(key);
  }
}

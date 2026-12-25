export function ensureCorsImageUrl(url: string): string {
  if (!url || url.startsWith('blob:') || url.startsWith('data:')) return url;
  try {
    const parsed = new URL(url);
    if (parsed.hostname.toLowerCase() === 'image.tmdb.org') {
      parsed.searchParams.delete('nocors');
      if (!parsed.searchParams.has('cors')) {
        parsed.searchParams.set('cors', '1');
      }
      return parsed.toString();
    }
    return url;
  } catch {
    return url;
  }
}

export function toNoCorsFallbackUrl(url: string): string {
  if (!url || url.startsWith('blob:') || url.startsWith('data:')) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      parsed.searchParams.delete('cors');
      parsed.searchParams.set('nocors', '1');
      return parsed.toString();
    }
    return url;
  } catch {
    return url;
  }
}

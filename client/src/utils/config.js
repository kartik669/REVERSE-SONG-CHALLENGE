export const SERVER_URL = String(import.meta.env.VITE_SERVER_URL || '')
  .trim()
  .replace(/\/+$/, '');

/**
 * Resolves a backend API or audio URL against VITE_SERVER_URL when hosted
 * separately (e.g. frontend on Vercel + backend on Render/Railway), or keeps
 * same-origin relative paths in local dev / single-server production.
 */
export function apiUrl(path) {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return SERVER_URL ? `${SERVER_URL}${normalized}` : normalized;
}

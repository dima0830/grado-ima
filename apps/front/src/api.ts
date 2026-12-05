// En desarrollo queda vacío y Vite redirige /api/* a la API local (ver vite.config.ts).
// En producción, VITE_API_URL apunta al servidor donde vive la API.
export const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

export function api(ruta: string, init?: RequestInit) {
  return fetch(`${API_URL}${ruta}`, init);
}

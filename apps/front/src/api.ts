// En desarrollo queda vacío y Vite redirige /api/* a la API local (ver vite.config.ts).
// En producción la API está en cards.droni.vip (fija aquí para no depender de variables del build).
const API_PRODUCCION = "https://cards.droni.vip";
export const API_URL = import.meta.env.DEV
  ? ""
  : (import.meta.env.VITE_API_URL?.trim() || API_PRODUCCION).replace(/\/$/, "");

export function api(ruta: string, init?: RequestInit) {
  return fetch(`${API_URL}${ruta}`, init);
}

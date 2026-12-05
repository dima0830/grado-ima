import path from "node:path";

// En local las variables pueden venir de apps/api/.env (en Docker se pasan con -e).
try {
  process.loadEnvFile(".env");
} catch {
  /* sin .env: se usan las variables del entorno */
}

// Carpeta donde se guardan las fotos y la base de datos.
// En local: apps/api/storage. En Docker: /data (montado como volumen).
export const STORAGE_DIR = path.resolve(process.env.STORAGE_DIR ?? "storage");
export const FOTOS_DIR = path.join(STORAGE_DIR, "fotos");
export const TMP_DIR = path.join(STORAGE_DIR, "tmp");
export const DB_PATH = path.join(STORAGE_DIR, "fotos.db");

export const PORT = Number(process.env.PORT) || 3000;

// El front vive en otro dominio (GitHub Pages). CORS_ORIGIN admite varios separados por coma.
export const ORIGENES = (process.env.CORS_ORIGIN ?? "https://ima.innube.online,http://localhost:5173")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

export const MAX_FOTOS = 10;
export const MAX_MB = 15;

// Clave del panel de moderación. Si no está definida, el panel queda desactivado.
export const MODERADOR_TOKEN = process.env.MODERADOR_TOKEN ?? "";

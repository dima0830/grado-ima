import { mkdirSync } from "node:fs";
import { access, rename } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { FOTOS_DIR, STORAGE_DIR } from "./config.js";
import type { FilaFoto } from "./db.js";

/*
  Versiones reducidas de cada foto, para no mandar originales de varios MB:
  - mini:   para el collage de la pantalla y el panel de moderación
  - grande: para la foto principal de la pantalla del televisor
  Se generan la primera vez que se piden y quedan guardadas en STORAGE_DIR/variantes.
*/
const VARIANTES_DIR = path.join(STORAGE_DIR, "variantes");
mkdirSync(VARIANTES_DIR, { recursive: true });

const TAMANOS = {
  mini: { lado: 480, calidad: 70 },
  grande: { lado: 1920, calidad: 82 },
} as const;
export type Tamano = keyof typeof TAMANOS;
export const esTamano = (v: unknown): v is Tamano => typeof v === "string" && v in TAMANOS;

const enCurso = new Map<string, Promise<string>>();

async function generar(foto: FilaFoto, tam: Tamano, destino: string) {
  const { lado, calidad } = TAMANOS[tam];
  const temporal = `${destino}.${process.pid}.tmp`;
  await sharp(path.join(FOTOS_DIR, foto.archivo))
    .rotate() // respeta la orientación con que se tomó la foto (EXIF)
    .resize(lado, lado, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: calidad })
    .toFile(temporal);
  await rename(temporal, destino);
  return destino;
}

/* Ruta del archivo a servir: la variante, o el original si no se puede generar (p. ej. HEIC). */
export async function archivoVariante(foto: FilaFoto, tam: Tamano): Promise<{ ruta: string; mime: string }> {
  const destino = path.join(VARIANTES_DIR, `${foto.id}-${tam}.webp`);
  try {
    await access(destino);
    return { ruta: destino, mime: "image/webp" };
  } catch {
    /* todavía no existe */
  }
  try {
    let tarea = enCurso.get(destino);
    if (!tarea) {
      tarea = generar(foto, tam, destino).finally(() => enCurso.delete(destino));
      enCurso.set(destino, tarea);
    }
    return { ruta: await tarea, mime: "image/webp" };
  } catch (e) {
    console.warn(`No se pudo generar la variante ${tam} de la foto ${foto.id}:`, (e as Error).message);
    return { ruta: path.join(FOTOS_DIR, foto.archivo), mime: foto.mime };
  }
}

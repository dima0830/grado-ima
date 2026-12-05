import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { DB_PATH, FOTOS_DIR, TMP_DIR } from "./config.js";

mkdirSync(FOTOS_DIR, { recursive: true });
mkdirSync(TMP_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS fotos (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    archivo         TEXT    NOT NULL UNIQUE,
    nombre_original TEXT    NOT NULL,
    mime            TEXT    NOT NULL,
    tamano          INTEGER NOT NULL,
    autor           TEXT,
    graduando       TEXT,
    -- toda foto entra inactiva; un moderador la pasa a 'aprobada' o 'rechazada'
    estado          TEXT    NOT NULL DEFAULT 'inactiva'
                    CHECK (estado IN ('inactiva', 'aprobada', 'rechazada')),
    creada_en       TEXT    NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS fotos_estado ON fotos (estado);
`);

const insertar = db.prepare(`
  INSERT INTO fotos (archivo, nombre_original, mime, tamano, autor, graduando)
  VALUES (?, ?, ?, ?, ?, ?)
`);

export function registrarFoto(f: {
  archivo: string;
  nombreOriginal: string;
  mime: string;
  tamano: number;
  autor: string | null;
  graduando: string | null;
}) {
  insertar.run(f.archivo, f.nombreOriginal, f.mime, f.tamano, f.autor, f.graduando);
}

export const ESTADOS = ["inactiva", "aprobada", "rechazada"] as const;
export type Estado = (typeof ESTADOS)[number];

export type FilaFoto = {
  id: number;
  archivo: string;
  nombre_original: string;
  mime: string;
  tamano: number;
  autor: string | null;
  graduando: string | null;
  estado: Estado;
  creada_en: string;
};

const listar = db.prepare(`SELECT * FROM fotos WHERE estado = ? ORDER BY id DESC LIMIT 500`);
const contar = db.prepare(`SELECT estado, COUNT(*) AS total FROM fotos GROUP BY estado`);
const buscar = db.prepare(`SELECT * FROM fotos WHERE id = ?`);
const cambiar = db.prepare(`UPDATE fotos SET estado = ? WHERE id = ?`);

export const listarFotos = (estado: Estado) => listar.all(estado) as FilaFoto[];
export const buscarFoto = (id: number) => buscar.get(id) as FilaFoto | undefined;
export const cambiarEstado = (id: number, estado: Estado) => cambiar.run(estado, id).changes > 0;
export function contarFotos() {
  const totales: Record<Estado, number> = { inactiva: 0, aprobada: 0, rechazada: 0 };
  for (const f of contar.all() as { estado: Estado; total: number }[]) totales[f.estado] = f.total;
  return totales;
}

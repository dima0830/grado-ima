import { randomUUID } from "node:crypto";
import { open, rename, unlink } from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { FOTOS_DIR, MAX_FOTOS, MAX_MB, TMP_DIR } from "../config.js";
import { buscarFoto, listarFotos, registrarFoto } from "../db.js";
import { archivoVariante, esTamano } from "../variantes.js";

const subida = multer({
  dest: TMP_DIR,
  limits: { files: MAX_FOTOS, fileSize: MAX_MB * 1024 * 1024, fields: 5 },
  fileFilter: (_req, file, cb) => cb(null, file.mimetype.startsWith("image/")),
});

/* El tipo que dice el navegador no es confiable: se revisan los primeros bytes del archivo. */
async function tipoReal(ruta: string): Promise<{ mime: string; ext: string } | null> {
  const fh = await open(ruta, "r");
  const b = Buffer.alloc(16);
  await fh.read(b, 0, 16, 0);
  await fh.close();
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return { mime: "image/png", ext: "png" };
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return { mime: "image/webp", ext: "webp" };
  if (b.toString("ascii", 4, 8) === "ftyp") {
    const marca = b.toString("ascii", 8, 12);
    if (["heic", "heix", "hevc", "heim", "heis", "mif1", "msf1"].includes(marca)) return { mime: "image/heic", ext: "heic" };
  }
  return null;
}

const texto = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 80) : "") || null;

export const fotos = Router();

fotos.post("/", (req, res) => {
  subida.array("fotos", MAX_FOTOS)(req, res, async (err) => {
    const archivos = (req.files as Express.Multer.File[] | undefined) ?? [];
    try {
      if (err instanceof multer.MulterError) {
        const mensajes: Record<string, string> = {
          LIMIT_FILE_SIZE: `Cada foto puede pesar máximo ${MAX_MB} MB.`,
          LIMIT_FILE_COUNT: `Puedes subir máximo ${MAX_FOTOS} fotos a la vez.`,
          LIMIT_UNEXPECTED_FILE: `Puedes subir máximo ${MAX_FOTOS} fotos a la vez.`,
        };
        return res.status(400).json({ error: mensajes[err.code] ?? "No se pudieron recibir las fotos." });
      }
      if (err) throw err;

      const autor = texto(req.body?.autor);
      const graduando = texto(req.body?.graduando);
      let recibidas = 0;

      for (const f of archivos) {
        const tipo = await tipoReal(f.path);
        if (!tipo) continue; // no es una imagen válida: se descarta abajo
        const archivo = `${randomUUID()}.${tipo.ext}`;
        await rename(f.path, path.join(FOTOS_DIR, archivo));
        registrarFoto({
          archivo,
          nombreOriginal: f.originalname.slice(0, 200),
          mime: tipo.mime,
          tamano: f.size,
          autor,
          graduando,
        });
        recibidas++;
      }

      if (!recibidas) return res.status(400).json({ error: "No llegó ninguna foto válida (JPG, PNG, WEBP o HEIC)." });
      res.status(201).json({ recibidas });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "Ocurrió un error guardando las fotos. Intenta de nuevo." });
    } finally {
      // borra lo que haya quedado en tmp (archivos rechazados o un error a medias)
      await Promise.all(archivos.map((f) => unlink(f.path).catch(() => {})));
    }
  });
});

/* ---- Públicas: solo fotos aprobadas, para la pantalla del evento ---- */

fotos.get("/aprobadas", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({
    fotos: listarFotos("aprobada").map((f) => ({
      id: f.id,
      autor: f.autor,
      graduando: f.graduando,
      creada_en: f.creada_en,
    })),
  });
});

// ?tam=mini|grande sirve una versión reducida (WebP); sin tam, el original
fotos.get("/:id/archivo", async (req, res) => {
  const foto = buscarFoto(Number(req.params.id));
  // una foto no aprobada no existe para el público
  if (!foto || foto.estado !== "aprobada") return res.status(404).json({ error: "La foto no existe." });
  const { ruta, mime } = esTamano(req.query.tam)
    ? await archivoVariante(foto, req.query.tam)
    : { ruta: path.join(FOTOS_DIR, foto.archivo), mime: foto.mime };
  res.set("Cache-Control", "public, max-age=300");
  res.type(mime).sendFile(ruta);
});

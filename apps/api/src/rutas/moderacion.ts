import { createHash, timingSafeEqual } from "node:crypto";
import path from "node:path";
import { Router, type RequestHandler } from "express";
import { FOTOS_DIR, MODERADOR_TOKEN } from "../config.js";
import { archivoVariante, esTamano } from "../variantes.js";
import { ESTADOS, buscarFoto, cambiarEstado, contarFotos, listarFotos, type Estado } from "../db.js";

/* Autenticación mínima: cabecera "Authorization: Bearer <MODERADOR_TOKEN>". */
const huella = (t: string) => createHash("sha256").update(t).digest();

const soloModerador: RequestHandler = (req, res, next) => {
  if (!MODERADOR_TOKEN) return res.status(503).json({ error: "El panel de moderación no está configurado." });
  const token = req.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  // se comparan huellas de igual largo para no filtrar información por el tiempo de respuesta
  if (!timingSafeEqual(huella(token), huella(MODERADOR_TOKEN))) {
    return res.status(401).json({ error: "Clave incorrecta." });
  }
  next();
};

const esEstado = (v: unknown): v is Estado => ESTADOS.includes(v as Estado);
const sinCache: RequestHandler = (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
};

export const moderacion = Router();
moderacion.use(soloModerador, sinCache);

// sirve para comprobar la clave al iniciar sesión
moderacion.get("/sesion", (_req, res) => {
  res.json({ ok: true });
});

moderacion.get("/fotos", (req, res) => {
  const estado = esEstado(req.query.estado) ? req.query.estado : "inactiva";
  res.json({ fotos: listarFotos(estado), totales: contarFotos() });
});

moderacion.get("/fotos/:id/archivo", async (req, res) => {
  const foto = buscarFoto(Number(req.params.id));
  if (!foto) return res.status(404).json({ error: "La foto no existe." });
  const { ruta, mime } = esTamano(req.query.tam)
    ? await archivoVariante(foto, req.query.tam)
    : { ruta: path.join(FOTOS_DIR, foto.archivo), mime: foto.mime };
  res.type(mime).sendFile(ruta);
});

moderacion.patch("/fotos/:id", (req, res) => {
  const estado = req.body?.estado;
  if (!esEstado(estado)) return res.status(400).json({ error: `Estado inválido. Usa: ${ESTADOS.join(", ")}.` });
  if (!cambiarEstado(Number(req.params.id), estado)) return res.status(404).json({ error: "La foto no existe." });
  res.json({ ok: true, totales: contarFotos() });
});

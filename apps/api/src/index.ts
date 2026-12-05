import cors from "cors";
import express from "express";
import { MODERADOR_TOKEN, ORIGENES, PORT, STORAGE_DIR } from "./config.js";
import { fotos } from "./rutas/fotos.js";
import { moderacion } from "./rutas/moderacion.js";

const app = express();

app.use(cors({ origin: ORIGENES }));
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.use("/api/fotos", fotos);
app.use("/api/admin", moderacion);

app.listen(PORT, () => {
  console.log(`API escuchando en http://localhost:${PORT} (storage: ${STORAGE_DIR})`);
  if (!MODERADOR_TOKEN) console.warn("MODERADOR_TOKEN no está definido: el panel de moderación está desactivado.");
});

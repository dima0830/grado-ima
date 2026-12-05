import cors from "cors";
import express from "express";

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// El front vive en otro dominio (GitHub Pages): solo se aceptan peticiones de esos orígenes.
// CORS_ORIGIN admite varios separados por coma.
const origenes = (process.env.CORS_ORIGIN ?? "https://ima.innube.online,http://localhost:5173")
  .split(",")
  .map((o) => o.trim());

app.use(cors({ origin: origenes }));
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`API escuchando en http://localhost:${PORT}`);
});

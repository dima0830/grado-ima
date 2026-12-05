import { createApp, type Component } from "vue";
import "./estilos.css";

// Vistas por hash (cada una se carga aparte, solo si se pide):
//   #moderar  → panel de moderación de fotos
//   #pantalla → fotos aprobadas para proyectar en el televisor
//   cualquier otro → la invitación
const vistas: Record<string, () => Promise<{ default: Component }>> = {
  "#moderar": () => import("./Moderar.vue"),
  "#pantalla": () => import("./Pantalla.vue"),
};

async function iniciar() {
  const cargar = vistas[location.hash] ?? (() => import("./App.vue"));
  createApp((await cargar()).default).mount("#app");
}

iniciar();
// recarga solo si se cambia a otra vista (no al saltar a una sección como #fotos)
const vistaInicial = location.hash in vistas ? location.hash : "";
window.addEventListener("hashchange", () => {
  const vista = location.hash in vistas ? location.hash : "";
  if (vista !== vistaInicial) location.reload();
});

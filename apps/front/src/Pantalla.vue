<template>
  <div class="tv" :class="{ 'tv-quieto': quieto }" @mousemove="despertar">
    <!-- fondo: la foto actual, desenfocada, llena toda la pantalla -->
    <TransitionGroup name="tv-fondo" tag="div" class="tv-fondo" aria-hidden="true">
      <img v-if="diapo.url" :key="diapo.clave" :src="urlFoto(diapo.foto.id, 'mini')" alt="" />
    </TransitionGroup>

    <!-- collage: todas las fotos aprobadas regadas detrás de la principal -->
    <Collage
      v-if="fotos.length"
      :fotos="fotos"
      :actual="diapo.url ? diapo.foto.id : undefined"
      :url-mini="(id) => urlFoto(id, 'mini')"
    />
    <div class="tv-velo" aria-hidden="true" />

    <div class="tv-destellos" aria-hidden="true">
      <i v-for="n in 22" :key="n" :style="destello(n)" />
    </div>

    <!-- DIAPOSITIVA -->
    <Transition name="tv">
      <!-- estilo cine: foto grande con acercamiento lento -->
      <section v-if="diapo.tipo === 'cine'" :key="diapo.clave" class="diapo diapo-cine">
        <div class="cine-marco">
          <img :src="diapo.url" alt="" :style="kenBurns(diapo.n)" />
        </div>
        <p v-if="pie(diapo.foto)" class="cine-pie">
          <span v-if="diapo.foto.nueva" class="tv-nueva">Nueva</span>
          {{ pie(diapo.foto) }}
        </p>
      </section>

      <!-- estilo polaroid: foto enmarcada, un poco girada -->
      <section v-else-if="diapo.tipo === 'polaroid'" :key="diapo.clave" class="diapo diapo-polaroid">
        <figure :style="{ '--giro': `${diapo.giro}deg` }">
          <span v-if="diapo.foto.nueva" class="tv-nueva">Nueva</span>
          <img :src="diapo.url" alt="" />
          <figcaption>{{ pie(diapo.foto) || `Promoción ${datos.promocion}` }}</figcaption>
        </figure>
      </section>

      <!-- tarjeta intermedia -->
      <section v-else-if="diapo.tipo === 'intermedio'" key="intermedio" class="diapo diapo-texto">
        <img class="texto-logo" :src="logo" :alt="datos.institucion" />
        <p class="texto-pre">Ceremonia de Graduación</p>
        <h1 class="texto-titulo">¡Felicitaciones, graduandos!</h1>
        <div class="filete" aria-hidden="true"><span /></div>
        <p class="texto-sub">Promoción {{ datos.promocion }} · {{ datos.titulo }}</p>
      </section>

      <!-- sin fotos todavía -->
      <section v-else key="espera" class="diapo diapo-texto">
        <img class="texto-logo" :src="logo" :alt="datos.institucion" />
        <h1 class="texto-titulo">Comparte tus fotos</h1>
        <p class="texto-sub">Muy pronto verás aquí los mejores momentos de la ceremonia</p>
        <div v-if="qr" class="espera-qr" v-html="qr" />
        <p class="texto-sub texto-chico">Escanea el código, abre la invitación y sube tus fotos</p>
      </section>
    </Transition>

    <!-- MARCA (arriba a la izquierda) -->
    <header class="tv-marca">
      <img :src="logo" alt="" />
      <div>
        <strong>Graduación {{ datos.promocion }}</strong>
        <span>{{ datos.institucion }}</span>
      </div>
    </header>

    <!-- QR (abajo a la derecha) -->
    <aside v-if="qr && diapo.tipo !== 'espera'" class="tv-qr">
      <div v-html="qr" />
      <p>Comparte tus fotos<span>Escanea y súbelas desde la invitación</span></p>
    </aside>

    <p v-if="fotos.length" class="tv-contador">
      <b>{{ fotos.length }}</b> {{ fotos.length === 1 ? "momento compartido" : "momentos compartidos" }}
    </p>

    <button v-show="!quieto" class="tv-pantalla-completa" type="button" @click="pantallaCompleta">
      {{ completa ? "Salir de pantalla completa" : "Pantalla completa" }}
    </button>
  </div>
</template>

<script setup lang="ts">
import QRCode from "qrcode";
import { onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { API_URL, api } from "./api";
import { datos } from "./datos";
import Collage from "./components/Collage.vue";
import logo from "./assets/img/logo-ima-bandera.svg";

/* ---------- ajustes ---------- */
const DURACION_FOTO = 9000; // ms que se ve cada foto
const DURACION_INTERMEDIO = 7000;
const CADA_CUANTAS_INTERMEDIO = 10; // una tarjeta de felicitación cada N fotos
const REVISAR_CADA = 15000; // ms entre consultas de fotos nuevas
// el QR lleva a la sección de fotos de la invitación
const ENLACE_SUBIR = `${location.origin}${location.pathname}#fotos`;

type Foto = { id: number; autor: string | null; graduando: string | null; nueva?: boolean };
type Diapo =
  | { tipo: "cine"; clave: string; foto: Foto; url: string; n: number }
  | { tipo: "polaroid"; clave: string; foto: Foto; url: string; giro: number }
  | { tipo: "intermedio" | "espera"; clave: string; url?: undefined };

const fotos = ref<Foto[]>([]);
const diapo = shallowRef<Diapo>({ tipo: "espera", clave: "espera" });
const qr = ref("");
const quieto = ref(false);
const completa = ref(false);

let cola: Foto[] = []; // orden de la ronda actual
let prioridad: Foto[] = []; // recién aprobadas: salen antes que las demás
let conocidas = new Set<number>();
let mostradas = 0;
let ultimaId: number | undefined;
let temporizador: number | undefined;
let revisor: number | undefined;
let detenido = false;
let avanzando = false;

// mini (~480 px) para el collage y el fondo; grande (~1920 px) para la foto principal
const urlFoto = (id: number, tam: "mini" | "grande") => `${API_URL}/api/fotos/${id}/archivo?tam=${tam}`;

const pie = (f: Foto) =>
  [f.autor && `Compartida por ${f.autor}`, f.graduando && `Familia de ${f.graduando}`].filter(Boolean).join(" · ");

/* ---------- fotos aprobadas ---------- */
async function revisar() {
  try {
    const r = await api("/api/fotos/aprobadas");
    if (!r.ok) return;
    const lista = ((await r.json()) as { fotos: Foto[] }).fotos;
    const ids = new Set(lista.map((f) => f.id));
    const primeraVez = conocidas.size === 0 && fotos.value.length === 0;

    // las que dejaron de estar aprobadas salen de inmediato
    cola = cola.filter((f) => ids.has(f.id));
    prioridad = prioridad.filter((f) => ids.has(f.id));

    const nuevas = lista.filter((f) => !conocidas.has(f.id));
    if (!primeraVez) {
      // de la más antigua a la más reciente
      prioridad.push(...nuevas.reverse().map((f) => ({ ...f, nueva: true })));
    }
    fotos.value = lista;
    conocidas = ids;

    // si estaba esperando y ya hay fotos, arranca enseguida
    if (diapo.value.tipo === "espera" && lista.length) programar(300);
  } catch {
    /* sin conexión: se sigue con lo que ya hay */
  }
}

function barajar<T>(arr: T[]) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function elegir(): Foto | undefined {
  if (prioridad.length) return prioridad.shift();
  if (!cola.length) {
    cola = barajar(fotos.value);
    // que no se repita la misma foto al empezar una ronda nueva
    if (cola.length > 1 && cola[0].id === ultimaId) cola.push(cola.shift()!);
  }
  return cola.shift();
}

function precargar(url: string) {
  return new Promise<void>((ok, falla) => {
    const img = new Image();
    const limite = setTimeout(() => falla(new Error("tiempo")), 20000);
    img.onload = () => {
      clearTimeout(limite);
      img.decode().then(ok, ok);
    };
    img.onerror = () => {
      clearTimeout(limite);
      falla(new Error("error"));
    };
    img.src = url;
  });
}

/* ---------- carrusel ---------- */
function programar(ms: number) {
  clearTimeout(temporizador);
  if (!detenido) temporizador = window.setTimeout(siguiente, ms);
}

async function siguiente() {
  if (avanzando) return;
  avanzando = true;
  try {
    await avanzar();
  } finally {
    avanzando = false;
  }
}

async function avanzar() {
  if (!fotos.value.length && !prioridad.length) {
    diapo.value = { tipo: "espera", clave: "espera" };
    return programar(REVISAR_CADA);
  }

  if (mostradas > 0 && mostradas % CADA_CUANTAS_INTERMEDIO === 0 && diapo.value.tipo !== "intermedio") {
    diapo.value = { tipo: "intermedio", clave: `intermedio-${mostradas}` };
    return programar(DURACION_INTERMEDIO);
  }

  const foto = elegir();
  if (!foto) return programar(1000);
  const url = urlFoto(foto.id, "grande");
  try {
    await precargar(url);
  } catch {
    return programar(500); // no cargó: se pasa a la siguiente
  }
  if (detenido) return;

  mostradas++;
  ultimaId = foto.id;
  const clave = `${foto.id}-${mostradas}`;
  // se alternan los estilos: dos de cine por cada polaroid
  diapo.value =
    mostradas % 3 === 0
      ? { tipo: "polaroid", clave, foto, url, giro: [-3, 2.5, -1.5, 3][mostradas % 4] }
      : { tipo: "cine", clave, foto, url, n: mostradas };
  programar(DURACION_FOTO);
}

/* movimiento lento (efecto Ken Burns), distinto en cada foto */
const recorridos = [
  ["scale(1) translate(0, 0)", "scale(1.12) translate(-2%, -1.5%)"],
  ["scale(1.12) translate(2%, 1%)", "scale(1) translate(0, 0)"],
  ["scale(1.02) translate(-2%, 1%)", "scale(1.12) translate(2%, -1%)"],
  ["scale(1.12) translate(0, -2%)", "scale(1.02) translate(0, 1.5%)"],
];
function kenBurns(n: number) {
  const [desde, hasta] = recorridos[n % recorridos.length];
  return { "--desde": desde, "--hasta": hasta, "--duracion": `${DURACION_FOTO + 2500}ms` };
}

/* puntitos dorados que suben (posiciones fijas, sin azar) */
function destello(n: number) {
  return {
    left: `${(n * 41) % 100}%`,
    animationDelay: `${-(n * 1.9) % 14}s`,
    animationDuration: `${11 + (n % 6)}s`,
    transform: `scale(${0.5 + (n % 4) * 0.3})`,
  };
}

/* ---------- televisor: cursor, pantalla completa y que no se apague ---------- */
let dormir: number | undefined;
function despertar() {
  quieto.value = false;
  clearTimeout(dormir);
  dormir = window.setTimeout(() => (quieto.value = true), 3000);
}

function pantallaCompleta() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
}
const alCambiarCompleta = () => (completa.value = !!document.fullscreenElement);

let candado: { release(): Promise<void> } | undefined;
async function mantenerEncendida() {
  try {
    candado = await (navigator as any).wakeLock?.request("screen");
  } catch {
    /* el navegador no lo permite: no pasa nada */
  }
}
const alVolver = () => {
  if (document.visibilityState === "visible") mantenerEncendida();
};

onMounted(async () => {
  document.title = "Fotos · Graduación IMA 2026";
  despertar();
  mantenerEncendida();
  document.addEventListener("visibilitychange", alVolver);
  document.addEventListener("fullscreenchange", alCambiarCompleta);

  QRCode.toString(ENLACE_SUBIR, {
    type: "svg",
    margin: 1,
    errorCorrectionLevel: "M",
    color: { dark: "#0d1530", light: "#f4f1ea" },
  }).then((svg) => (qr.value = svg));

  await revisar();
  revisor = window.setInterval(revisar, REVISAR_CADA);
  siguiente();
});

onBeforeUnmount(() => {
  detenido = true;
  clearTimeout(temporizador);
  clearTimeout(dormir);
  clearInterval(revisor);
  candado?.release().catch(() => {});
  document.removeEventListener("visibilitychange", alVolver);
  document.removeEventListener("fullscreenchange", alCambiarCompleta);
});
</script>

<style scoped>
.tv {
  position: fixed;
  inset: 0;
  overflow: hidden;
  background: var(--azul-noche);
  /* todo escala con el tamaño del televisor (16:9 o más ancho) */
  font-size: clamp(12px, min(1.25vw, 2.2vh), 28px);
}
.tv-quieto, .tv-quieto * { cursor: none; }

/* ---------- fondo ---------- */
.tv-fondo, .tv-fondo img, .tv-velo { position: absolute; inset: 0; }
.tv-fondo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: blur(40px) saturate(1.2) brightness(0.55);
  transform: scale(1.2);
}
.tv-fondo-enter-active, .tv-fondo-leave-active { transition: opacity 2.4s ease; }
.tv-fondo-enter-from, .tv-fondo-leave-to { opacity: 0; }
.tv-velo {
  background:
    radial-gradient(60% 65% at 50% 48%, rgba(13, 21, 48, 0.55) 0%, rgba(13, 21, 48, 0.15) 70%, transparent 100%),
    radial-gradient(120% 90% at 50% 50%, transparent 45%, rgba(13, 21, 48, 0.7) 100%),
    linear-gradient(180deg, rgba(13, 21, 48, 0.55) 0%, transparent 22%, transparent 70%, rgba(13, 21, 48, 0.9) 100%);
}

.tv-destellos { position: absolute; inset: 0; pointer-events: none; }
.tv-destellos i {
  position: absolute;
  bottom: -10px;
  width: 0.3em;
  height: 0.3em;
  border-radius: 50%;
  background: var(--oro-claro);
  box-shadow: 0 0 0.6em var(--oro);
  opacity: 0;
  animation: tv-subir linear infinite;
}

/* ---------- diapositivas ---------- */
.diapo { position: absolute; inset: 0; display: grid; place-items: center; }

/* cine */
.cine-marco {
  overflow: hidden;
  border-radius: 0.6em;
  box-shadow: 0 2em 5em rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(216, 180, 106, 0.25);
}
.cine-marco img {
  display: block;
  max-width: 78vw;
  max-height: 70vh;
  animation: tv-ken var(--duracion) linear both;
}
.cine-pie {
  position: absolute;
  left: 50%;
  bottom: 4.5vh;
  display: flex;
  align-items: center;
  gap: 0.8em;
  max-width: 60vw;
  padding: 0.6em 1.4em;
  font-family: var(--serif);
  font-style: italic;
  font-size: 1.5em;
  color: var(--texto);
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
  background: rgba(13, 21, 48, 0.55);
  border: 1px solid var(--oro-linea);
  border-radius: 999px;
  backdrop-filter: blur(8px);
  transform: translateX(-50%);
  animation: tv-pie 1.2s 1.4s both;
}

/* polaroid */
.diapo-polaroid figure {
  position: relative;
  padding: 1.1em 1.1em 0;
  background: #fbf8f1;
  border-radius: 0.3em;
  box-shadow: 0 2.5em 5em rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(216, 180, 106, 0.4);
  transform: rotate(var(--giro));
}
.diapo-polaroid img { display: block; max-width: 60vw; max-height: 56vh; }
.diapo-polaroid figcaption {
  max-width: 60vw;
  padding: 0.7em 0.5em 0.9em;
  font-family: var(--serif);
  font-style: italic;
  font-size: 1.5em;
  text-align: center;
  color: #2a2f45;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.diapo-polaroid .tv-nueva { position: absolute; top: -0.9em; right: -0.9em; z-index: 1; }

.tv-nueva {
  flex: none;
  padding: 0.35em 0.9em;
  font-family: var(--sans);
  font-style: normal;
  font-size: 0.6em;
  font-weight: 600;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--azul-noche);
  background: linear-gradient(135deg, var(--oro-claro), var(--oro));
  border-radius: 999px;
}

/* tarjetas de texto */
.diapo-texto { align-content: center; gap: 0.6em; text-align: center; }
.texto-logo { width: 16em; margin-bottom: 1.5em; filter: drop-shadow(0 1em 2em rgba(0, 0, 0, 0.5)); animation: tv-ondear 5s ease-in-out infinite; }
.texto-pre { font-family: var(--serif); font-style: italic; font-size: 2em; color: var(--texto); }
.texto-titulo {
  font-family: var(--serif);
  font-weight: 300;
  font-size: 4.6em;
  line-height: 1.1;
  background: linear-gradient(100deg, #b8923f 0%, var(--oro-claro) 35%, #fff4d6 50%, var(--oro-claro) 65%, #b8923f 100%);
  background-size: 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: brillo 6s ease-in-out infinite;
}
.texto-sub { font-size: 1.15em; letter-spacing: 0.12em; color: var(--texto-suave); }
.texto-chico { font-size: 0.95em; }
.diapo-texto .filete { margin: 0.6em 0; }
.espera-qr { width: 13em; margin: 1.5em auto 0.5em; padding: 0.6em; background: #f4f1ea; border-radius: 0.8em; }
.espera-qr :deep(svg) { display: block; width: 100%; height: auto; }

/* ---------- transición entre diapositivas (las dos se cruzan) ---------- */
.tv-enter-active, .tv-leave-active { transition: opacity 1.6s ease, transform 1.6s cubic-bezier(0.22, 0.8, 0.2, 1), filter 1.6s ease; }
.tv-enter-from, .tv-leave-to { opacity: 0; }

.tv-enter-from.diapo-cine { transform: scale(1.06); filter: blur(10px); }
.tv-leave-to.diapo-cine { transform: scale(0.96); filter: blur(6px); }

.tv-enter-from.diapo-polaroid { transform: translateY(-8vh) rotate(-6deg) scale(1.1); }
.tv-leave-to.diapo-polaroid { transform: translateY(6vh) rotate(4deg) scale(0.92); }

.tv-enter-from.diapo-texto { transform: translateY(3vh); filter: blur(8px); }
.tv-leave-to.diapo-texto { transform: translateY(-3vh); filter: blur(8px); }

/* ---------- elementos fijos ---------- */
.tv-marca {
  position: absolute;
  top: 3.5vh;
  left: 3vw;
  display: flex;
  align-items: center;
  gap: 0.9em;
}
.tv-marca img { width: 6em; filter: drop-shadow(0 0.4em 0.8em rgba(0, 0, 0, 0.5)); }
.tv-marca div { display: grid; line-height: 1.25; }
.tv-marca strong { font-family: var(--serif); font-size: 1.5em; font-weight: 500; color: var(--oro-claro); }
.tv-marca span { font-size: 0.7em; letter-spacing: 0.22em; text-transform: uppercase; color: var(--texto-suave); }

.tv-qr {
  position: absolute;
  right: 2.5vw;
  bottom: 3.5vh;
  display: flex;
  align-items: center;
  gap: 0.9em;
  padding: 0.7em 1.1em 0.7em 0.7em;
  background: rgba(13, 21, 48, 0.7);
  border: 1px solid var(--oro-linea);
  border-radius: 1em;
  backdrop-filter: blur(8px);
}
.tv-qr > div { width: 6.5em; padding: 0.25em; background: #f4f1ea; border-radius: 0.4em; }
.tv-qr :deep(svg) { display: block; width: 100%; height: auto; }
.tv-qr p { display: grid; gap: 0.25em; font-family: var(--serif); font-size: 1.3em; color: var(--oro-claro); }
.tv-qr p span { max-width: 13em; font-family: var(--sans); font-size: 0.5em; line-height: 1.4; letter-spacing: 0.08em; color: var(--texto-suave); }

.tv-contador {
  position: absolute;
  top: 4.5vh;
  right: 3vw;
  font-size: 0.8em;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--texto-suave);
}
.tv-contador b { font-family: var(--serif); font-size: 1.8em; font-weight: 500; letter-spacing: 0; color: var(--oro-claro); }

.tv-pantalla-completa {
  position: absolute;
  left: 3vw;
  bottom: 3.5vh;
  padding: 0.6em 1.2em;
  font: inherit;
  font-size: 0.75em;
  color: var(--oro-claro);
  background: rgba(13, 21, 48, 0.7);
  border: 1px solid var(--oro-linea);
  border-radius: 999px;
  cursor: pointer;
}

@keyframes tv-ken { from { transform: var(--desde); } to { transform: var(--hasta); } }
@keyframes tv-pie { from { opacity: 0; translate: 0 1em; } to { opacity: 1; translate: 0 0; } }
@keyframes tv-subir {
  0% { opacity: 0; translate: 0 0; }
  15% { opacity: 0.7; }
  100% { opacity: 0; translate: 0 -105vh; }
}
@keyframes tv-ondear {
  0%, 100% { transform: rotate(0deg) translateY(0); }
  50% { transform: rotate(-1.5deg) translateY(-0.3em); }
}
</style>

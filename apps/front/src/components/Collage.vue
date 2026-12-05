<template>
  <!-- Fondo de la pantalla: todas las fotos aprobadas regadas como polaroids sobre una mesa -->
  <div class="collage" aria-hidden="true">
    <div
      v-for="(c, i) in casillas"
      :key="i"
      class="casilla"
      :class="{ actual: c.foto?.id === actual }"
      :style="{
        left: `${c.x}%`,
        top: `${c.y}%`,
        width: `${c.ancho}vh`,
        '--giro': `${c.giro}deg`,
        '--retraso': `${-c.retraso}s`,
        zIndex: c.capa,
      }"
    >
      <Transition name="ficha">
        <figure v-if="c.foto" :key="`${c.foto.id}-${c.version}`" class="ficha">
          <img :src="urlMini(c.foto.id)" alt="" decoding="async" />
        </figure>
      </Transition>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, watch } from "vue";

type Foto = { id: number };
type Casilla = {
  x: number; // % del ancho
  y: number; // % del alto
  ancho: number; // vh (el alto manda: así cabe igual en cualquier televisor)
  giro: number; // grados
  retraso: number; // s, para que no floten todas a la vez
  capa: number;
  foto?: Foto;
  version: number; // cambia para animar aunque se repita la misma foto
};

const props = defineProps<{
  fotos: Foto[];
  actual?: number; // la foto que está al frente se resalta en el collage
  urlMini: (id: number) => string;
}>();

const COLUMNAS = 8;
const FILAS = 4;
const CAMBIAR_CADA = 3500; // ms: una foto del collage se cambia por otra

const azar = (min: number, max: number) => min + Math.random() * (max - min);

/* una casilla por celda de una cuadrícula, movida y girada al azar para que se vean "regadas" */
const casillas = reactive<Casilla[]>(
  Array.from({ length: COLUMNAS * FILAS }, (_, i) => {
    const col = i % COLUMNAS;
    const fila = Math.floor(i / COLUMNAS);
    return {
      x: ((col + 0.5 + azar(-0.35, 0.35)) / COLUMNAS) * 108 - 4,
      y: ((fila + 0.5 + azar(-0.3, 0.3)) / FILAS) * 110 - 5,
      ancho: azar(15, 19),
      giro: azar(-14, 14),
      retraso: azar(0, 20),
      capa: Math.floor(azar(1, 10)),
      version: 0,
    };
  }),
);

function barajar<T>(arr: T[]) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function poner(c: Casilla, foto: Foto | undefined) {
  c.foto = foto;
  c.version++;
}

/* reparte las fotos en las casillas; si son pocas, se repiten */
function repartir() {
  if (!props.fotos.length) return casillas.forEach((c) => poner(c, undefined));
  let mazo: Foto[] = [];
  for (const c of barajar(casillas)) {
    if (!mazo.length) mazo = barajar(props.fotos);
    poner(c, mazo.pop());
  }
}

/* ajusta el collage cuando cambian las fotos aprobadas, sin rehacerlo todo */
function sincronizar(nuevas: Foto[], anteriores: Foto[] = []) {
  const ids = new Set(nuevas.map((f) => f.id));
  const antes = new Set(anteriores.map((f) => f.id));
  if (!anteriores.length || !casillas.some((c) => c.foto)) return repartir();
  if (!nuevas.length) return casillas.forEach((c) => poner(c, undefined));

  // las que ya no están aprobadas salen
  for (const c of casillas) {
    if (c.foto && !ids.has(c.foto.id)) poner(c, menosVista());
  }
  // las recién aprobadas caen sobre la mesa, en el lugar de una foto repetida si la hay
  for (const f of nuevas.filter((f) => !antes.has(f.id))) {
    poner(casillaParaReemplazar(), f);
  }
}

function conteo() {
  const veces = new Map<number, number>();
  for (const c of casillas) if (c.foto) veces.set(c.foto.id, (veces.get(c.foto.id) ?? 0) + 1);
  return veces;
}

/* la foto aprobada que menos aparece en el collage (las que no están, primero) */
function menosVista(): Foto | undefined {
  const veces = conteo();
  const orden = barajar(props.fotos).sort((a, b) => (veces.get(a.id) ?? 0) - (veces.get(b.id) ?? 0));
  return orden[0];
}

/* una casilla vacía, o una cuya foto esté repetida, o cualquiera */
function casillaParaReemplazar() {
  const veces = conteo();
  const candidatas = barajar(casillas);
  return (
    candidatas.find((c) => !c.foto) ??
    candidatas.find((c) => c.foto && (veces.get(c.foto.id) ?? 0) > 1 && c.foto.id !== props.actual) ??
    candidatas[0]
  );
}

/* cada tanto, una foto del collage se cambia por otra para que se sienta vivo */
let reloj: number | undefined;
function cambiarUna() {
  if (props.fotos.length < 2) return;
  const c = barajar(casillas).find((c) => c.foto?.id !== props.actual);
  if (!c) return;
  const otra = menosVista();
  if (otra && otra.id !== c.foto?.id) poner(c, otra);
}

watch(
  () => props.fotos,
  (nuevas, anteriores) => sincronizar(nuevas, anteriores),
);

onMounted(() => {
  repartir();
  reloj = window.setInterval(cambiarUna, CAMBIAR_CADA);
});
onBeforeUnmount(() => clearInterval(reloj));
</script>

<style scoped>
.collage { position: absolute; inset: 0; z-index: 0; overflow: hidden; } /* capa propia: siempre detrás */

.casilla {
  position: absolute;
  aspect-ratio: 4 / 5;
  transform: translate(-50%, -50%) rotate(var(--giro));
}

.ficha {
  position: absolute;
  inset: 0;
  margin: 0;
  padding: 4% 4% 16%;
  background: #f6f1e6;
  border-radius: 2px;
  box-shadow: 0 0.8vw 2vw rgba(0, 0, 0, 0.55);
  filter: brightness(0.5) saturate(0.85);
  animation: flotar 18s ease-in-out infinite;
  animation-delay: var(--retraso);
  transition: filter 1.2s ease, box-shadow 1.2s ease;
}
.ficha img { display: block; width: 100%; height: 100%; object-fit: cover; }

/* la foto que está al frente se ilumina también en el collage */
.actual .ficha {
  filter: brightness(0.9) saturate(1);
  box-shadow: 0 0.8vw 2vw rgba(0, 0, 0, 0.55), 0 0 0 0.25vw var(--oro), 0 0 2.5vw rgba(216, 180, 106, 0.55);
}

/* una foto que llega cae sobre la mesa; la que se va se desvanece */
.ficha-enter-active { transition: opacity 0.9s ease, transform 1.1s cubic-bezier(0.2, 0.9, 0.3, 1.25); }
.ficha-leave-active { transition: opacity 1.2s ease; }
.ficha-enter-from { opacity: 0; transform: scale(1.5) rotate(12deg); }
.ficha-leave-to { opacity: 0; }

@keyframes flotar {
  0%, 100% { translate: 0 0; rotate: 0deg; }
  50% { translate: 0.3vw -0.5vw; rotate: 1.5deg; }
}
</style>

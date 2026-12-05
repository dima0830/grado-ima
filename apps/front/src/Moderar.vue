<template>
  <main class="mod">
    <!-- INICIO DE SESIÓN -->
    <form v-if="!token" class="mod-login" @submit.prevent="entrar">
      <h1>Moderación de fotos</h1>
      <label class="subir-campo">
        <span>Clave de moderador</span>
        <input v-model="clave" type="password" autocomplete="current-password" required autofocus />
      </label>
      <p v-if="error" class="subir-mensaje error" role="alert">{{ error }}</p>
      <button class="boton boton-oro" type="submit" :disabled="cargando">
        {{ cargando ? "Verificando…" : "Entrar" }}
      </button>
    </form>

    <!-- PANEL -->
    <template v-else>
      <header class="mod-cabecera">
        <h1>Moderación de fotos</h1>
        <button class="boton boton-linea" type="button" @click="salir">Salir</button>
      </header>

      <nav class="mod-pestanas" aria-label="Estado">
        <button
          v-for="p in pestanas"
          :key="p.estado"
          type="button"
          :class="{ activa: estado === p.estado }"
          :aria-pressed="estado === p.estado"
          @click="ver(p.estado)"
        >
          {{ p.titulo }} <b>{{ totales[p.estado] }}</b>
        </button>
      </nav>

      <p v-if="error" class="subir-mensaje error" role="alert">{{ error }}</p>
      <p v-else-if="cargando && !fotos.length" class="mod-vacio">Cargando…</p>
      <p v-else-if="!fotos.length" class="mod-vacio">No hay fotos {{ vacio[estado] }}.</p>

      <ul class="mod-grilla">
        <li v-for="f in fotos" :key="f.id" class="mod-foto">
          <a v-if="urls[f.id]" :href="urls[f.id]" title="Ver original" @click.prevent="abrirOriginal(f)">
            <img :src="urls[f.id]" :alt="f.nombre_original" />
          </a>
          <div v-else class="mod-cargando" />
          <div class="mod-datos">
            <p><strong>{{ f.autor || "Anónimo" }}</strong></p>
            <p v-if="f.graduando">Familia de {{ f.graduando }}</p>
            <p class="mod-fecha">{{ fecha(f.creada_en) }}</p>
          </div>
          <div class="mod-acciones">
            <button v-if="f.estado !== 'aprobada'" type="button" class="aprobar" :disabled="ocupada === f.id" @click="cambiar(f, 'aprobada')">Aprobar</button>
            <button v-if="f.estado !== 'rechazada'" type="button" class="rechazar" :disabled="ocupada === f.id" @click="cambiar(f, 'rechazada')">Rechazar</button>
            <button v-if="f.estado !== 'inactiva'" type="button" :disabled="ocupada === f.id" @click="cambiar(f, 'inactiva')">A pendientes</button>
          </div>
        </li>
      </ul>
    </template>
  </main>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { api } from "./api";

type Estado = "inactiva" | "aprobada" | "rechazada";
type Foto = {
  id: number;
  nombre_original: string;
  autor: string | null;
  graduando: string | null;
  estado: Estado;
  creada_en: string;
};

const pestanas: { estado: Estado; titulo: string }[] = [
  { estado: "inactiva", titulo: "Pendientes" },
  { estado: "aprobada", titulo: "Aprobadas" },
  { estado: "rechazada", titulo: "Rechazadas" },
];
const vacio: Record<Estado, string> = { inactiva: "pendientes", aprobada: "aprobadas", rechazada: "rechazadas" };

// la clave vive solo mientras la pestaña esté abierta
const CLAVE_SESION = "moderador-token";
const token = ref(sessionStorage.getItem(CLAVE_SESION) ?? "");
const clave = ref("");
const estado = ref<Estado>("inactiva");
const fotos = ref<Foto[]>([]);
const totales = ref<Record<Estado, number>>({ inactiva: 0, aprobada: 0, rechazada: 0 });
const urls = reactive<Record<number, string>>({});
const cargando = ref(false);
const ocupada = ref<number>();
const error = ref("");

/* fetch con la clave; si la API la rechaza, se cierra la sesión */
async function pedir(ruta: string, init: RequestInit = {}, conToken = token.value) {
  const r = await api(`/api/admin${ruta}`, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${conToken}` },
  });
  if (r.status === 401 && token.value) salir();
  return r;
}

async function mensajeDe(r: Response) {
  try { return (await r.json()).error as string; } catch { return ""; }
}

async function entrar() {
  error.value = "";
  cargando.value = true;
  try {
    const r = await pedir("/sesion", {}, clave.value);
    if (!r.ok) {
      error.value = (await mensajeDe(r)) || "No se pudo entrar.";
      return;
    }
    token.value = clave.value;
    sessionStorage.setItem(CLAVE_SESION, clave.value);
    clave.value = "";
    await cargar();
  } catch {
    error.value = "No hay conexión con el servidor.";
  } finally {
    cargando.value = false;
  }
}

function salir() {
  sessionStorage.removeItem(CLAVE_SESION);
  token.value = "";
  fotos.value = [];
  liberarUrls();
}

function liberarUrls() {
  for (const id of Object.keys(urls)) {
    URL.revokeObjectURL(urls[+id]);
    delete urls[+id];
  }
}

async function cargar() {
  error.value = "";
  cargando.value = true;
  try {
    const r = await pedir(`/fotos?estado=${estado.value}`);
    if (!r.ok) {
      error.value = (await mensajeDe(r)) || "No se pudieron cargar las fotos.";
      return;
    }
    const datos = (await r.json()) as { fotos: Foto[]; totales: Record<Estado, number> };
    liberarUrls();
    fotos.value = datos.fotos;
    totales.value = datos.totales;
    cargarImagenes(datos.fotos);
  } catch {
    error.value = "No hay conexión con el servidor.";
  } finally {
    cargando.value = false;
  }
}

/* las imágenes piden la clave, así que se descargan con fetch (de a 4) en vez de usar <img src> */
async function cargarImagenes(lista: Foto[]) {
  const cola = [...lista];
  const trabajador = async () => {
    for (let f = cola.shift(); f; f = cola.shift()) {
      if (!fotos.value.includes(f)) return; // cambió la pestaña
      try {
        const r = await pedir(`/fotos/${f.id}/archivo?tam=mini`);
        if (r.ok && fotos.value.includes(f)) urls[f.id] = URL.createObjectURL(await r.blob());
      } catch { /* se queda sin miniatura */ }
    }
  };
  await Promise.all(Array.from({ length: 4 }, trabajador));
}

function ver(e: Estado) {
  if (estado.value === e) return;
  estado.value = e;
  fotos.value = [];
  cargar();
}

async function cambiar(f: Foto, nuevo: Estado) {
  ocupada.value = f.id;
  error.value = "";
  try {
    const r = await pedir(`/fotos/${f.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ estado: nuevo }),
    });
    if (!r.ok) {
      error.value = (await mensajeDe(r)) || "No se pudo cambiar el estado.";
      return;
    }
    totales.value = (await r.json()).totales;
    // la foto sale de la pestaña actual
    fotos.value = fotos.value.filter((x) => x !== f);
    if (urls[f.id]) {
      URL.revokeObjectURL(urls[f.id]);
      delete urls[f.id];
    }
  } catch {
    error.value = "No hay conexión con el servidor.";
  } finally {
    ocupada.value = undefined;
  }
}

/* la grilla usa miniaturas; al hacer clic se abre la foto original en otra pestaña */
async function abrirOriginal(f: Foto) {
  const ventana = window.open("", "_blank"); // se abre ya, para que el navegador no la bloquee
  try {
    const r = await pedir(`/fotos/${f.id}/archivo`);
    if (!r.ok || !ventana) throw new Error();
    ventana.location.href = URL.createObjectURL(await r.blob());
  } catch {
    ventana?.close();
  }
}

const fecha = (iso: string) =>
  new Date(`${iso.replace(" ", "T")}Z`).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" });

onMounted(() => {
  document.title = "Moderación · Graduación IMA 2026";
  if (token.value) cargar();
});
onBeforeUnmount(liberarUrls);
</script>

<style scoped>
.mod { width: min(100%, 72rem); margin: 0 auto; padding: 2rem 1.25rem 4rem; }
h1 { font-family: var(--serif); font-weight: 400; font-size: 2rem; color: var(--oro-claro); }

.mod-login {
  display: grid;
  gap: 1.2rem;
  justify-items: center;
  width: min(100%, 24rem);
  margin: 12vh auto 0;
  padding: 2.5rem 1.5rem;
  text-align: center;
  border: 1px solid var(--oro-linea);
  border-radius: 24px;
}

.mod-cabecera { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.mod-cabecera .boton { padding: 0.55rem 1.1rem; }

.mod-pestanas { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 1.5rem 0; }
.mod-pestanas button {
  padding: 0.55rem 1rem;
  font: inherit;
  font-size: 0.85rem;
  color: var(--texto-suave);
  background: transparent;
  border: 1px solid var(--oro-linea);
  border-radius: 999px;
  cursor: pointer;
}
.mod-pestanas button b { margin-left: 0.3rem; font-weight: 600; color: var(--oro-claro); }
.mod-pestanas button.activa { color: var(--azul-noche); background: var(--oro); border-color: var(--oro); }
.mod-pestanas button.activa b { color: var(--azul-noche); }

.mod-vacio { padding: 3rem 0; text-align: center; color: var(--texto-suave); }

.mod-grilla {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
  gap: 1rem;
  padding: 0;
  list-style: none;
}
.mod-foto {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--azul);
  border: 1px solid var(--oro-linea);
  border-radius: 16px;
}
.mod-foto img, .mod-cargando { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; background: var(--azul-claro); }
.mod-cargando { animation: pulso 1.2s ease-in-out infinite; }
.mod-datos { flex: 1; padding: 0.75rem 0.9rem 0; font-size: 0.82rem; line-height: 1.5; color: var(--texto-suave); }
.mod-datos strong { font-weight: 500; color: var(--texto); }
.mod-fecha { font-size: 0.74rem; opacity: 0.8; }
.mod-acciones { display: flex; gap: 0.5rem; padding: 0.75rem 0.9rem 0.9rem; }
.mod-acciones button {
  flex: 1;
  padding: 0.55rem 0.4rem;
  font: inherit;
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--texto);
  background: transparent;
  border: 1px solid var(--oro-linea);
  border-radius: 10px;
  cursor: pointer;
}
.mod-acciones button:disabled { opacity: 0.5; cursor: wait; }
.mod-acciones .aprobar { color: var(--azul-noche); background: var(--oro); border-color: var(--oro); }
.mod-acciones .rechazar { color: #f0a3a3; border-color: rgba(240, 163, 163, 0.45); }

@keyframes pulso { 50% { opacity: 0.5; } }
</style>

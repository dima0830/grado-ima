<template>
  <form class="subir" @submit.prevent="enviar">
    <p class="subir-texto">
      ¿Tomaste fotos de la ceremonia? Compártelas con nosotros. Las publicaremos después de revisarlas.
    </p>

    <label class="subir-zona" :class="{ llena: fotos.length }">
      <input
        ref="entrada"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        multiple
        :disabled="estado === 'enviando'"
        @change="elegir"
      />
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.4-2h5l1.4 2h1.6A2.5 2.5 0 0 1 20 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5z" />
        <circle cx="12" cy="12.5" r="3.5" />
      </svg>
      <span>{{ fotos.length ? "Agregar más fotos" : "Elegir fotos" }}</span>
      <small>Hasta {{ MAX_FOTOS }} fotos, máximo {{ MAX_MB }} MB cada una</small>
    </label>

    <ul v-if="fotos.length" class="subir-miniaturas">
      <li v-for="(f, i) in fotos" :key="f.url">
        <img :src="f.url" :alt="f.archivo.name" />
        <button
          type="button"
          :disabled="estado === 'enviando'"
          :aria-label="`Quitar ${f.archivo.name}`"
          @click="quitar(i)"
        >×</button>
      </li>
    </ul>

    <label class="subir-campo">
      <span>Tu nombre (opcional)</span>
      <input v-model="autor" type="text" maxlength="80" autocomplete="name" :disabled="estado === 'enviando'" />
    </label>

    <div v-if="estado === 'enviando'" class="subir-progreso" role="progressbar" :aria-valuenow="progreso" aria-valuemin="0" aria-valuemax="100">
      <span :style="{ width: `${progreso}%` }" />
    </div>

    <p v-if="mensaje" class="subir-mensaje" :class="estado" role="status">{{ mensaje }}</p>

    <button class="boton boton-oro" type="submit" :disabled="!fotos.length || estado === 'enviando'">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>
      {{ estado === "enviando" ? `Enviando… ${progreso}%` : `Enviar ${fotos.length || ""} ${fotos.length === 1 ? "foto" : "fotos"}` }}
    </button>
  </form>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import { API_URL } from "../api";
import { personal } from "../datos";

const MAX_FOTOS = 10;
const MAX_MB = 15;

type Foto = { archivo: File; url: string };

const entrada = ref<HTMLInputElement>();
const fotos = ref<Foto[]>([]);
const autor = ref("");
const estado = ref<"" | "enviando" | "ok" | "error">("");
const mensaje = ref("");
const progreso = ref(0);

function elegir() {
  const nuevas = Array.from(entrada.value?.files ?? []);
  if (entrada.value) entrada.value.value = "";
  estado.value = "";
  mensaje.value = "";

  const pesadas = nuevas.filter((a) => a.size > MAX_MB * 1024 * 1024);
  const validas = nuevas.filter((a) => a.size <= MAX_MB * 1024 * 1024);
  const espacio = MAX_FOTOS - fotos.value.length;
  validas.slice(0, espacio).forEach((archivo) => fotos.value.push({ archivo, url: URL.createObjectURL(archivo) }));

  const avisos = [];
  if (pesadas.length) avisos.push(`${pesadas.length} ${pesadas.length === 1 ? "foto pesa" : "fotos pesan"} más de ${MAX_MB} MB.`);
  if (validas.length > espacio) avisos.push(`Solo se pueden enviar ${MAX_FOTOS} fotos a la vez.`);
  if (avisos.length) {
    estado.value = "error";
    mensaje.value = avisos.join(" ");
  }
}

function quitar(i: number) {
  URL.revokeObjectURL(fotos.value[i].url);
  fotos.value.splice(i, 1);
}

function limpiar() {
  fotos.value.forEach((f) => URL.revokeObjectURL(f.url));
  fotos.value = [];
}

/* XMLHttpRequest en vez de fetch para poder mostrar el progreso de subida */
function enviar() {
  if (!fotos.value.length) return;
  const datos = new FormData();
  fotos.value.forEach((f) => datos.append("fotos", f.archivo));
  if (autor.value.trim()) datos.append("autor", autor.value.trim());
  if (personal.graduando) datos.append("graduando", personal.graduando);

  estado.value = "enviando";
  mensaje.value = "";
  progreso.value = 0;

  const xhr = new XMLHttpRequest();
  xhr.open("POST", `${API_URL}/api/fotos`);
  xhr.upload.onprogress = (e) => {
    if (e.lengthComputable) progreso.value = Math.round((e.loaded / e.total) * 100);
  };
  xhr.onload = () => {
    let r: { recibidas?: number; error?: string } = {};
    try { r = JSON.parse(xhr.responseText); } catch { /* respuesta vacía */ }
    if (xhr.status >= 200 && xhr.status < 300) {
      const n = r.recibidas ?? fotos.value.length;
      estado.value = "ok";
      mensaje.value = `¡Gracias! Recibimos ${n} ${n === 1 ? "foto" : "fotos"}.`;
      limpiar();
    } else {
      estado.value = "error";
      mensaje.value = r.error ?? "No pudimos recibir las fotos. Intenta de nuevo.";
    }
  };
  xhr.onerror = () => {
    estado.value = "error";
    mensaje.value = "No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.";
  };
  xhr.send(datos);
}

onBeforeUnmount(limpiar);
</script>

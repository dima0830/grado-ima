# Invitación de Grado · Instituto Moderno Americano 2026

Monorepo (pnpm + Turborepo):

- `apps/front`: invitación web (Vue 3 + Vite) publicada en GitHub Pages.
- `apps/api`: API con Express que recibe las fotos del evento (se despliega en otro servidor, con Docker).

## Fotos del evento

La invitación tiene la sección "Comparte tus fotos". Cada foto llega a `POST /api/fotos`,
se guarda en `STORAGE_DIR/fotos/` y queda registrada en SQLite (`STORAGE_DIR/fotos.db`, tabla `fotos`)
con `estado = 'inactiva'`, a la espera de que un moderador la cambie a `aprobada` o `rechazada`.

- Hasta 10 fotos por envío, 15 MB cada una; solo JPG, PNG, WEBP o HEIC (se revisa el contenido real del archivo).
- En local, `STORAGE_DIR` es `apps/api/storage/` (ignorada por git).

### Panel de moderación

En `https://ima.innube.online/#moderar` (en local, `http://localhost:5173/#moderar`).
Se entra con la clave `MODERADOR_TOKEN` de la API; queda guardada solo mientras la pestaña esté abierta.
Desde ahí se aprueban, rechazan o devuelven a pendientes las fotos.

Para desarrollo local: `cp apps/api/.env.example apps/api/.env` y pon una clave en `MODERADOR_TOKEN`.
Si la API no tiene `MODERADOR_TOKEN`, el panel queda desactivado.

Endpoints (todos con `Authorization: Bearer <MODERADOR_TOKEN>`):

- `GET /api/admin/fotos?estado=inactiva|aprobada|rechazada`: lista y totales por estado
- `GET /api/admin/fotos/:id/archivo`: la imagen
- `PATCH /api/admin/fotos/:id` con `{ "estado": "aprobada" }`: cambia el estado

### Pantalla para el televisor

En `https://ima.innube.online/#pantalla`: muestra en bucle, con transiciones, las fotos **aprobadas**.

- Alterna estilos (foto grande con acercamiento lento y polaroid) y cada 10 fotos una tarjeta de felicitación.
- Detrás de la foto principal, un collage con todas las fotos aprobadas regadas como polaroids: cada pocos segundos cambia una, las nuevas caen sobre la mesa y la que está al frente se ilumina.
- Revisa cada 15 s si hay fotos nuevas aprobadas: entran de primeras con la etiqueta "Nueva".
- Tiene un QR que lleva a la invitación, directo al formulario de fotos (`/#fotos`).
- Mueve el mouse para ver el botón de pantalla completa; el cursor se oculta solo y la pantalla no se apaga mientras esté abierta.
- Los tiempos se ajustan al inicio de `apps/front/src/Pantalla.vue`.

Las fotos aprobadas son públicas (`GET /api/fotos/aprobadas` y `GET /api/fotos/:id/archivo`); las demás no.
`GET /api/fotos/:id/archivo?tam=mini|grande` sirve versiones reducidas en WebP (480 px y 1920 px), que se generan
la primera vez que se piden y quedan guardadas en `STORAGE_DIR/variantes/`. Si no se puede generar (p. ej. HEIC), se sirve el original.

### Desplegar la API con Docker (servidor con nginx-proxy + acme-companion)

La API queda en `https://cards.droni.vip` (red `nginx-proxy`, certificado Let's Encrypt automático, sin puertos publicados).
Configuración en `apps/api/docker-compose.yml`:

```bash
cd apps/api
echo "MODERADOR_TOKEN=$(openssl rand -hex 24)" > .env   # una sola vez; no se sube a git
docker compose up -d --build                             # para actualizar: repetir este comando
```

El volumen `fotos` (`/data`) guarda las fotos y la base de datos: no se pierden al redesplegar.
El front (GitHub Pages) necesita la variable del repo `API_URL=https://cards.droni.vip`.

## Personalizar

- **Fecha, lugar, cupos y mensaje:** `apps/front/src/datos.ts`
- **Música:** `apps/front/src/assets/audio/pompa-y-circunstancia.mp3` (Elgar, *Pompa y Circunstancia n.º 1*, grabación de la U.S. Marine Band, dominio público)
- **Logo:** `apps/front/src/assets/img/logo-ima-bandera.svg` (el primer logo de `logo-cv.vectorcraft`)

## Enlaces personalizados (opcional)

Se puede enviar un enlace distinto a cada familia:

```
https://ima.innube.online/?laura-camila-pulido-idárraga
```

- `n` y `a`: nombres y apellidos del graduando. La entrada dice "Invitación para la familia de <nombres>" y la portada muestra el nombre completo.
- `para` y `graduando`: textos libres, por si se necesita otro texto
- `cupos`: cambia "Invitación válida para N personas" (por defecto, 5)

## Desarrollo

```bash
pnpm install
pnpm run dev   # front en http://localhost:5173, API en http://localhost:3000
```

En desarrollo, el front redirige `/api/*` a la API (proxy de Vite).

Cada push a `main` se publica solo en GitHub Pages.

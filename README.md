# Invitación de Grado · Instituto Moderno Americano 2026

Monorepo (pnpm + Turborepo):

- `apps/front`: invitación web (Vue 3 + Vite) publicada en GitHub Pages.
- `apps/api`: API sencilla con Express (`GET /api/health`).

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

# Deploy: VPS (app completa) + Vercel y Render de respaldo

Responsable: integrador (Charlin, `charlincharlin`).
Objetivo: que el jurado pueda abrir una URL pública con el proyecto funcionando.

## URL de la demo: https://184.174.38.224.sslip.io

| Parte | Dónde | Carpeta del repo | URL |
|---|---|---|---|
| **App completa (demo)** | VPS de José Javier (nginx + HTTPS) | `frontend/` + `backend/` | **https://184.174.38.224.sslip.io** |
| **API (demo)** | el mismo VPS | `backend/` | **https://184.174.38.224.sslip.io/api** |
| Frontend de respaldo | Vercel (cuenta de José Javier, proyecto `hackathon-oficial`) | `frontend/` | https://hackathon-oficial.vercel.app |
| Backend de respaldo | Render (cuenta de José Javier) | `backend/` | https://hackathon-backend-ln8b.onrender.com/api |

Enlaces útiles en el VPS: caja y login en `/entrar`, página de la feria en `/feria`,
catálogo de un stand por QR en `/c/<standId>` (p. ej. `/c/st-gurumis`),
pasaporte en `/pasaporte`, documentación de la API en `/docs`.

> **Estado actual (todo automático):**
> - **VPS:** cada minuto revisa `main`. Si cambió `backend/`, reinicia la API
>   **sin perder datos** (quedan en disco, `/opt/feria-datos/datos.json`); si
>   cambió `frontend/`, recompila la app. Un push tarda ~1 min en verse. No se
>   duerme (no hay espera de 30-60 s como en Render).
> - **Vercel y Render** siguen publicándose con cada push, pero son **respaldo**
>   y tienen **sus propios datos** (en Render se borran con cada push del
>   backend). Para ver si el deploy de Vercel fue bien: el check "Vercel" del
>   commit, o `gh api repos/josejaviergjj/hackathon-oficial/commits/<sha>/status`.
> - Comprobar que todo vive: https://184.174.38.224.sslip.io/api/health →
>   `{"ok":true,"datos":{...}}`.
>
> **En la demo usar siempre https://184.174.38.224.sslip.io.** Si el VPS cae:
> 1. https://hackathon-oficial.vercel.app (Vercel + Render; abrir antes
>    `/api/health` de Render para despertarlo y pulsar **Cargar demo**).
> 2. Respaldo local: backend `uvicorn app.main:app --port 3001` y frontend con
>    `VITE_API_URL=http://localhost:3001/api`, más el hotspot del teléfono.
> 3. Último recurso: el proyecto `hackathon-frontend` en la cuenta de Vercel de
>    Charlin (https://hackathon-frontend-azure-delta.vercel.app), que **no** se
>    actualiza solo: `npx vercel --prod` desde la raíz del repo en su PC.
>
> Las secciones de abajo son el registro de cómo se montó Vercel + Render.

---

## 0. Esta noche (antes de la hackathon)

- [ ] Crear cuenta en **Vercel** con GitHub (paso 1).
- [ ] Crear cuenta en **Render** con GitHub (paso 2).
- [ ] Comprobar que ambos ven el repo `josejaviergjj/hackathon-oficial`
      (paso 3). Si no lo ven, pedírselo a José Javier esta noche, no mañana.
- [ ] (Opcional) Desplegar ya el backend: ya existe `GET /api/health`.

> **Ojo: el repo es privado y es de `josejaviergjj`.** Vercel y Render
> leen el repo a través de su "GitHub App", y una app solo la puede
> instalar en una cuenta personal el **dueño** de esa cuenta. Si al importar
> no aparece `hackathon-oficial`, José Javier tiene que instalar la app
> (paso 3). Si eso falla, usa el plan B de cada sección.

---

## 1. Cuenta en Vercel

1. Ir a https://vercel.com/signup
2. Elegir el plan **Hobby** (gratis) y poner tu nombre.
3. **Continue with GitHub** → entrar con `charlincharlin` → **Authorize Vercel**.
4. Terminar el registro (Vercel puede pedir verificar el email o el teléfono).

## 2. Cuenta en Render

1. Ir a https://dashboard.render.com/register
2. **GitHub** → entrar con `charlincharlin` → **Authorize Render**.
3. Verificar el email si lo pide. El plan **Free** no necesita tarjeta para
   un "Web Service" gratis.

## 3. Dar acceso al repo (lo hace José Javier si hace falta)

Si al importar en Vercel o Render no sale `hackathon-oficial`:

1. En Vercel: **Add New… → Project → Import Git Repository →
   "Adjust GitHub App Permissions"**. En Render: **New → Web Service →
   "Configure account"**.
2. Si en la lista de cuentas no aparece `josejaviergjj`, José Javier debe
   hacerlo desde su cuenta:
   - https://github.com/apps/vercel → **Install** (o **Configure**) → su cuenta
     → **Only select repositories** → `hackathon-oficial` → Save.
   - https://github.com/apps/render → igual.
3. Recargar la página de importación: ya debería salir el repo.

---

## 4. Backend en Render

**New → Web Service → elegir `josejaviergjj/hackathon-oficial`** y rellenar:

| Campo | Valor |
|---|---|
| Name | `hackathon-backend` (será parte de la URL) |
| Branch | `main` |
| Root Directory | `backend` |
| Runtime / Language | Node |
| Build Command | `npm install && npm run build` |
| Start Command | `npm start` |
| Instance Type | Free |

**Environment Variables:**

| Variable | Valor |
|---|---|
| `CORS_ORIGIN` | `*` al principio; cuando exista el frontend, su URL de Vercel (`https://_____.vercel.app`, sin `/` final) |

`PORT` no hace falta: Render lo pone solo y el backend ya lo lee.

**Comprobar:** abrir `https://<nombre>.onrender.com/api/health` → `{"ok":true}`.

Notas:
- Cada `git push` a `main` vuelve a desplegar (Auto-Deploy).
- Si el build falla con `tsc: not found`, cambiar el Build Command a
  `npm install --include=dev && npm run build`.
- **El plan Free se duerme** tras unos 15 min sin visitas, y la primera
  petición tarda alrededor de 1 minuto. **Abre `/api/health` 2–3 minutos
  antes de presentar** y deja la pestaña abierta.

**Plan B (si Render no puede ver el repo):** que José Javier cree el
Web Service desde su propia cuenta de Render con estos mismos valores.

---

## 5. Frontend en Vercel

Esperar a que Diego suba el proyecto Vite en `frontend/` (con su `package.json`).

**Add New… → Project → Import `josejaviergjj/hackathon-oficial`** y rellenar:

| Campo | Valor |
|---|---|
| Root Directory | `frontend` (botón **Edit**) |
| Framework Preset | Vite (lo detecta solo) |
| Build Command | `npm run build` (por defecto) |
| Output Directory | `dist` (por defecto) |

**Environment Variables** (nombre a confirmar con Diego):

| Variable | Valor |
|---|---|
| `VITE_API_URL` | `https://<nombre>.onrender.com/api` |

En el código del frontend se lee con `import.meta.env.VITE_API_URL`
(y en local `http://localhost:3001/api`). Si cambias una variable en Vercel,
hay que hacer **Redeploy** para que se aplique.

**Comprobar:** abrir la URL `.vercel.app` y hacer una acción que llame al backend.
Si en la consola del navegador sale un error de **CORS**, revisa `CORS_ORIGIN`
en Render (paso 4).

Notas:
- Si el frontend usa React Router y al recargar una ruta sale 404, Diego
  tiene que añadir `frontend/vercel.json`:
  `{ "rewrites": [{ "source": "/(.*)", "destination": "/" }] }`
- En repos privados del plan Hobby, Vercel puede **bloquear** los deploys
  automáticos de commits hechos por otras personas. Si pasa, usa el plan B.

**Plan B (deploy desde tu PC, sin conectar GitHub):**
```powershell
cd frontend
npx vercel login
npx vercel --prod
```
La primera vez pregunta el proyecto: acepta los valores por defecto (detecta
Vite). La variable `VITE_API_URL` se añade en el panel de Vercel
(Settings → Environment Variables) o con `npx vercel env add VITE_API_URL production`.
Repite `npx vercel --prod` cada vez que quieras publicar.

---

## 6. Al terminar

- [ ] Rellenar las URLs de la tabla de arriba.
- [ ] Poner la URL pública en `README.md` y en la presentación.
- [ ] Línea en `ESTADO.md`: `- [HH:MM] [integ] Deploy listo: <front> / <back>`.
- [ ] Probar el flujo del demo completo **en las URLs públicas**, no en local.

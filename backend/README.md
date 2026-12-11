# Backend (Node + Express + TypeScript)

## Correr en local
```bash
cd backend
npm install
npm run dev        # http://localhost:3001/api  (se recarga al guardar)
```
Probar: abrir http://localhost:3001/api/health → `{"ok":true}`

## Estructura
```
src/index.ts          arranca el servidor (PORT, por defecto 3001)
src/app.ts            middlewares, rutas montadas en /api, manejo de errores
src/routes/health.ts  GET /api/health
```

## Añadir un endpoint
1. Que esté escrito en `CONTRATO.md` (lo manda el integrador).
2. Crear `src/routes/<nombre>.ts` con un `Router()` (copiar `health.ts`).
3. Montarlo en `src/app.ts`: `app.use("/api", <nombre>Router);`
4. Errores siempre como `{ "error": "mensaje" }` con su código HTTP.

## Variables de entorno
Ver `.env.example`. En local son opcionales; en Render se ponen en el panel.
- `PORT`: puerto (Render lo pone solo).
- `CORS_ORIGIN`: URL del frontend en producción (por defecto `*`).

## Deploy en Render
- Root Directory: `backend`
- Build Command: `npm install && npm run build`
- Start Command: `npm start`

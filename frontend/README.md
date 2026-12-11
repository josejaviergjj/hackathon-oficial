# Frontend (React + Vite + TypeScript)

## Correr en local
```bash
cd frontend
npm install
npm run dev        # http://localhost:5173  (se recarga al guardar)
```
Con el backend corriendo (`cd backend && npm run dev`) la pantalla muestra
"Backend conectado"; si no, "Backend desconectado". Se comprueba cada 5 s.

## Estructura
```
src/api.ts     cliente de la API: URL base y una función por endpoint de CONTRATO.md
src/App.tsx    pantalla de estado del backend (GET /api/health)
src/main.tsx   punto de entrada
```

## Añadir una llamada a la API
1. Que el endpoint esté en `CONTRATO.md`.
2. Añadir en `src/api.ts` su tipo y una función que use `request()`.
   Los errores `{ "error": "..." }` llegan como `Error` con ese mensaje.
3. Mientras el backend no lo tenga, devolver datos falsos con la misma forma.

## Variables de entorno
Ver `.env.example`.
- `VITE_API_URL`: URL base de la API. En local es opcional
  (por defecto `http://localhost:3001/api`). En Vercel: `https://<backend>.onrender.com/api`.

## Comandos
- `npm run build`: comprueba tipos y genera `dist/` (lo que usa Vercel).
- `npm run lint`: oxlint.

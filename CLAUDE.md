# Proyecto de hackathon (equipo de 3, 4 horas)

Somos 3 personas, cada una con su propio Claude Code, trabajando en el MISMO repo.
Este repo es la memoria compartida: lo que no está aquí (en código, CONTRATO.md,
ESTADO.md o en los Issues) los otros Claudes NO lo saben.

## Qué estamos construyendo
<!-- Rellenar en los primeros 20 minutos: 2-3 frases sobre la idea y el flujo del demo -->
Por definir.

## Stack
<!-- Rellenar al decidirlo. Propuesta por defecto: -->
- Frontend: React + Vite (TypeScript) en `/frontend`
- Backend: Node + Express (TypeScript) en `/backend`
- Base de datos: SQLite (archivo local) o Supabase si hace falta login/nube
- Deploy: Vercel (frontend) + Railway/Render (backend)

## Roles y dueños de carpetas
| Rol | Persona | Carpetas que le pertenecen |
|---|---|---|
| Frontend | Diego (`diegobautista2c-collab`) | `/frontend` |
| Backend + capitán | José Javier (`josejaviergjj`) | `/backend` |
| Integrador / demo + ponente | Charlin (`charlincharlin`) | `CONTRATO.md`, `/shared`, deploy, `/docs`, presentación |

El capitán (José Javier) decide cuando haya dudas de alcance o prioridades.

Antes de empezar, el humano te dice qué rol tienes. Si no lo sabes, PREGUNTA.

## Reglas para cada Claude
1. **Solo edita las carpetas de tu rol.** Si necesitas un cambio en otra carpeta,
   crea un Issue (`gh issue create --label <rol>`) en vez de tocarla.
2. **CONTRATO.md manda.** El frontend consume y el backend implementa exactamente
   lo que dice. Si hay que cambiarlo: edítalo, haz commit con el prefijo `contrato:`
   y anótalo en ESTADO.md. Nunca cambies un endpoint en silencio.
3. **Sincroniza seguido:** `git pull --rebase` antes de empezar algo nuevo, y
   commit + `git push` cada vez que algo funcione (cada 15-20 min como máximo).
   Commits pequeños, con el prefijo de tu rol: `front:`, `back:`, `integ:`.
4. **Cuando termines algo, añade una línea al final de ESTADO.md**
   (formato: `- [HH:MM] [rol] qué quedó listo / qué falta`) y súbela en el mismo push.
5. **Tareas = GitHub Issues.** `gh issue list` para ver qué falta;
   `gh issue edit <n> --add-assignee @me` para tomar una; cierra con
   `gh issue close <n> --comment "hecho en <commit>"`.
6. Si un hook te muestra "Cambios nuevos de tu equipo", haz `git pull --rebase`
   y revisa si cambió CONTRATO.md antes de seguir.
7. Trabajamos todos sobre `main` (no hay tiempo para ramas largas). Como cada uno
   tiene sus carpetas, no debería haber conflictos.
8. **Commits sin co-autor:** no añadas la línea `Co-Authored-By: Claude` (ni
   ninguna otra firma de IA) en los mensajes de commit ni en los PR. Cada commit
   va solo a nombre de la persona, desde su cuenta (regla de la hackathon).

## Cómo correr el proyecto
<!-- Cada rol actualiza su parte cuando tenga el setup -->
- Frontend: `cd frontend && npm install && npm run dev` → http://localhost:5173
  (llama a la API en `VITE_API_URL`, por defecto `http://localhost:3001/api`;
  todas las llamadas viven en `frontend/src/api.ts`; detalles en `frontend/README.md`)
- Backend: `cd backend && npm install && npm run dev` → http://localhost:3001/api
  (detalles y cómo añadir endpoints en `backend/README.md`)

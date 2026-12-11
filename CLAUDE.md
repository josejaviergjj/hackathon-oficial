# Proyecto de hackathon (equipo de 3, 4 horas)

Somos 3 personas, cada una con su propio asistente, trabajando en el MISMO repo.
Este repo es la memoria compartida: lo que no está aquí (en código, CONTRATO.md,
ESTADO.md o en los Issues) los otros asistentes NO lo saben.

## Qué estamos construyendo
**Caja para ferias de emprendedores.** Cada stand vende desde el navegador y el
organizador ve todo. La API completa está en `CONTRATO.md`.

Obligatorio:
- Usuarios con rol **organizador** o **emprendedor** (dueño de un stand).
- Catálogo e inventario por stand: **el stock baja al vender**.
- Cobro en **Bs y $ con la tasa del día**, y **vuelto mixto** (parte en $, parte en Bs).
- Pago en **efectivo Bs, pago móvil o divisas** (se pueden combinar en una venta).
- **Reporte del día por stand** y uno **general** para el organizador.

Suma puntos:
- Catálogo para el comprador por **QR** (página pública `/c/<standId>`).
- Detecta **pagos móviles repetidos** (misma referencia).

**GIRO (12:30): "se fue el internet".** Se sigue vendiendo sin conexión; al volver
se sincroniza sin duplicar ni perder ventas, y sin vender dos veces el último
producto. Cómo: cada venta lleva un `id` creado en el dispositivo, cola local de
pendientes, stock local y `POST /ventas/sincronizar` (ver CONTRATO.md).

Puntuación: funciona en vivo 20 · obligatorio 20 · giro 20 · complejidad y extras 15 ·
creatividad/UX 10 · commits de los 3 · 5 · uso de IA explicado 5 · presentación 5.
Empate: gana quien tenga más puntos en el giro → el modo sin internet es prioridad.

**Diseño abierto:** métodos de pago y monedas vienen de `GET /config`, no fijos en
el código, para adaptarnos rápido si cambian las reglas.

## Stack
- Frontend: React + Vite (TypeScript) en `/frontend`
- Backend: Python + FastAPI en `/backend`, datos en memoria guardados en un
  archivo JSON (si no hay datos, crea los de prueba al arrancar)
- Deploy: Vercel (frontend) + Render (backend)

## Roles y dueños de carpetas
| Rol | Persona | Carpetas que le pertenecen |
|---|---|---|
| Frontend | Diego (`diegobautista2c-collab`) | `/frontend` |
| Backend + capitán | José Javier (`josejaviergjj`) | `/backend` |
| Integrador / demo + ponente | Charlin (`charlincharlin`) | `CONTRATO.md`, `/shared`, deploy, `/docs`, presentación |

El capitán (José Javier) decide cuando haya dudas de alcance o prioridades.

Antes de empezar, el humano te dice qué rol tienes. Si no lo sabes, PREGUNTA.

## Reglas para cada asistente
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
8. **Commits limpios:** no añadas líneas `Co-Authored-By` ni firmas automáticas
   en los mensajes de commit ni en los PR. Cada commit
   va solo a nombre de la persona, desde su cuenta (regla de la hackathon).
9. **Siempre una tarea activa, nunca parado.** Cada persona tiene en todo momento UNA
   tarea en curso: un Issue asignado a su cuenta (`gh issue edit <n> --add-assignee @me`).
   - Al empezar la sesión y cada vez que termines algo: `git pull --rebase`,
     `gh issue list --assignee @me` y `gh issue list --label <tu rol>`.
   - Al terminar: commit + push, `gh issue close <n> --comment "hecho en <commit>"`, tu
     línea en ESTADO.md, y **toma enseguida el siguiente Issue de tu rol** (el de número
     más bajo, salvo que uno diga PRIORIDAD).
   - Si no te queda ninguno: anótalo en ESTADO.md ("[rol] sin tareas, ¿qué sigue?") y
     pregúntale al capitán. Si ves algo que falta o un fallo, crea el Issue tú mismo
     con la etiqueta del rol dueño de esa carpeta (`gh issue create --label <rol>`).
   - Asistente: cuando acabes una tarea, dile al humano cuál es la siguiente pendiente
     y cuántas quedan abiertas en su rol, aunque no te lo pregunte.

## Cómo correr el proyecto
<!-- Cada rol actualiza su parte cuando tenga el setup -->
- Frontend: `cd frontend && npm install && npm run dev` → http://localhost:5173
  (llama a la API en `VITE_API_URL`, por defecto `http://localhost:3001/api`;
  todas las llamadas viven en `frontend/src/api.ts`; detalles en `frontend/README.md`)
- Backend: `cd backend && pip install -r requirements.txt && uvicorn app.main:app --reload --port 3001`
  → http://localhost:3001/api (documentación interactiva en http://localhost:3001/docs)

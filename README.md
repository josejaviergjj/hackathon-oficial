# Hackathon: equipo de 3 + Claude Code

## Para empezar (cada integrante)
1. `git clone <url-del-repo>` y entra a la carpeta.
2. Abre Claude Code **dentro de esa carpeta** (debe estar conectado `gh`: `gh auth login`).
3. Primer mensaje a tu Claude: *"Soy el rol FRONTEND (o BACKEND / INTEGRADOR). Lee CLAUDE.md."*

## Cómo se enteran los Claudes de lo que hacen los otros
- `CLAUDE.md`: reglas, stack y dueños de carpetas (Claude lo lee solo).
- `CONTRATO.md`: la API que une frontend y backend.
- `ESTADO.md`: bitácora de avances.
- **Issues de GitHub**: tablero de tareas (`gh issue list`).
- **Hook** en `.claude/settings.json`: antes de cada mensaje hace `git fetch` y le
  muestra a tu Claude los commits nuevos de los demás. Al abrir sesión le muestra
  además ESTADO.md y los Issues abiertos.

## Estructura
```
/frontend   -> rol frontend
/backend    -> rol backend
/shared     -> tipos compartidos (integrador)
CONTRATO.md -> integrador (todos lo leen)
```

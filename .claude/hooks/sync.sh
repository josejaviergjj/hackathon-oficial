#!/usr/bin/env bash
# Hook de coordinación: muestra lo que hicieron los otros dos integrantes.
# Lo que se imprime aquí se muestra al asistente de esta sesión.
#   sync.sh inicio  -> al abrir sesión (estado completo)
#   sync.sh         -> antes de cada mensaje (solo novedades)
# Nunca bloquea: siempre sale con 0.

cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
git rev-parse --git-dir >/dev/null 2>&1 || exit 0

git fetch --quiet origin 2>/dev/null || exit 0
upstream="origin/main"
git rev-parse --verify --quiet "$upstream" >/dev/null || exit 0

nuevos=$(git log --oneline --format='%h %an: %s' HEAD.."$upstream" 2>/dev/null | head -20)
if [ -n "$nuevos" ]; then
  echo "== Cambios nuevos de tu equipo en origin/main que aún NO tienes =="
  echo "$nuevos"
  echo "-- Archivos tocados --"
  git diff --stat HEAD..."$upstream" 2>/dev/null | tail -15
  if git diff --name-only HEAD..."$upstream" 2>/dev/null | grep -q '^CONTRATO.md$'; then
    echo "!! CONTRATO.md cambió: haz 'git pull --rebase' y reléelo antes de seguir."
  else
    echo "Haz 'git pull --rebase' antes de seguir."
  fi
fi

if [ "$1" = "inicio" ]; then
  echo "== Últimas líneas de ESTADO.md (en origin/main) =="
  git show "$upstream":ESTADO.md 2>/dev/null | tail -15
  if command -v gh >/dev/null 2>&1; then
    echo "== Issues abiertos (tareas) =="
    gh issue list --state open --limit 20 2>/dev/null || echo "(no se pudo leer gh issue list)"
  fi
fi

exit 0

# Backend (Python + FastAPI)

## Correr en local
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate            # Windows  (Linux/Mac: source .venv/bin/activate)
pip install -r requirements.txt
uvicorn app.main:app --reload --port 3001
```
- API: http://localhost:3001/api/health → `{"ok":true}`
- Documentación interactiva (probar endpoints desde el navegador): http://localhost:3001/docs

## Estructura
```
app/main.py              crea la app, CORS, monta todo bajo /api, carga datos
app/core/config.py       variables de entorno
app/core/errores.py      ErrorDeNegocio → {"error": "...", "codigo": "..."}
app/core/seguridad.py    claves cifradas
app/db/almacen.py        datos en memoria + archivo JSON (transacciones con candado)
app/db/semilla.py        usuarios y productos de prueba (si no hay datos)
app/modules/<modulo>/    router.py (HTTP) · schemas.py (forma de los datos) · service.py (reglas)
```
La lógica de negocio vive en `service.py` y nunca devuelve códigos HTTP: lanza
`ErrorDeNegocio` y `errores.py` lo traduce.

## Datos
Se guardan en `backend/datos.json` (no se sube a git). Para empezar de cero,
borrar ese archivo y reiniciar: se recrean los datos de prueba.

## Deploy en Render
- Root Directory: `backend` · Runtime: Python 3
- Build: `pip install -r requirements.txt`
- Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Variables: `PYTHON_VERSION=3.12.8`, `CORS_ORIGIN=*`, `SECRETO=<algo largo>`

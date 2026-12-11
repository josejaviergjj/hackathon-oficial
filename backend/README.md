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
Publicado en el VPS: https://184.174.38.224.sslip.io/api. Revisa GitHub cada minuto y, si cambió `backend/`, se reinicia solo; los datos quedan en disco y no se borran. Servicio `feria-backend` (puerto 3101 detrás de nginx con HTTPS), actualizador `feria-actualizar.timer`, datos en `/opt/feria-datos/datos.json`.
Respaldo: https://hackathon-backend-ln8b.onrender.com/api (Render; se publica con cada push, pero ahí sí se borran los datos).
El servicio se creó como Node y Render no deja cambiarle el lenguaje, pero su
máquina trae Python, así que se usa así:
- Root Directory: `backend`
- Build: `python3 -m pip install -r requirements.txt -t .deps`
- Start: `PYTHONPATH=.deps python3 -m uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Variables: `CORS_ORIGIN=*`, `SECRETO=<algo largo>`
- Plan Free: se duerme a los ~15 min y al despertar vuelve a los datos de prueba.
  Abrir `/api/health` antes de la demo.

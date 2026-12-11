"""Punto de entrada: crea la app, monta los módulos bajo /api y carga los datos."""

from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import CORS_ORIGIN
from app.core.errores import registrar_manejadores
from app.db.almacen import almacen
from app.db.semilla import sembrar
from app.core.config import TASA_AUTOMATICA
from app.modules.tasa.service import arrancar_vigia
from app.core.despierto import mantener_despierto
from app.modules.respaldo.router import router as respaldo_router
from app.modules.demo.router import router as demo_router
from app.modules.respaldo.service import info_datos
from app.modules.auth.router import router as auth_router
from app.modules.caja.router import router as caja_router
from app.modules.catalogo.router import router as catalogo_router
from app.modules.catalogo_web.router import router as catalogo_web_router
from app.modules.config.router import router as config_router
from app.modules.dispositivos.router import router as dispositivos_router
from app.modules.monedas.router import router as monedas_router
from app.modules.recibos.router import router as recibos_router
from app.modules.feria.router import router as feria_router
from app.modules.cuentas.router import router as cuentas_router
from app.modules.pasaporte.router import router as pasaporte_router
from app.modules.pedidos.router import router as pedidos_router
from app.modules.publico.router import router as publico_router
from app.modules.reportes.router import router as reportes_router
from app.modules.sincronizacion.router import router as sincronizacion_router
from app.modules.stands.router import router as stands_router
from app.modules.tasa.router import router as tasa_router
from app.modules.ventas.router import router as ventas_router


@asynccontextmanager
async def ciclo_de_vida(_: FastAPI):
    if not almacen.cargar():
        sembrar(almacen)
    if TASA_AUTOMATICA:
        arrancar_vigia()
    mantener_despierto()
    yield


app = FastAPI(title="Caja de feria", version="0.1.0", lifespan=ciclo_de_vida)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGIN,
    allow_methods=["*"],
    allow_headers=["*"],
)
registrar_manejadores(app)

api = APIRouter(prefix="/api")


@api.get("/health", tags=["sistema"])
def health():
    # `datos.creadosEn` cambia si el servidor volvió a arrancar con la semilla:
    # el panel del organizador lo compara con su respaldo para devolverlo.
    with almacen.leer() as db:
        return {"ok": True, "datos": info_datos(db)}


for modulo in (config_router, auth_router, tasa_router, stands_router, catalogo_router, sincronizacion_router, ventas_router,
               reportes_router, publico_router, catalogo_web_router, caja_router, pedidos_router, pasaporte_router,
               dispositivos_router, respaldo_router, demo_router, monedas_router, recibos_router, feria_router, cuentas_router):
    api.include_router(modulo)

app.include_router(api)

"""Punto de entrada: crea la app, monta los módulos bajo /api y carga los datos."""

from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import CORS_ORIGIN
from app.core.errores import registrar_manejadores
from app.db.almacen import almacen
from app.db.semilla import sembrar


@asynccontextmanager
async def ciclo_de_vida(_: FastAPI):
    if not almacen.cargar():
        sembrar(almacen)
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
    return {"ok": True}


app.include_router(api)

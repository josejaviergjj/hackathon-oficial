from fastapi import APIRouter, Depends

from app.core.deps import Usuario, usuario_actual
from app.modules.dispositivos import service
from app.modules.dispositivos.schemas import LatidoIn

router = APIRouter(prefix="/dispositivos", tags=["panel de sincronización"])


@router.post("/latido")
def latido(datos: LatidoIn, usuario: Usuario = Depends(usuario_actual)):
    return service.latido(usuario, datos.model_dump())


@router.get("/estado")
def estado(usuario: Usuario = Depends(usuario_actual)):
    return service.estado(usuario)

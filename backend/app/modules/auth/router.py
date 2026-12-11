from fastapi import APIRouter, Depends

from app.core.deps import Usuario, publico, usuario_actual
from app.modules.auth import service
from app.modules.auth.schemas import LoginIn

router = APIRouter(prefix="/auth", tags=["sesión"])


@router.post("/login")
def login(datos: LoginIn):
    return service.iniciar_sesion(datos.usuario, datos.clave)


@router.get("/yo")
def yo(usuario: Usuario = Depends(usuario_actual)):
    return publico(usuario)

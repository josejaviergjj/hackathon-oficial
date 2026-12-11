from fastapi import APIRouter, Depends

from app.core.deps import Usuario, publico, solo_organizador, usuario_actual
from app.modules.auth import service
from app.modules.auth.schemas import LoginIn

router = APIRouter(prefix="/auth", tags=["sesión"])


@router.post("/login")
def login(datos: LoginIn):
    return service.iniciar_sesion(datos.usuario, datos.clave)


@router.get("/yo")
def yo(usuario: Usuario = Depends(usuario_actual)):
    return publico(usuario)


@router.post("/como/{stand_id}")
def entrar_como(stand_id: str, _: Usuario = Depends(solo_organizador)):
    """Organizador: sesión del dueño del stand (botón «Entrar como» en Stands)."""
    return service.entrar_como_stand(stand_id)

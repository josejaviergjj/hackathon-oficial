from fastapi import APIRouter, Depends

from app.core.deps import Usuario, usuario_actual
from app.modules.caja import service
from app.modules.caja.schemas import AbrirIn, CerrarIn

router = APIRouter(prefix="/stands/{stand_id}/caja", tags=["caja"])


@router.get("")
def estado_de_la_caja(stand_id: str, usuario: Usuario = Depends(usuario_actual)):
    return service.estado(usuario, stand_id)


@router.post("/abrir", status_code=201)
def abrir_caja(stand_id: str, datos: AbrirIn, usuario: Usuario = Depends(usuario_actual)):
    return service.abrir(usuario, stand_id, datos.fondo.model_dump())


@router.post("/cerrar")
def cerrar_caja(stand_id: str, datos: CerrarIn, usuario: Usuario = Depends(usuario_actual)):
    return service.cerrar(usuario, stand_id, datos.contado.model_dump(), datos.nota)

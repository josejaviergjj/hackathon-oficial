from fastapi import APIRouter, Depends

from app.core.deps import Usuario, usuario_actual
from app.modules.fidelidad import service
from app.modules.fidelidad.opciones import opciones
from app.modules.fidelidad.schemas import ProgramaIn

router = APIRouter(tags=["fidelización"])


@router.get("/fidelidad/opciones")
def opciones_de_la_tarjeta():
    return opciones()


@router.get("/stands/{stand_id}/fidelidad")
def ver_programa(stand_id: str, usuario: Usuario = Depends(usuario_actual)):
    return service.ver_programa(usuario, stand_id)


@router.put("/stands/{stand_id}/fidelidad")
def guardar_programa(stand_id: str, datos: ProgramaIn, usuario: Usuario = Depends(usuario_actual)):
    cambios = datos.model_dump(exclude_unset=True)
    # Niveles y reglas se guardan completos (con sus valores por defecto);
    # el diseño, en cambio, es parcial: solo lo que el stand tocó.
    if datos.niveles is not None:
        cambios["niveles"] = [n.model_dump() for n in datos.niveles]
    if datos.reglas is not None:
        cambios["reglas"] = datos.reglas.model_dump()
    return service.guardar_programa(usuario, stand_id, cambios)

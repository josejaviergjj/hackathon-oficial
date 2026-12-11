from fastapi import APIRouter, Depends, Response

from app.core.deps import Usuario, usuario_actual
from app.modules.fidelidad import service
from app.modules.fidelidad.opciones import opciones
from app.modules.fidelidad.schemas import ProgramaIn, UnirseIn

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


@router.get("/stands/{stand_id}/fidelidad/miembros")
def miembros(stand_id: str, usuario: Usuario = Depends(usuario_actual)):
    return service.miembros(usuario, stand_id)


@router.get("/stands/{stand_id}/fidelidad/tarjetas/{codigo}")
def buscar_tarjeta(stand_id: str, codigo: str, usuario: Usuario = Depends(usuario_actual)):
    return service.buscar_tarjeta(usuario, stand_id, codigo)


# ── Lo que ve el cliente (sin login) ─────────────────────────────────────────

@router.get("/publico/stands/{stand_id}/fidelidad")
def inscripcion(stand_id: str):
    return service.programa_publico(stand_id)


@router.post("/publico/stands/{stand_id}/fidelidad/unirse", status_code=201)
def unirse(stand_id: str, datos: UnirseIn, respuesta: Response):
    tarjeta, creada = service.unirse(stand_id, datos.nombre, datos.telefono)
    if not creada:
        respuesta.status_code = 200  # ya tenía tarjeta: se le devuelve la suya
    return tarjeta


@router.get("/publico/tarjetas/{llave}")
def mi_tarjeta(llave: str):
    return service.tarjeta_por_llave(llave)

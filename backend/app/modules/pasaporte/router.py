from fastapi import APIRouter, Depends, Response

from app.core.deps import Usuario, solo_organizador, usuario_actual
from app.modules.pasaporte import service
from app.modules.pasaporte.opciones import opciones
from app.modules.pasaporte.schemas import ProgramaIn, SellarIn, UnirseIn

router = APIRouter(tags=["pasaporte de la feria"])


@router.get("/pasaporte/opciones")
def opciones_del_pasaporte():
    return opciones()


@router.get("/pasaporte")
def ver_programa(_: Usuario = Depends(usuario_actual)):
    return service.ver_programa()


@router.put("/pasaporte")
def guardar_programa(datos: ProgramaIn, _: Usuario = Depends(solo_organizador)):
    cambios = datos.model_dump(exclude_unset=True)
    # Niveles y reglas se guardan completos (con sus valores por defecto);
    # el diseño, en cambio, es parcial: solo lo que el organizador tocó.
    if datos.niveles is not None:
        cambios["niveles"] = [n.model_dump() for n in datos.niveles]
    if datos.reglas is not None:
        cambios["reglas"] = datos.reglas.model_dump()
    return service.guardar_programa(cambios)


@router.get("/pasaporte/miembros")
def miembros(_: Usuario = Depends(solo_organizador)):
    return service.miembros()


@router.get("/pasaporte/tarjetas/{codigo}")
def buscar_pasaporte(codigo: str, _: Usuario = Depends(usuario_actual)):
    return service.buscar_tarjeta(codigo)


@router.post("/pasaporte/tarjetas/{codigo}/sellos")
def sellar_a_mano(codigo: str, datos: SellarIn, _: Usuario = Depends(solo_organizador)):
    return service.sellar_a_mano(codigo, datos.cantidad, datos.motivo)


@router.get("/pasaporte/premios/{codigo}")
def ver_premio(codigo: str, _: Usuario = Depends(usuario_actual)):
    return service.ver_premio(codigo)


@router.post("/pasaporte/premios/{codigo}/entregar")
def entregar_premio(codigo: str, _: Usuario = Depends(usuario_actual)):
    return service.entregar_premio(codigo)


# ── Lo que ve el visitante (sin login) ───────────────────────────────────────

@router.get("/publico/pasaporte")
def inscripcion():
    return service.programa_publico()


@router.post("/publico/pasaporte/unirse", status_code=201)
def unirse(datos: UnirseIn, respuesta: Response):
    tarjeta, creada = service.unirse(datos.nombre, datos.telefono)
    if not creada:
        respuesta.status_code = 200  # ya tenía pasaporte: se le devuelve el suyo
    return tarjeta


@router.get("/publico/pasaportes/{llave}")
def mi_pasaporte(llave: str):
    return service.tarjeta_por_llave(llave)

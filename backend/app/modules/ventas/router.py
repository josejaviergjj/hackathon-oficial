from fastapi import APIRouter, Depends, Response

from app.core.deps import Usuario, usuario_actual
from app.modules.ventas import service
from app.modules.ventas.schemas import AnularIn, VentaNueva

router = APIRouter(prefix="/ventas", tags=["ventas"])


@router.post("", status_code=201)
def registrar_venta(datos: VentaNueva, respuesta: Response, usuario: Usuario = Depends(usuario_actual)):
    venta, creada = service.registrar(usuario, datos.model_dump())
    if not creada:
        respuesta.status_code = 200  # ya existía: no se duplica
    return venta


@router.get("")
def listar_ventas(standId: str | None = None, fecha: str | None = None, usuario: Usuario = Depends(usuario_actual)):
    return service.listar(usuario, standId, fecha)


@router.post("/{venta_id}/anular")
def anular_venta(venta_id: str, datos: AnularIn, usuario: Usuario = Depends(usuario_actual)):
    return service.anular(usuario, venta_id, datos.motivo)

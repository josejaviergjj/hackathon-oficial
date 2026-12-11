from fastapi import APIRouter, Depends
from fastapi.responses import HTMLResponse

from app.core.deps import Usuario, usuario_actual
from app.modules.recibos import service

router = APIRouter(tags=["recibos"])


@router.get("/ventas/{venta_id}/recibo")
def datos_del_recibo(venta_id: str, usuario: Usuario = Depends(usuario_actual)):
    """Todo lo que lleva el recibo, para dibujar la vista previa en la caja."""
    return service.datos(venta_id, usuario)


@router.get("/publico/recibos/{venta_id}")
def recibo_publico(venta_id: str):
    """El mismo recibo sin login (el id de la venta es un UUID): para el enlace que se manda al cliente."""
    return service.datos(venta_id)


@router.get("/publico/recibos/{venta_id}/imprimir", response_class=HTMLResponse)
def recibo_para_imprimir(venta_id: str, formato: str = "carta", imprimir: bool = False):
    """Página lista para imprimir o guardar en PDF: formato=carta (hoja carta) o ticket (rollo de 80 mm)."""
    return service.html(venta_id, "ticket" if formato == "ticket" else "carta", imprimir)

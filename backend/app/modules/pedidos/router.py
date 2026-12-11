from fastapi import APIRouter, Depends

from app.core.deps import Usuario, usuario_actual
from app.modules.pedidos import service
from app.modules.pedidos.schemas import CambioDeEstado, PedidoIn

router = APIRouter(tags=["pedidos del QR"])


@router.post("/publico/stands/{stand_id}/pedidos", status_code=201)
def hacer_pedido(stand_id: str, datos: PedidoIn):
    return service.crear(stand_id, datos.cliente.model_dump(), [i.model_dump() for i in datos.items], datos.nota)


@router.get("/publico/pedidos/{pedido_id}")
def ver_mi_pedido(pedido_id: str):
    return service.ver_publico(pedido_id)


@router.get("/stands/{stand_id}/pedidos")
def pedidos_del_stand(stand_id: str, estado: str | None = None, usuario: Usuario = Depends(usuario_actual)):
    return service.listar(usuario, stand_id, estado)


@router.patch("/pedidos/{pedido_id}")
def cambiar_estado(pedido_id: str, datos: CambioDeEstado, usuario: Usuario = Depends(usuario_actual)):
    return service.cambiar_estado(usuario, pedido_id, datos.estado)

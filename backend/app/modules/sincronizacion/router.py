from fastapi import APIRouter, Depends

from app.core.deps import Usuario, usuario_actual
from app.modules.sincronizacion import service
from app.modules.sincronizacion.schemas import LoteIn

router = APIRouter(prefix="/ventas", tags=["sin internet"])


@router.post("/sincronizar")
def sincronizar(lote: LoteIn, usuario: Usuario = Depends(usuario_actual)):
    return service.sincronizar(usuario, [v.model_dump() for v in lote.ventas], lote.dispositivoId)

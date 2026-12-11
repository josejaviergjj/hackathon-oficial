from fastapi import APIRouter, Depends

from app.core.deps import Usuario, solo_organizador, usuario_actual
from app.modules.reportes import service

router = APIRouter(prefix="/reportes", tags=["reportes"])


@router.get("/stand/{stand_id}")
def reporte_del_stand(stand_id: str, fecha: str | None = None, usuario: Usuario = Depends(usuario_actual)):
    return service.reporte_stand(usuario, stand_id, fecha)


@router.get("/general")
def reporte_general(fecha: str | None = None, _: Usuario = Depends(solo_organizador)):
    return service.reporte_general(fecha)

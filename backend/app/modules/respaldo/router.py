from typing import Any

from fastapi import APIRouter, Body, Depends

from app.core.deps import Usuario, solo_organizador
from app.modules.respaldo import service

router = APIRouter(prefix="/respaldo", tags=["respaldo"])


@router.get("")
def bajar_respaldo(_: Usuario = Depends(solo_organizador)):
    return service.respaldo()


@router.post("")
def restaurar(paquete: dict[str, Any] = Body(...), _: Usuario = Depends(solo_organizador)):
    return service.restaurar(paquete)

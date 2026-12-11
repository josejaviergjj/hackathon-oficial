from fastapi import APIRouter, Depends

from app.core.deps import Usuario, solo_organizador
from app.modules.tasa import service
from app.modules.tasa.schemas import TasaIn

router = APIRouter(prefix="/tasa", tags=["tasa"])


@router.get("")
def ver_tasa():
    return service.tasa_actual()


@router.put("")
def cambiar_tasa(datos: TasaIn, _: Usuario = Depends(solo_organizador)):
    return service.cambiar_tasa(datos.bsPorUsd)

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.core.deps import Usuario, solo_organizador
from app.modules.demo import service

router = APIRouter(prefix="/demo", tags=["demo"])


class CargarIn(BaseModel):
    reiniciar: bool = True  # vuelve a la semilla antes de cargar (lo normal antes de presentar)


@router.post("/cargar")
def cargar(datos: CargarIn | None = None, _: Usuario = Depends(solo_organizador)):
    return service.cargar((datos or CargarIn()).reiniciar)

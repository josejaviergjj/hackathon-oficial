from fastapi import APIRouter, Depends

from app.core.deps import Usuario, usuario_actual
from app.modules.catalogo_web import service
from app.modules.catalogo_web.schemas import CatalogoWebCambios
from app.modules.catalogo_web.temas import opciones

router = APIRouter(tags=["catálogo web (personalización)"])


@router.get("/catalogo-web/temas")
def temas_y_opciones():
    return opciones()


@router.get("/stands/{stand_id}/catalogo-web")
def ver_personalizacion(stand_id: str, usuario: Usuario = Depends(usuario_actual)):
    return service.ver(usuario, stand_id)


@router.patch("/stands/{stand_id}/catalogo-web")
def personalizar(stand_id: str, datos: CatalogoWebCambios, usuario: Usuario = Depends(usuario_actual)):
    return service.cambiar(usuario, stand_id, datos.model_dump(exclude_unset=True))

"""Lo que ve el comprador al escanear el QR del stand. Sin login."""

from fastapi import APIRouter

from app.modules.catalogo_web.service import pagina_publica

router = APIRouter(prefix="/publico", tags=["público (QR)"])


@router.get("/stands/{stand_id}/catalogo")
def catalogo(stand_id: str):
    return pagina_publica(stand_id)

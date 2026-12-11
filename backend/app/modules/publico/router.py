"""Lo que ve el comprador al escanear el QR del stand. Sin login."""

from fastapi import APIRouter

from app.core.dinero import a_bs
from app.db.almacen import almacen
from app.modules.stands.service import obtener as obtener_stand

router = APIRouter(prefix="/publico", tags=["público (QR)"])


@router.get("/stands/{stand_id}/catalogo")
def catalogo(stand_id: str):
    stand = obtener_stand(stand_id)
    with almacen.leer() as db:
        tasa = db["tasa"]["bsPorUsd"]
        productos = sorted((p for p in db["productos"].values() if p["standId"] == stand_id),
                           key=lambda p: (p["stock"] == 0, p["nombre"]))
        return {
            "stand": {"id": stand["id"], "nombre": stand["nombre"]},
            "tasa": tasa,
            "productos": [
                {"id": p["id"], "nombre": p["nombre"], "emoji": p.get("emoji", ""), "precioUsd": p["precioUsd"],
                 "precioBs": a_bs(p["precioUsd"], tasa), "disponible": p["stock"] > 0}
                for p in productos
            ],
        }

from fastapi import APIRouter

from app.modules.config import service

router = APIRouter(tags=["sistema"])


@router.get("/config")
def configuracion():
    return service.configuracion()

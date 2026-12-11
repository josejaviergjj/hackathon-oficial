from fastapi import APIRouter, Depends, Response

from app.core.deps import Usuario, exigir_acceso_al_stand, solo_organizador, usuario_actual
from app.modules.stands import service
from app.modules.stands.schemas import ListaIn, StandIn

router = APIRouter(tags=["stands"])


@router.get("/stands")
def listar_stands(usuario: Usuario = Depends(usuario_actual)):
    return service.listar(usuario)


@router.post("/stands", status_code=201)
def crear_stand(datos: StandIn, _: Usuario = Depends(solo_organizador)):
    return service.crear(datos.nombre, datos.usuario, datos.emprendedor)


@router.get("/stands/archivados")
def stands_archivados(_: Usuario = Depends(solo_organizador)):
    """Los stands borrados que tenían ventas (se pueden recuperar)."""
    return service.borrados()


@router.delete("/stands/{stand_id}")
def borrar_stand(stand_id: str, _: Usuario = Depends(solo_organizador)):
    """Con ventas se archiva (sus ventas siguen en el reporte); sin ventas se borra del todo."""
    return service.borrar(stand_id)


@router.post("/stands/{stand_id}/restaurar")
def restaurar_stand(stand_id: str, _: Usuario = Depends(solo_organizador)):
    return service.restaurar(stand_id)


@router.get("/stands/{stand_id}")
def ver_stand(stand_id: str, usuario: Usuario = Depends(usuario_actual)):
    stand = service.obtener(stand_id)
    exigir_acceso_al_stand(usuario, stand_id)
    return stand


@router.get("/stands/{stand_id}/listas")
def listas_de_precios(stand_id: str, usuario: Usuario = Depends(usuario_actual)):
    return service.listas(usuario, stand_id)


@router.post("/stands/{stand_id}/listas", status_code=201)
def crear_lista(stand_id: str, datos: ListaIn, usuario: Usuario = Depends(usuario_actual)):
    return service.crear_lista(usuario, stand_id, datos.nombre)


@router.delete("/listas/{lista_id}", status_code=204)
def borrar_lista(lista_id: str, usuario: Usuario = Depends(usuario_actual)):
    service.borrar_lista(usuario, lista_id)
    return Response(status_code=204)

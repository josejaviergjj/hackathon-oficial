from fastapi import APIRouter, Depends, Response

from app.core.deps import Usuario, usuario_actual
from app.modules.catalogo import service
from app.modules.catalogo.schemas import ProductoCambios, ProductoIn

router = APIRouter(tags=["catálogo e inventario"])


@router.get("/stands/{stand_id}/productos")
def listar_productos(stand_id: str, usuario: Usuario = Depends(usuario_actual)):
    return service.listar(usuario, stand_id)


@router.post("/stands/{stand_id}/productos", status_code=201)
def crear_producto(stand_id: str, datos: ProductoIn, usuario: Usuario = Depends(usuario_actual)):
    return service.crear(usuario, stand_id, datos.model_dump())


@router.patch("/productos/{producto_id}")
def cambiar_producto(producto_id: str, datos: ProductoCambios, usuario: Usuario = Depends(usuario_actual)):
    return service.cambiar(usuario, producto_id, datos.model_dump(exclude_unset=True))


@router.delete("/productos/{producto_id}", status_code=204)
def borrar_producto(producto_id: str, usuario: Usuario = Depends(usuario_actual)):
    service.borrar(usuario, producto_id)
    return Response(status_code=204)

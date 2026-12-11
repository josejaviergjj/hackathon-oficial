from fastapi import APIRouter, Depends

from app.core.deps import Usuario, solo_organizador
from app.db.almacen import almacen
from app.modules.feria import service
from app.modules.feria.schemas import FeriaIn, PedidoFeriaIn

router = APIRouter(tags=["página de la feria"])


@router.get("/publico/feria")
def pagina_de_la_feria():
    """Todos los stands publicados con sus productos, para la página principal (sin login)."""
    return service.pagina()


@router.post("/publico/feria/pedidos", status_code=201)
def pedir_en_varios_stands(datos: PedidoFeriaIn):
    return service.pedir(datos.cliente.model_dump(), [i.model_dump() for i in datos.items], datos.nota)


@router.get("/feria")
def datos_de_la_feria():
    with almacen.leer() as db:
        return service.info(db)


@router.patch("/feria")
def cambiar_datos_de_la_feria(datos: FeriaIn, _: Usuario = Depends(solo_organizador)):
    return service.cambiar(datos.model_dump(exclude_unset=True))

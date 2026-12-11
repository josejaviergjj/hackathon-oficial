from fastapi import APIRouter, Depends

from app.core.deps import Usuario, solo_organizador, usuario_actual
from app.db.almacen import almacen
from app.modules.monedas import service
from app.modules.monedas.schemas import MetodoCambio, MetodoIn, MonedaCambio, MonedaIn

router = APIRouter(tags=["monedas y métodos de pago"])


@router.get("/monedas")
def listar_monedas(activas: bool = False):
    return service.listar_monedas(incluir_inactivas=not activas)


@router.post("/monedas", status_code=201)
def crear_moneda(datos: MonedaIn, _: Usuario = Depends(solo_organizador)):
    return service.crear_moneda(datos.model_dump())


@router.put("/monedas/{codigo}")
def editar_moneda(codigo: str, datos: MonedaCambio, _: Usuario = Depends(solo_organizador)):
    return service.editar_moneda(codigo, datos.model_dump())


@router.get("/metodos-pago")
def listar_metodos(standId: str | None = None, inactivos: bool = False, usuario: Usuario = Depends(usuario_actual)):
    if usuario["rol"] != "organizador":
        standId = usuario.get("standId")
    with almacen.leer() as db:
        return service.metodos_del_stand(db, standId, incluir_inactivos=inactivos)


@router.post("/metodos-pago", status_code=201)
def crear_metodo(datos: MetodoIn, usuario: Usuario = Depends(usuario_actual)):
    return service.crear_metodo(usuario, datos.model_dump())


@router.put("/metodos-pago/{id_metodo}")
def editar_metodo(id_metodo: str, datos: MetodoCambio, usuario: Usuario = Depends(usuario_actual)):
    return service.editar_metodo(usuario, id_metodo, datos.model_dump())

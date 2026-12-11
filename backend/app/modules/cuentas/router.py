from fastapi import APIRouter, Depends

from app.core.deps import Usuario, solo_organizador, usuario_actual
from app.modules.cuentas import service
from app.modules.cuentas.schemas import AnularIn, CuentaCambio, CuentaIn, MovimientoIn, TransferenciaIn

router = APIRouter(tags=["cuentas"])


@router.get("/stands/{stand_id}/cuentas")
def cuentas_del_stand(stand_id: str, usuario: Usuario = Depends(usuario_actual)):
    """Cada cuenta con su saldo, lo que no cae en ninguna (`sinCuenta`) y el total en $."""
    return service.listar(usuario, stand_id)


@router.post("/stands/{stand_id}/cuentas", status_code=201)
def crear_cuenta(stand_id: str, datos: CuentaIn, usuario: Usuario = Depends(usuario_actual)):
    return service.crear(usuario, stand_id, {**datos.model_dump(), "datosCobro": datos.datosCobro.model_dump()})


@router.get("/cuentas/resumen")
def resumen_de_cuentas(_: Usuario = Depends(solo_organizador)):
    return service.resumen_general()


@router.patch("/cuentas/{cuenta_id}")
def editar_cuenta(cuenta_id: str, datos: CuentaCambio, usuario: Usuario = Depends(usuario_actual)):
    return service.editar(usuario, cuenta_id, datos.model_dump())


@router.get("/cuentas/{cuenta_id}/movimientos")
def libro_de_la_cuenta(cuenta_id: str, usuario: Usuario = Depends(usuario_actual)):
    """Cobros, vueltos y movimientos con el saldo corrido (lo más nuevo primero)."""
    return service.libro(usuario, cuenta_id)


@router.post("/cuentas/{cuenta_id}/movimientos", status_code=201)
def ingreso_o_retiro(cuenta_id: str, datos: MovimientoIn, usuario: Usuario = Depends(usuario_actual)):
    return service.mover(usuario, cuenta_id, datos.tipo, datos.monto, datos.concepto)


@router.post("/cuentas/transferencias", status_code=201)
def transferir(datos: TransferenciaIn, usuario: Usuario = Depends(usuario_actual)):
    return service.transferir(usuario, datos.model_dump())


@router.post("/movimientos/{movimiento_id}/anular")
def anular_movimiento(movimiento_id: str, datos: AnularIn, usuario: Usuario = Depends(usuario_actual)):
    return service.anular(usuario, movimiento_id, datos.motivo)

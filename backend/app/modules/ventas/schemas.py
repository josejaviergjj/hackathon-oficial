from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints

#: Cualquier moneda configurada (GET /config): USD, BS, EUR, COP…
Moneda = Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, min_length=2, max_length=6)]


class ItemVenta(BaseModel):
    productoId: str
    cantidad: int = Field(gt=0, le=999)


class Pago(BaseModel):
    metodo: str
    moneda: Moneda
    monto: float = Field(gt=0)
    referencia: str | None = Field(default=None, max_length=30)


class ParteVuelto(BaseModel):
    moneda: Moneda
    monto: float = Field(gt=0)


class VentaNueva(BaseModel):
    id: str = Field(min_length=8, max_length=64, description="UUID creado en el dispositivo")
    standId: str
    hechaEn: str | None = Field(default=None, description="Hora del dispositivo al vender (ISO-8601)")
    tasa: float = Field(gt=0, description="Bs por 1 $ con la que se cobró")
    tasas: dict[str, float] | None = Field(default=None, description="Unidades por 1 $ de cada moneda con que se cobró (las que falten salen de la configuración)")
    listaId: str | None = "base"
    items: list[ItemVenta] = Field(min_length=1)
    pagos: list[Pago] = Field(default_factory=list, description="Vacío solo si el total es 0 (premio que cubre todo)")
    vuelto: list[ParteVuelto] = Field(default_factory=list, max_length=6)
    sinConexion: bool = False
    pedidoId: str | None = Field(default=None, description="Pedido del QR que se está cobrando")
    tarjetaCodigo: str | None = Field(default=None, max_length=20, description="Pasaporte de la feria del visitante")
    recompensaCodigo: str | None = Field(default=None, max_length=12, description="Premio que se canjea")


class AnularIn(BaseModel):
    motivo: str = Field(min_length=3, max_length=200)

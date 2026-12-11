from typing import Literal

from pydantic import BaseModel, Field

Moneda = Literal["USD", "BS"]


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
    tasa: float = Field(gt=0, description="Tasa con la que se cobró")
    listaId: str | None = "base"
    items: list[ItemVenta] = Field(min_length=1)
    pagos: list[Pago] = Field(default_factory=list, description="Vacío solo si el total es 0 (premio que cubre todo)")
    vuelto: list[ParteVuelto] = Field(default_factory=list, max_length=3)
    sinConexion: bool = False
    pedidoId: str | None = Field(default=None, description="Pedido del QR que se está cobrando")
    tarjetaCodigo: str | None = Field(default=None, max_length=20, description="Pasaporte de la feria del visitante")
    recompensaCodigo: str | None = Field(default=None, max_length=12, description="Premio que se canjea")


class AnularIn(BaseModel):
    motivo: str = Field(min_length=3, max_length=200)

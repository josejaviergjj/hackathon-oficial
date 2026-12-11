from typing import Literal

from pydantic import BaseModel, Field


class Cliente(BaseModel):
    nombre: str = Field(min_length=1, max_length=40)
    telefono: str | None = Field(default=None, max_length=20)


class ItemPedido(BaseModel):
    productoId: str
    cantidad: int = Field(gt=0, le=50)


class PedidoIn(BaseModel):
    cliente: Cliente
    items: list[ItemPedido] = Field(min_length=1, max_length=20)
    nota: str | None = Field(default=None, max_length=200)


class PagoReportadoIn(BaseModel):
    metodo: str = Field(default="pago_movil", max_length=40)
    referencia: str = Field(min_length=4, max_length=30)
    monto: float = Field(gt=0, description="En la moneda del método (Bs para pago móvil)")
    banco: str | None = Field(default=None, max_length=40, description="Banco desde el que pagó")
    telefono: str | None = Field(default=None, max_length=20)
    captura: str | None = Field(default=None, max_length=700_000, pattern=r"^data:image/(png|jpe?g|webp);base64,",
                                description="Captura del comprobante, reducida en el teléfono (máx. ~500 KB)")


class RevisionDePago(BaseModel):
    estado: Literal["verificado", "rechazado"]
    motivo: str | None = Field(default=None, max_length=200)
    cobrar: bool = Field(default=True, description="Al verificar, cobrar el pedido solo (pagado por internet)")


class CambioDeEstado(BaseModel):
    estado: Literal["aceptado", "listo", "cancelado"]

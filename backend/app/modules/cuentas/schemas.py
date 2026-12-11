from typing import Literal

from pydantic import BaseModel, Field


class DatosCobro(BaseModel):
    banco: str | None = Field(default=None, max_length=40)
    telefono: str | None = Field(default=None, max_length=20)
    documento: str | None = Field(default=None, max_length=20, description="Cédula o RIF")
    titular: str | None = Field(default=None, max_length=60)
    correo: str | None = Field(default=None, max_length=80, description="Para Zelle")
    numeroCuenta: str | None = Field(default=None, max_length=30)


class CuentaIn(BaseModel):
    nombre: str = Field(min_length=1, max_length=30)
    moneda: str = Field(min_length=2, max_length=6)
    saldoInicial: float = Field(default=0, ge=0)
    esEfectivo: bool = False
    metodos: list[str] = Field(default_factory=list, max_length=20)
    datosCobro: DatosCobro = Field(default_factory=DatosCobro)


class CuentaCambio(BaseModel):
    nombre: str | None = Field(default=None, min_length=1, max_length=30)
    moneda: str | None = None
    saldoInicial: float | None = Field(default=None, ge=0)
    esEfectivo: bool | None = None
    activa: bool | None = None
    metodos: list[str] | None = Field(default=None, max_length=20)
    datosCobro: DatosCobro | None = None


class MovimientoIn(BaseModel):
    tipo: Literal["ingreso", "retiro"]
    monto: float = Field(gt=0)
    concepto: str = Field(min_length=2, max_length=120)


class TransferenciaIn(BaseModel):
    desde: str
    hacia: str
    monto: float = Field(gt=0, description="En la moneda de la cuenta de origen")
    montoDestino: float | None = Field(default=None, gt=0, description="Lo que llega, si fue con otra tasa")
    concepto: str | None = Field(default=None, max_length=120)


class AnularIn(BaseModel):
    motivo: str = Field(min_length=3, max_length=200)

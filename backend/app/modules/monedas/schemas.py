from pydantic import BaseModel, Field


class MonedaIn(BaseModel):
    codigo: str = Field(min_length=2, max_length=6, description="EUR, COP, USDT…")
    nombre: str = Field(min_length=1, max_length=30)
    simbolo: str = Field(min_length=1, max_length=5)
    porUsd: float | None = Field(default=None, gt=0, description="Cuántas unidades vale 1 $")
    enBs: float | None = Field(default=None, gt=0, description="O cuántos Bs vale 1 unidad")
    decimales: int = Field(default=2, ge=0, le=8)
    activa: bool = True


class MonedaCambio(BaseModel):
    nombre: str | None = Field(default=None, min_length=1, max_length=30)
    simbolo: str | None = Field(default=None, min_length=1, max_length=5)
    porUsd: float | None = Field(default=None, gt=0)
    enBs: float | None = Field(default=None, gt=0)
    decimales: int | None = Field(default=None, ge=0, le=8)
    activa: bool | None = None


class MetodoIn(BaseModel):
    nombre: str = Field(min_length=1, max_length=30)
    moneda: str = Field(min_length=2, max_length=6)
    daVuelto: bool = Field(default=False, description="Es efectivo: entra al cajón y puede dar vuelto")
    pideReferencia: bool = Field(default=False, description="Trae número de comprobante (pago móvil, Zelle…)")
    activo: bool = True
    standId: str | None = Field(default=None, description="Vacío = para todos los stands (solo el organizador)")


class MetodoCambio(BaseModel):
    nombre: str | None = Field(default=None, min_length=1, max_length=30)
    moneda: str | None = None
    daVuelto: bool | None = None
    pideReferencia: bool | None = None
    activo: bool | None = None

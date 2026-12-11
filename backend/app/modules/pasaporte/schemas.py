from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.modules.pasaporte.opciones import MAX_EN_EL_CAMINO, MAX_NIVELES, MAX_SELLOS

COLOR = r"^#[0-9a-fA-F]{6}$"


class Recompensa(BaseModel):
    """
    Lo que se gana. Cuatro formas:
      · descuento_porcentaje — "20 % en tu compra"   (valor = 20)
      · descuento_monto      — "2 $ de descuento"     (valor = 2)
      · producto             — 1 unidad gratis de `productoId`
      · personalizada        — lo que el stand quiera ("Foto con el chef"); no rebaja nada
    """

    model_config = ConfigDict(extra="forbid")

    tipo: Literal["descuento_porcentaje", "descuento_monto", "producto", "personalizada"]
    valor: float = Field(default=0, ge=0, le=100000)
    productoId: str | None = None
    titulo: str = Field(default="", max_length=60)
    descripcion: str = Field(default="", max_length=200)

    @model_validator(mode="after")
    def coherente(self) -> "Recompensa":
        if self.tipo == "descuento_porcentaje" and not (0 < self.valor <= 100):
            raise ValueError("El porcentaje de descuento debe estar entre 1 y 100.")
        if self.tipo == "descuento_monto" and self.valor <= 0:
            raise ValueError("Indica el monto del descuento.")
        if self.tipo == "producto" and not self.productoId:
            raise ValueError("Elige el producto de regalo.")
        if self.tipo == "personalizada" and not (self.titulo.strip() or self.descripcion.strip()):
            raise ValueError("Describe la recompensa personalizada.")
        return self


class EnElCamino(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sello: int = Field(ge=1, le=MAX_SELLOS - 1)
    recompensa: Recompensa


class Nivel(BaseModel):
    """Una tarjeta del recorrido: cuántos sellos pide y qué da al llenarse."""

    model_config = ConfigDict(extra="forbid")

    id: str | None = Field(default=None, max_length=32)
    nombre: str = Field(default="", max_length=30)
    sellos: int = Field(default=8, ge=2, le=MAX_SELLOS)
    color: str | None = Field(default=None, pattern=COLOR)
    recompensa: Recompensa
    enElCamino: list[EnElCamino] = Field(default_factory=list, max_length=MAX_EN_EL_CAMINO)

    @model_validator(mode="after")
    def camino_coherente(self) -> "Nivel":
        vistos: set[int] = set()
        for e in self.enElCamino:
            if e.sello >= self.sellos:
                raise ValueError(f"El premio del sello {e.sello} no cabe en una tarjeta de {self.sellos} sellos.")
            if e.sello in vistos:
                raise ValueError(f"Hay dos premios en el sello {e.sello}.")
            vistos.add(e.sello)
        self.enElCamino.sort(key=lambda e: e.sello)
        return self


class DisenoTarjeta(BaseModel):
    """Todo opcional: se guarda encima de lo que había (o del estilo elegido)."""

    model_config = ConfigDict(extra="forbid")

    estilo: Literal["clasica", "degradado", "minimal", "noche", "kraft"] | None = None
    colorFondo: str | None = Field(default=None, pattern=COLOR)
    colorFondo2: str | None = Field(default=None, pattern=COLOR)
    colorTexto: str | None = Field(default=None, pattern=COLOR)
    colorSello: str | None = Field(default=None, pattern=COLOR)
    icono: Literal["logo", "check", "x", "estrella", "corazon", "taza", "circulo", "diamante", "rayo", "regalo", "numero"] | None = None
    selloVacio: Literal["circulo", "punteado", "tenue", "numero"] | None = None
    forma: Literal["circulo", "cuadrado", "redondeado"] | None = None
    tamanoFigura: Literal["pequena", "mediana", "grande"] | None = None
    inclinar: bool | None = None
    marcarPremios: bool | None = None
    mostrarLogo: bool | None = None
    titulo: str | None = Field(default=None, max_length=60)
    mensaje: str | None = Field(default=None, max_length=120)
    condiciones: str | None = Field(default=None, max_length=600)


class Reglas(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # "stand": un sello por cada stand distinto en cada nivel (lo normal en la feria).
    # "compra": un sello por compra, aunque sea en el mismo stand.
    sellosPor: Literal["stand", "compra"] = "stand"
    compraMinima: float = Field(default=0, ge=0, le=100000)


class ProgramaIn(BaseModel):
    """Todo opcional: lo que no llega queda como estaba. `niveles` reemplaza la lista completa."""

    model_config = ConfigDict(extra="forbid")

    activo: bool | None = None
    nombre: str | None = Field(default=None, min_length=2, max_length=50)
    diseno: DisenoTarjeta | None = None
    reglas: Reglas | None = None
    niveles: list[Nivel] | None = Field(default=None, min_length=1, max_length=MAX_NIVELES)
    alTerminar: Literal["repetir_ultimo", "reiniciar", "terminar"] | None = None


class UnirseIn(BaseModel):
    nombre: str = Field(min_length=1, max_length=40)
    telefono: str = Field(min_length=7, max_length=20)


class SellarIn(BaseModel):
    cantidad: int = Field(default=1, ge=1, le=10)
    motivo: str = Field(default="Sello a mano", min_length=2, max_length=80)

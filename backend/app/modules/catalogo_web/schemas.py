from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Color = Field(pattern=r"^#[0-9a-fA-F]{6}$")


class Diseno(BaseModel):
    """Lo que el emprendedor cambió encima del tema. Lo que no mande, queda como estaba."""

    model_config = ConfigDict(extra="forbid")

    tema: str | None = Field(default=None, pattern=r"^[a-z_]{2,24}$")
    color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    fondo: Literal["claro", "oscuro"] | None = None
    esquinas: Literal["rectas", "suaves", "redondas"] | None = None
    tarjeta: Literal["borde", "sombra", "plana"] | None = None
    tamano: Literal["grande", "mediano", "chico"] | None = None
    letra: Literal["moderna", "elegante", "amigable", "clasica", "urbana", "dulce", "geometrica", "letrero"] | None = None
    distribucion: Literal["cuadricula", "lista"] | None = None


class Redes(BaseModel):
    model_config = ConfigDict(extra="forbid")

    instagram: str | None = Field(default=None, max_length=120)
    tiktok: str | None = Field(default=None, max_length=120)
    facebook: str | None = Field(default=None, max_length=120)


class CatalogoWebCambios(BaseModel):
    """Todos los campos son opcionales: se guarda solo lo que llega."""

    model_config = ConfigDict(extra="forbid")

    publicado: bool | None = None
    titulo: str | None = Field(default=None, max_length=80)
    eslogan: str | None = Field(default=None, max_length=160)
    descripcion: str | None = Field(default=None, max_length=600)
    logo: str | None = Field(default=None, max_length=500, description="Emoji o URL de una imagen")
    portada: str | None = Field(default=None, max_length=500, description="URL de la imagen de portada")
    whatsapp: str | None = Field(default=None, max_length=20)
    redes: Redes | None = None
    diseno: Diseno | None = None
    listaId: str | None = Field(default=None, description="Lista de precios que muestra el catálogo")
    monedas: list[Literal["USD", "BS"]] | None = Field(default=None, min_length=1, max_length=2)
    mostrarAgotados: bool | None = None
    pedidosPorWhatsapp: bool | None = None
    destacados: list[str] | None = Field(default=None, max_length=12)
    destacadosTitulo: str | None = Field(default=None, max_length=40)
    ocultos: list[str] | None = Field(default=None, description="Productos que no salen en el catálogo")
    descripciones: dict[str, str] | None = Field(default=None, description="{productoId: texto para el catálogo}")

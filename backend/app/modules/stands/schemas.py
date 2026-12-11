from pydantic import BaseModel, Field


class StandIn(BaseModel):
    nombre: str = Field(min_length=2, max_length=60)
    usuario: str = Field(min_length=2, max_length=30, description="Usuario con el que entra el emprendedor")
    emprendedor: str | None = Field(default=None, max_length=60, description="Nombre de la persona")


class ListaIn(BaseModel):
    nombre: str = Field(min_length=1, max_length=30)

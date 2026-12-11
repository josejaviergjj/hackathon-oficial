from pydantic import BaseModel, Field


class LatidoIn(BaseModel):
    dispositivoId: str = Field(min_length=8, max_length=64, description="UUID que el navegador guarda en localStorage")
    standId: str
    nombre: str = Field(default="Caja", max_length=40, description="Cómo se ve en el panel: 'Caja de Carmen', 'Tablet 2'…")
    pendientes: int = Field(ge=0, le=100000, description="Ventas en la cola sin subir")
    ultimaSincronizacion: str | None = Field(default=None, description="Cuándo subió su cola por última vez (ISO)")
    simulandoSinInternet: bool = Field(default=False, description="El interruptor de la demo está activo")

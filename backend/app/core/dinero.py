"""
Reglas de dinero (las mismas que en CONTRATO.md).

Todo se lleva en USD; un monto en otra moneda pasa a USD dividiendo entre su
tasa (unidades por 1 $) congelada en la venta. La cuenta que siempre debe cerrar:

    Σ pagos (USD) − Σ vuelto (USD) = total (USD)   ± TOLERANCIA
"""

from decimal import ROUND_HALF_UP, Decimal

TOLERANCIA = 0.01  # USD


def r2(valor: float) -> float:
    """Redondeo a 2 decimales como en la calculadora (0,005 → 0,01), no el del banquero."""
    return float(Decimal(str(valor)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def a_usd(monto: float, moneda: str, tasas: dict[str, float] | float) -> float:
    """`tasas` = unidades por 1 $ de cada moneda. Un número solo es la tasa del bolívar (ventas viejas)."""
    if moneda == "USD":
        return monto
    if not isinstance(tasas, dict):
        return monto / tasas
    return monto / tasas[moneda]


def a_bs(monto_usd: float, tasa: float) -> float:
    return r2(monto_usd * tasa)

"""
Reglas de dinero (las mismas que en CONTRATO.md).

Todo se lleva en USD; un monto en Bs pasa a USD dividiendo entre la tasa de la
venta. La cuenta que siempre debe cerrar:

    Σ pagos (USD) − Σ vuelto (USD) = total (USD)   ± TOLERANCIA
"""

from decimal import ROUND_HALF_UP, Decimal

TOLERANCIA = 0.01  # USD


def r2(valor: float) -> float:
    """Redondeo a 2 decimales como en la calculadora (0,005 → 0,01), no el del banquero."""
    return float(Decimal(str(valor)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def a_usd(monto: float, moneda: str, tasa: float) -> float:
    return monto if moneda == "USD" else monto / tasa


def a_bs(monto_usd: float, tasa: float) -> float:
    return r2(monto_usd * tasa)

"""
Lo que puede cambiar sin tocar el código del frontend.

Las monedas y los métodos de pago ya no están escritos aquí: los configura el
organizador (ver `app/modules/monedas`). La caja los lee de GET /config y los
muestra sola.
"""

from app.modules.monedas.service import configuracion, metodo  # noqa: F401  (los usan otros módulos)

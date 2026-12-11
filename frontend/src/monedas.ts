// Monedas configurables (CONTRATO.md "Monedas y métodos de pago").
// Todo se lleva en USD; cada moneda tiene porUsd = cuántas unidades vale 1 $.
// USD vale 1 y BS usa la tasa del día; las demás (EUR, COP, USDT…) vienen de GET /config.

import { CLAVES, leer } from './almacenLocal'
import { bs, usd } from './formato'
import type { Config, Moneda } from './tipos'

interface Detalle {
  simbolo: string
  porUsd: number
  decimales: number
}

let detalle: Record<string, Detalle> = {}

/** Toma las tasas y símbolos de la configuración (se llama al cargar /config). */
export function setMonedas(config: Config | null) {
  detalle = {}
  for (const [codigo, porUsd] of Object.entries(config?.tasas ?? {}))
    detalle[codigo] = { simbolo: codigo, porUsd, decimales: 2 }
  for (const m of config?.monedasDetalle ?? [])
    detalle[m.codigo] = { simbolo: m.simbolo || m.codigo, porUsd: m.porUsd, decimales: m.decimales ?? 2 }
}
setMonedas(leer<Config | null>(CLAVES.config, null))

/** Unidades de la moneda por 1 $. BS usa la tasa de la venta. */
export function porUsd(moneda: Moneda, tasaBs: number): number {
  if (moneda === 'USD') return 1
  if (moneda === 'BS') return tasaBs
  return detalle[moneda]?.porUsd ?? 0
}

/** Tasas que congela la venta: las de /config, con la tasa de Bs del dispositivo. */
export function tasasDeLaVenta(tasaBs: number): Record<string, number> | undefined {
  const otras = Object.fromEntries(Object.entries(detalle).map(([c, d]) => [c, d.porUsd]))
  return Object.keys(otras).length ? { ...otras, USD: 1, BS: tasaBs } : undefined
}

export const simbolo = (moneda: Moneda) => (moneda === 'USD' ? '$' : moneda === 'BS' ? 'Bs' : (detalle[moneda]?.simbolo ?? moneda))

/** Monto con el formato de su moneda: $ 1,00 · Bs 52,50 · € 0,92 */
export function enMoneda(n: number, moneda: Moneda): string {
  if (moneda === 'USD') return usd(n)
  if (moneda === 'BS') return bs(n)
  const dec = detalle[moneda]?.decimales ?? 2
  return `${simbolo(moneda)} ${n.toLocaleString('es-VE', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`
}

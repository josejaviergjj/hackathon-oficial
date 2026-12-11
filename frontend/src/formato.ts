// Redondeo y formato de dinero (reglas de CONTRATO.md: 2 decimales).

export const r2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100

const fmt = new Intl.NumberFormat('es-VE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export const usd = (n: number): string => `$ ${fmt.format(n)}`
export const bs = (n: number): string => `Bs ${fmt.format(n)}`

/** Día YYYY-MM-DD en hora de Venezuela (UTC-4 fijo). */
export function diaVenezuela(fecha: Date | string = new Date()): string {
  const ms = new Date(fecha).getTime() - 4 * 60 * 60 * 1000
  return new Date(ms).toISOString().slice(0, 10)
}

/** Convierte lo que escribe el usuario ("3,5" o "3.5") a número. */
export function aNumero(texto: string): number {
  const n = Number(texto.replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

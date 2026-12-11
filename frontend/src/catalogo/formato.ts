// Formato de montos del catálogo.
export const usd = (n: number) => `$${n.toFixed(2)}`
export const bs = (n: number) =>
  `Bs ${n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

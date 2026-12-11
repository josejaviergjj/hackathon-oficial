// Monograma de un producto: sus iniciales sobre un color fijo que sale del nombre.
// Reemplaza al emoji: se ve sobrio y cada producto se distingue de un vistazo.

const TONOS = [
  ['#fde4d3', '#9a3412'],
  ['#dbeafe', '#1e40af'],
  ['#dcfce7', '#166534'],
  ['#fef3c7', '#92400e'],
  ['#ede9fe', '#5b21b6'],
  ['#fce7f3', '#9d174d'],
  ['#ccfbf1', '#115e59'],
  ['#e0e7ff', '#3730a3'],
]

export function iniciales(nombre: string) {
  const palabras = nombre.replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter((p) => p.length > 2 || /\d/.test(p))
  const base = palabras.length ? palabras : nombre.split(/\s+/)
  return ((base[0]?.[0] ?? '') + (base[1]?.[0] ?? base[0]?.[1] ?? '')).toUpperCase()
}

/** [fondo, tinta] fijos para un nombre: el mismo producto siempre del mismo color. */
export function tono(nombre: string) {
  let h = 0
  for (const c of nombre) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return TONOS[h % TONOS.length]
}

export function Monograma({ nombre, className = '' }: { nombre: string; className?: string }) {
  const [fondo, texto] = tono(nombre)
  return (
    <span className={`monograma ${className}`} style={{ background: fondo, color: texto }} aria-hidden="true">
      {iniciales(nombre)}
    </span>
  )
}

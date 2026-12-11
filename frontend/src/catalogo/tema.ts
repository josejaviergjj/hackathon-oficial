// Convierte el diseño del stand (disenoFinal) en variables CSS y carga su letra.
import type { CSSProperties } from 'react'
import type { DisenoFinal } from './api'

// Una Google Font por letra. `soloTitulos`: letras decorativas que no se leen
// bien en párrafos; el texto normal usa la letra del sistema.
const LETRAS: Record<string, { familia: string; google: string; soloTitulos?: boolean }> = {
  moderna: { familia: "'Inter'", google: 'Inter:wght@400;600;800' },
  elegante: { familia: "'Playfair Display'", google: 'Playfair+Display:wght@400;700' },
  amigable: { familia: "'Nunito'", google: 'Nunito:wght@400;700;800' },
  clasica: { familia: "'Lora'", google: 'Lora:wght@400;700' },
  urbana: { familia: "'Bebas Neue'", google: 'Bebas+Neue', soloTitulos: true },
  dulce: { familia: "'Pacifico'", google: 'Pacifico', soloTitulos: true },
  geometrica: { familia: "'Poppins'", google: 'Poppins:wght@400;600;800' },
  letrero: { familia: "'Lobster'", google: 'Lobster', soloTitulos: true },
}

const SISTEMA = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"

export const DISENO_POR_DEFECTO: DisenoFinal = {
  tema: 'feria',
  color: '#F97316',
  fondo: 'claro',
  esquinas: 'redondas',
  tarjeta: 'sombra',
  tamano: 'mediano',
  letra: 'amigable',
  distribucion: 'cuadricula',
}

/** Añade al <head> la hoja de Google Fonts de esa letra (una sola vez). */
export function cargarLetra(letra: string): void {
  const info = LETRAS[letra]
  if (!info) return
  const idLink = `letra-${letra}`
  if (document.getElementById(idLink)) return
  const link = document.createElement('link')
  link.id = idLink
  link.rel = 'stylesheet'
  link.href = `https://fonts.googleapis.com/css2?family=${info.google}&display=swap`
  document.head.appendChild(link)
}

/** Texto blanco o negro según lo claro que sea el color principal. */
function textoSobre(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#111111' : '#ffffff'
}

/** Variables CSS para pintar el catálogo con el diseño del stand. */
export function estiloDelDiseno(d: DisenoFinal): CSSProperties {
  const oscuro = d.fondo === 'oscuro'
  const letra = LETRAS[d.letra]
  const titulos = letra ? `${letra.familia}, ${SISTEMA}` : SISTEMA
  const texto = letra && !letra.soloTitulos ? titulos : SISTEMA
  const radio = { rectas: '0px', suaves: '8px', redondas: '18px' }[d.esquinas]
  const minTarjeta = { grande: '15rem', mediano: '11rem', chico: '8rem' }[d.tamano]

  return {
    '--cw-color': d.color,
    '--cw-sobre-color': textoSobre(d.color),
    '--cw-fondo': oscuro ? '#111114' : '#fafaf9',
    '--cw-tarjeta': oscuro ? '#1c1c21' : '#ffffff',
    '--cw-texto': oscuro ? '#f4f4f5' : '#18181b',
    '--cw-suave': oscuro ? '#a1a1aa' : '#71717a',
    '--cw-linea': oscuro ? '#2e2e35' : '#e4e4e7',
    '--cw-radio': radio,
    '--cw-min-tarjeta': minTarjeta,
    '--cw-letra-titulos': titulos,
    '--cw-letra-texto': texto,
    colorScheme: oscuro ? 'dark' : 'light',
  } as CSSProperties
}

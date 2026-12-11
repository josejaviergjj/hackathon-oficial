// Íconos de los sellos del pasaporte, dibujados en SVG (sin emojis).
// Rellenos con currentColor: toman el color del texto del sello.
import type { ReactNode } from 'react'

const FIGURAS: Record<string, ReactNode> = {
  check: <path d="M4.5 12.5 9.5 17.5 19.5 6.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />,
  x: <path d="M6 6 18 18M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />,
  estrella: <path d="M12 2.8 14.8 8.6 21.1 9.4 16.5 13.8 17.6 20.1 12 17.1 6.4 20.1 7.5 13.8 2.9 9.4 9.2 8.6Z" />,
  corazon: <path d="M12 20.5S3 15 3 8.8A4.6 4.6 0 0 1 12 6.6 4.6 4.6 0 0 1 21 8.8C21 15 12 20.5 12 20.5Z" />,
  taza: (
    <>
      <path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" />
      <path d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M8 3.5c-.8 1 .8 2 0 3M12 3.5c-.8 1 .8 2 0 3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </>
  ),
  circulo: <circle cx="12" cy="12" r="7.5" />,
  diamante: <path d="M12 2.5 21.5 12 12 21.5 2.5 12Z" />,
  rayo: <path d="M13.5 2 5 13.5h6L10 22l9-12h-6.2z" />,
  regalo: (
    <>
      <rect x="3.5" y="9" width="17" height="4" rx="1" />
      <rect x="5" y="13" width="14" height="8" rx="1" />
      <path d="M12 9v12" stroke="rgb(0 0 0 / 25%)" strokeWidth="1.6" />
      <path d="M12 9C10 5 6.5 5.5 7 7.5S12 9 12 9Zm0 0c2-4 5.5-3.5 5-1.5S12 9 12 9Z" />
    </>
  ),
}

export const hayIcono = (nombre: string) => nombre in FIGURAS

export function SelloIcono({ nombre }: { nombre: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="pp-icono">
      {FIGURAS[nombre] ?? FIGURAS.estrella}
    </svg>
  )
}

/** Iniciales de un stand (para el sello "logo" cuando el logo no es una imagen). */
export function inicialesStand(nombre: string) {
  const p = nombre.split(/\s+/).filter((x) => x.length > 2)
  const base = p.length ? p : nombre.split(/\s+/)
  return ((base[0]?.[0] ?? '') + (base[1]?.[0] ?? '')).toUpperCase()
}

const esImagen = (logo: string | null | undefined) => !!logo && /^(https?:|data:image|\/)/.test(logo)

/** Logo pequeño de un stand: la imagen si la hay; si no, sus iniciales en un círculo. */
export function LogoStand({ logo, nombre }: { logo: string | null | undefined; nombre: string }) {
  return esImagen(logo) ? (
    <img className="pp-stand__logo" src={logo!} alt="" />
  ) : (
    <span className="pp-stand__logo pp-stand__logo--iniciales" aria-hidden="true">{inicialesStand(nombre)}</span>
  )
}

// Íconos de línea propios (24×24, trazo con currentColor) para el menú y la barra.
import type { ReactNode } from 'react'

const TRAZOS: Record<string, ReactNode> = {
  caja: (
    <>
      <rect x="3" y="10" width="18" height="10" rx="2" />
      <path d="M7 10V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v5M7 14h2M11 14h2M15 14h2M7 17h10" />
    </>
  ),
  ventas: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3" />,
  turno: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M6 9.5v5M18 9.5v5" />
    </>
  ),
  inventario: <path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5zM3.5 7.5 12 12l8.5-4.5M12 12v9" />,
  catalogo: (
    <>
      <path d="M4 9h16l-1-5H5zM5 9v11h14V9" />
      <path d="M10 20v-5h4v5" />
    </>
  ),
  reporte: <path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6" />,
  general: (
    <>
      <path d="M12 3a9 9 0 1 0 9 9h-9z" />
      <path d="M15 3.5A9 9 0 0 1 20.5 9H15z" />
    </>
  ),
  sync: <path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4" />,
  stands: (
    <>
      <path d="M3 10 5 4h14l2 6M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M5 12v8h14v-8" />
    </>
  ),
  pasaporte: (
    <>
      <path d="M4 7a2 2 0 0 0 2-2h12a2 2 0 0 0 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 0-2 2H6a2 2 0 0 0-2-2v-3a2 2 0 0 0 0-4z" />
      <path d="M14 7v2M14 11v2M14 15v2" />
    </>
  ),
  tasa: <path d="M4 8h13l-3-3M20 16H7l3 3" />,
  cuentas: (
    <>
      <path d="M3 10l9-6 9 6" />
      <path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" />
    </>
  ),
  monedas: (
    <>
      <circle cx="9" cy="9" r="5.5" />
      <path d="M14.3 10.2A5.5 5.5 0 1 1 9.8 14.6" />
    </>
  ),
  salir: <path d="M9 4H5v16h4M15 8l4 4-4 4M19 12H9" />,
  campana: <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0M12 3v2" />,
  feria: (
    <>
      <path d="M3 9 12 4l9 5M4 9v11h16V9M9 20v-5h6v5" />
      <path d="M8 9a2 2 0 0 0 4 0 2 2 0 0 0 4 0" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  cerrar: <path d="M6 6l12 12M18 6 6 18" />,
}

export type NombreIcono = keyof typeof TRAZOS

export function Icono({ nombre, tam = 20 }: { nombre: NombreIcono; tam?: number }) {
  return (
    <svg
      width={tam}
      height={tam}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="icono"
    >
      {TRAZOS[nombre]}
    </svg>
  )
}

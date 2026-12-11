// Catálogo público del stand (sin login), para el QR.
// Formato: CONTRATO.md → GET /api/publico/stands/:standId/catalogo
import { API_URL } from '../api'

export interface ProductoPublico {
  id: string
  nombre: string
  emoji: string
  precioUsd: number
  precioBs: number
  disponible: boolean
}

export interface CatalogoPublico {
  stand: { id: string; nombre: string }
  tasa: number
  productos: ProductoPublico[]
}

// Dirección pública del catálogo; a esta URL apunta el QR del stand.
export const URL_PUBLICA = 'https://hackathon-oficial.vercel.app'

export function urlCatalogo(standId: string): string {
  return `${URL_PUBLICA}/c/${encodeURIComponent(standId)}`
}

// Devuelve el standId si la ruta actual es /c/<standId>, si no null.
export function standIdDesdeRuta(pathname = window.location.pathname): string | null {
  const m = pathname.match(/^\/c\/([^/]+)\/?$/)
  return m ? decodeURIComponent(m[1]) : null
}

export async function getCatalogo(
  standId: string,
  signal?: AbortSignal,
): Promise<CatalogoPublico> {
  const res = await fetch(
    `${API_URL}/publico/stands/${encodeURIComponent(standId)}/catalogo`,
    { signal },
  )
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    throw new Error(
      body && typeof body.error === 'string' ? body.error : `HTTP ${res.status}`,
    )
  }
  return body as CatalogoPublico
}

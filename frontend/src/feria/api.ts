// Página principal de la feria (CONTRATO.md "Página principal de la feria"). Sin login.
import { API_URL } from '../api'
import type { Pedido } from '../catalogo/api'

export interface Feria {
  nombre: string
  eslogan: string | null
  descripcion: string | null
  lugar: string | null
  horario: string | null
  logo: string | null
  color: string
}

export interface ProductoFeria {
  id: string
  standId: string
  stand: string
  nombre: string
  precioUsd: number
  precioBs: number
  disponible: boolean
  destacado?: boolean
  descripcion?: string | null
}

export interface StandFeria {
  id: string
  nombre: string
  emprendedor: string | null
  eslogan: string | null
  logo: string | null
  iniciales: string
  color: string
  cajaAbierta: boolean
  cantidadProductos: number
  desdeUsd: number | null
  catalogo: string
}

export interface DatosFeria {
  feria: Feria
  tasa: number
  stands: StandFeria[]
  productos: ProductoFeria[]
}

/** `perdido`: el servidor ya no lo tiene (se reinició); se ofrece reenviarlo (#36). */
export type PedidoFeria = Pedido & { stand: string; perdido?: boolean }

export interface ResultadoPedidoFeria {
  grupo: string
  pedidos: PedidoFeria[]
  totalUsd: number
  totalBs: number
}

export class ErrorFeria extends Error {
  codigo: string
  constructor(mensaje: string, codigo: string) {
    super(mensaje)
    this.codigo = codigo
  }
}

async function pedir<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_URL}${ruta}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json' },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    })
  } catch {
    throw new ErrorFeria('No hay conexión con el servidor. Intenta de nuevo en un momento.', 'SIN_CONEXION')
  }
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ErrorFeria(body?.error ?? `HTTP ${res.status}`, body?.codigo ?? `HTTP_${res.status}`)
  return body as T
}

export const getFeria = () => pedir<DatosFeria>('GET', '/publico/feria')
export const pedirEnFeria = (p: {
  cliente: { nombre: string; telefono: string | null }
  items: { productoId: string; cantidad: number }[]
  nota: string | null
}) => pedir<ResultadoPedidoFeria>('POST', '/publico/feria/pedidos', p)
export const getPedido = (id: string) => pedir<Pedido>('GET', `/publico/pedidos/${encodeURIComponent(id)}`)

export const esRutaFeria = (path = window.location.pathname) => /^\/feria\/?$/.test(path)

// Tipos de la API, copiados de CONTRATO.md. Si el contrato cambia, cambia esto.

export type Rol = 'organizador' | 'emprendedor'
export type Moneda = 'USD' | 'BS'

export interface Usuario {
  id: string
  nombre: string
  usuario: string
  rol: Rol
  standId: string | null
}
export interface Stand {
  id: string
  nombre: string
  emprendedor: string
}
export interface Producto {
  id: string
  standId: string
  nombre: string
  precioUsd: number
  stock: number
  emoji: string
  /** {listaId: precio USD}. Si la lista no está, se usa precioUsd. */
  precios: Record<string, number>
  /** Avisa de stock bajo si stock <= stockMinimo (por defecto 3). */
  stockMinimo?: number
}
/** La lista base tiene id "base" ("Detal") y es el precioUsd del producto. */
export interface ListaPrecios {
  id: string
  nombre: string
  base: boolean
  standId?: string
}
export interface Tasa {
  bsPorUsd: number
  actualizadaEn: string
  modo: 'automatica' | 'manual'
  fuente: string
}

export interface ItemVenta {
  productoId: string
  cantidad: number
}
export interface LineaVenta {
  productoId: string
  nombre: string
  precioUsd: number
  cantidad: number
  subtotalUsd: number
}
export interface Pago {
  metodo: string
  moneda: Moneda
  monto: number
  referencia?: string
}
export interface ParteVuelto {
  moneda: Moneda
  monto: number
}

export interface VentaNueva {
  id: string
  standId: string
  hechaEn: string
  tasa: number
  listaId?: string
  items: ItemVenta[]
  pagos: Pago[]
  vuelto: ParteVuelto[]
  sinConexion: boolean
  pedidoId?: string
}

export interface Venta extends Omit<VentaNueva, 'items'> {
  lineas: LineaVenta[]
  totalUsd: number
  totalBs: number
  vendedorId: string
  recibidaEn: string
  alertas: string[]
  anulada?: { en: string; por: string; motivo: string } | null
}

export interface SesionCaja {
  id: string
  standId: string
  abiertaEn: string
  abiertaPor: string
  /** Efectivo con el que se abrió (para dar vuelto). */
  fondo: PorMoneda
  /** fondo + efectivo cobrado − vuelto dado (al momento). */
  esperado: PorMoneda
  cantidadVentas: number
  cerradaEn: string | null
  contado: PorMoneda | null
  /** contado − esperado (negativo = falta dinero). */
  diferencia: PorMoneda | null
  nota: string | null
}
export interface EstadoCaja {
  abierta: SesionCaja | null
  cerradas: SesionCaja[]
}
export type EstadoPedido = 'pendiente' | 'aceptado' | 'listo' | 'cobrado' | 'cancelado'
/** Pedido hecho por el comprador desde el catálogo del QR. */
export interface Pedido {
  id: string
  /** Número corto para llamar al cliente, p. ej. "A-007". */
  numero: string
  standId: string
  estado: EstadoPedido
  cliente: { nombre: string; telefono: string | null }
  nota: string | null
  /** Precios del momento del pedido (informativos: vale el de la caja al cobrar). */
  lineas: LineaVenta[]
  totalUsd: number
  totalBs: number
  creadoEn: string
  actualizadoEn: string
  ventaId: string | null
}

export interface StockBajo {
  productoId: string
  standId: string
  nombre: string
  stock: number
  stockMinimo: number
}

export interface MetodoPago {
  id: string
  nombre: string
  moneda: Moneda
  daVuelto: boolean
  pideReferencia: boolean
}
export interface Config {
  monedas: Moneda[]
  metodosPago: MetodoPago[]
}

export interface Sesion {
  token: string
  usuario: Usuario
}

export interface ResultadoSync {
  id: string
  estado: 'creada' | 'ya_existia' | 'rechazada'
  codigo?: string
  error?: string
}
export interface RespuestaSync {
  resultados: ResultadoSync[]
  productos: Producto[]
}

export interface MontoPorMetodo {
  metodo: string
  moneda: Moneda
  monto: number
}
export interface Alerta {
  ventaId: string
  standId?: string
  codigo: string
  detalle: string
}
export type PorMoneda = Record<Moneda, number>

export interface ReporteStand {
  standId: string
  nombre: string
  fecha: string
  cantidadVentas: number
  totalUsd: number
  totalBs: number
  porMetodo: MontoPorMetodo[]
  vueltoEntregado: PorMoneda
  efectivoEnCaja: PorMoneda
  productos: { productoId: string; nombre: string; cantidad: number; totalUsd: number }[]
  ventasSinConexion: number
  ventasAnuladas?: number
  caja?: SesionCaja | null
  stockBajo?: StockBajo[]
  alertas: Alerta[]
}

export interface ReporteGeneral {
  fecha: string
  tasa: number
  cantidadVentas: number
  totalUsd: number
  totalBs: number
  porMetodo: MontoPorMetodo[]
  efectivoEnCaja: PorMoneda
  stands: { standId: string; nombre: string; cantidadVentas: number; totalUsd: number }[]
  ventasAnuladas?: number
  stockBajo?: StockBajo[]
  alertas: Alerta[]
}

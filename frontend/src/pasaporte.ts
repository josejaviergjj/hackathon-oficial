// Descuento de un premio del pasaporte. Es la MISMA cuenta que hace el backend
// (pasaporte.descuento_de): el cobro se cuadra contra subtotal − descuento.
import { r2 } from './formato'
import { precioDe } from './precios'
import type { ItemVenta, Producto, Recompensa } from './tipos'

export type Descuento = { usd: number; error: null } | { usd: 0; error: string }

export function descuentoDe(
  premio: (Recompensa & { titulo: string }) | null,
  items: ItemVenta[],
  productos: Producto[],
  listaId: string,
  subtotalUsd: number,
): Descuento {
  if (!premio) return { usd: 0, error: null }
  switch (premio.tipo) {
    case 'descuento_porcentaje':
      return { usd: r2((subtotalUsd * premio.valor) / 100), error: null }
    case 'descuento_monto':
      return { usd: r2(Math.min(premio.valor, subtotalUsd)), error: null }
    case 'producto': {
      const enCarrito = items.find((it) => it.productoId === premio.productoId)
      const p = productos.find((x) => x.id === premio.productoId)
      if (!enCarrito || !p)
        return { usd: 0, error: `Añade al carrito el producto del premio (${premio.titulo}) para canjearlo.` }
      return { usd: precioDe(p, listaId), error: null } // 1 unidad gratis
    }
    default:
      return { usd: 0, error: null } // personalizada: se entrega, no rebaja
  }
}

/** Normaliza lo que escribe el cajero: "pf-4f7k " -> "PF-4F7K". */
export const codigoLimpio = (texto: string) => texto.trim().toUpperCase().replace(/\s+/g, '')

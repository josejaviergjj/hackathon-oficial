// Precio de un producto según la lista elegida en la caja (ver CONTRATO.md).
import { r2 } from './formato'
import type { ItemVenta, ListaPrecios, Producto } from './tipos'

export const LISTA_BASE: ListaPrecios = { id: 'base', nombre: 'Detal', base: true }

export function precioDe(p: Producto, listaId = 'base'): number {
  return p.precios?.[listaId] ?? p.precioUsd
}

/** Total en USD de un carrito, con la lista elegida. */
export function totalUsd(items: ItemVenta[], productos: Producto[], listaId = 'base'): number {
  return r2(
    items.reduce((s, it) => {
      const p = productos.find((x) => x.id === it.productoId)
      return p ? s + r2(precioDe(p, listaId) * it.cantidad) : s
    }, 0),
  )
}

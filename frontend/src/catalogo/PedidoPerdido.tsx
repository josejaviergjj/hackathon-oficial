// Pedido que el servidor ya no tiene (se reinició y lo perdió): el comprador lo reenvía en un toque.
// Lo usan el catálogo del QR y la página de la feria.

/** Lo que el comprador ya había escrito para reportar el pago: se conserva para reenviarlo. */
export interface PagoBorrador {
  metodo: string
  referencia: string
  monto: string
  banco: string
  captura: string | null
}

/** El backend responde 404 NO_ENCONTRADO cuando el pedido ya no existe. */
export const esPedidoPerdido = (e: unknown) => (e as { codigo?: string } | null)?.codigo === 'NO_ENCONTRADO'

export function PedidoPerdido({
  enviando,
  error,
  onReenviar,
  onDescartar,
}: {
  enviando: boolean
  error: string | null
  onReenviar: () => void
  onDescartar?: () => void
}) {
  return (
    <div className="pedido-perdido" role="alert">
      <strong>No encontramos tu pedido en el sistema (se reinició).</strong>
      <span>Envíalo de nuevo: no se te cobró nada.</span>
      {error && <span className="pedido-perdido__error">{error}</span>}
      <div className="pedido-perdido__acciones">
        <button type="button" className="pedido-perdido__boton" disabled={enviando} onClick={onReenviar}>
          {enviando ? 'Enviando…' : 'Enviar de nuevo'}
        </button>
        {onDescartar && (
          <button type="button" className="pedido-perdido__suave" disabled={enviando} onClick={onDescartar}>
            Ya no lo quiero
          </button>
        )}
      </div>
    </div>
  )
}

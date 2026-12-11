import { useState } from 'react'
import { bs, r2, usd } from '../formato'
import type { Config, Pago, ParteVuelto } from '../tipos'

interface Props {
  totalUsd: number
  tasa: number
  config: Config
  onConfirmar: (pagos: Pago[], vuelto: ParteVuelto[]) => Promise<void>
  onCancelar: () => void
}

/** Cobro con un solo método y monto exacto. */
export function Cobro({ totalUsd, tasa, config, onConfirmar, onCancelar }: Props) {
  const [metodoId, setMetodoId] = useState(config.metodosPago[0]?.id ?? '')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const metodo = config.metodosPago.find((m) => m.id === metodoId)
  const monto = metodo?.moneda === 'USD' ? totalUsd : r2(totalUsd * tasa)

  async function confirmar() {
    if (!metodo) return
    setEnviando(true)
    setError(null)
    try {
      await onConfirmar([{ metodo: metodo.id, moneda: metodo.moneda, monto }], [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="cobro">
      <label>
        Método de pago
        <select value={metodoId} onChange={(e) => setMetodoId(e.target.value)}>
          {config.metodosPago.map((m) => (
            <option key={m.id} value={m.id}>{m.nombre}</option>
          ))}
        </select>
      </label>
      <p>Cobrar exacto: <strong>{metodo?.moneda === 'USD' ? usd(monto) : bs(monto)}</strong></p>
      {error && <p className="error">{error}</p>}
      <div className="fila">
        <button onClick={onCancelar} disabled={enviando}>Cancelar</button>
        <button className="primario" onClick={confirmar} disabled={enviando}>
          {enviando ? 'Registrando…' : 'Confirmar venta'}
        </button>
      </div>
    </div>
  )
}

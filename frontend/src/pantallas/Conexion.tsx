import { descartarRechazadas, sincronizar, useCola } from '../cola'
import { usd } from '../formato'
import { setSimularSinInternet, useRed } from '../red'

/** En línea / Sin conexión / N ventas por subir + "Simular sin internet". */
export function IndicadorConexion() {
  const { enLinea, simulado } = useRed()
  const { cola, sincronizando, ultimoError } = useCola()

  return (
    <div className="conexion">
      <span className={`conexion__estado ${enLinea ? 'conexion--ok' : 'conexion--off'}`} role="status">
        <span className="punto" aria-hidden="true" />
        {enLinea ? 'En línea' : 'Sin conexión'}
      </span>
      {cola.length > 0 && (
        <button
          className="conexion__pendientes"
          onClick={() => sincronizar()}
          disabled={!enLinea || sincronizando}
          title={ultimoError ?? 'Subir ahora'}
        >
          {sincronizando ? 'Subiendo…' : `${cola.length} ${cola.length === 1 ? 'venta' : 'ventas'} por subir`}
        </button>
      )}
      <label className="interruptor pequeno">
        <input type="checkbox" checked={simulado} onChange={(e) => setSimularSinInternet(e.target.checked)} />
        Simular sin internet
      </label>
      {ultimoError && cola.length > 0 && (
        <span className="conexion__error" role="alert">No se pudo subir: {ultimoError}</span>
      )}
    </div>
  )
}

/** Ventas que el servidor rechazó al sincronizar: se muestran, no se pierden. */
export function AvisoRechazadas({ standId }: { standId: string }) {
  const rechazadas = useCola().rechazadas.filter((r) => r.venta.standId === standId)
  if (rechazadas.length === 0) return null
  return (
    <div className="tarjeta rechazadas" role="alert">
      <strong>
        {rechazadas.length === 1 ? 'Una venta hecha sin internet fue rechazada' : `${rechazadas.length} ventas hechas sin internet fueron rechazadas`}
      </strong>
      <ul>
        {rechazadas.map((r) => (
          <li key={r.venta.id}>
            {new Date(r.venta.hechaEn).toLocaleTimeString()} · {usd(r.totalUsd)} — {r.error}
            {r.codigo === 'SIN_STOCK' && ' (otro dispositivo vendió el último). Devuelve el dinero o cambia el producto.'}
          </li>
        ))}
      </ul>
      <button onClick={() => descartarRechazadas(standId)}>Entendido</button>
    </div>
  )
}

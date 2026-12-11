import { useState, type FormEvent } from 'react'
import { mensajeDeError, putTasa, tasaAutomatica } from '../api'
import { aNumero, bs } from '../formato'
import { useRed } from '../red'
import type { Tasa } from '../tipos'

/** Organizador: tasa del día (automática del BCV o fijada a mano). */
export function TasaVista({ tasa, onCambio }: { tasa: Tasa | null; onCambio: (t: Tasa) => void }) {
  const { enLinea } = useRed()
  const [valor, setValor] = useState('')
  const [mensaje, setMensaje] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)

  async function hacer(accion: () => Promise<Tasa>, exito: string) {
    setOcupado(true)
    setMensaje(null)
    try {
      onCambio(await accion())
      setMensaje({ tipo: 'exito', texto: exito })
      setValor('')
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) })
    } finally {
      setOcupado(false)
    }
  }

  function fijar(e: FormEvent) {
    e.preventDefault()
    const n = aNumero(valor)
    if (!(n > 0)) return setMensaje({ tipo: 'error', texto: 'Escribe una tasa mayor que 0.' })
    hacer(() => putTasa(n), 'Tasa fijada a mano.')
  }

  return (
    <div className="pantalla angosta">
      <h2>Tasa del día</h2>
      <div className="tarjeta tasa">
        <div className="tasa__valor">{tasa ? bs(tasa.bsPorUsd) : '—'}</div>
        <div className="muted">por 1 $</div>
        {tasa && (
          <p className="pequeno">
            <span className={`etiqueta ${tasa.modo === 'manual' ? 'etiqueta--aviso' : 'etiqueta--ok'}`}>
              {tasa.modo === 'manual' ? 'Manual' : 'Automática'}
            </span>{' '}
            {tasa.fuente && <>Fuente: {tasa.fuente} · </>}
            Actualizada {new Date(tasa.actualizadaEn).toLocaleString()}
          </p>
        )}
      </div>

      <form className="tarjeta fila" onSubmit={fijar}>
        <label>
          Fijar a mano (Bs por 1 $)
          <input inputMode="decimal" placeholder="Ej. 52,50" value={valor} onChange={(e) => setValor(e.target.value)} />
        </label>
        <button className="primario" disabled={!enLinea || ocupado}>Fijar tasa</button>
      </form>

      <button
        disabled={!enLinea || ocupado}
        onClick={() => hacer(tasaAutomatica, 'Tasa automática del BCV activada.')}
      >
        🔄 Volver a automática (BCV)
      </button>
      {!enLinea && <p className="aviso">Sin conexión: la caja usa la última tasa guardada.</p>}
      {mensaje && <p className={mensaje.tipo}>{mensaje.texto}</p>}
      <p className="muted pequeno">Cada venta guarda la tasa con la que se cobró: cambiarla no afecta ventas anteriores.</p>
    </div>
  )
}

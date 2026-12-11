// Panel del organizador: revisa un código de premio (de quién es, si ya se usó)
// y entrega los premios "personalizada" (p. ej. la entrada al sorteo).
// Los descuentos y productos gratis se canjean en la caja, dentro de una venta.
import { useState, type FormEvent } from 'react'
import { entregarPremio, verPremio, type PremioConDueno } from './api'

export function ValidarPremio({ alCambiar }: { alCambiar: () => void }) {
  const [codigo, setCodigo] = useState('')
  const [premio, setPremio] = useState<PremioConDueno | null>(null)
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)

  async function validar(e: FormEvent) {
    e.preventDefault()
    if (!codigo.trim()) return
    setOcupado(true)
    setMensaje(null)
    setPremio(null)
    try {
      const p = await verPremio(codigo)
      setPremio(p)
      setMensaje({ tipo: 'ok', texto: 'Premio válido y sin usar.' })
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err instanceof Error ? err.message : 'Código no válido.' })
    } finally {
      setOcupado(false)
    }
  }

  async function entregar() {
    if (!premio) return
    setOcupado(true)
    try {
      const p = await entregarPremio(premio.codigo)
      setPremio(p)
      setMensaje({ tipo: 'ok', texto: `Entregado a ${p.cliente.nombre}. El código ya no se puede volver a usar.` })
      alCambiar()
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err instanceof Error ? err.message : 'No se pudo entregar.' })
    } finally {
      setOcupado(false)
    }
  }

  return (
    <fieldset>
      <legend>Validar o entregar un premio</legend>
      <form className="mc__rejilla" onSubmit={validar}>
        <label>Código del premio
          <input value={codigo} placeholder="R7K2Q9" onChange={(e) => setCodigo(e.target.value)} />
        </label>
        <button type="submit" className="qr__boton" style={{ alignSelf: 'end' }} disabled={ocupado}>Validar</button>
      </form>
      {mensaje && <p className={mensaje.tipo === 'error' ? 'mc__error' : 'mc__ok'}>{mensaje.texto}</p>}

      {premio && (
        <div className="pp-generado">
          <div>
            <div className="pp-generado__codigo">{premio.codigo}</div>
            <strong>{premio.titulo}</strong>
            <div className="mc__ayuda">
              De {premio.cliente.nombre} ({premio.tarjetaCodigo}) · {premio.nivel}
              {premio.canjeadoEn && ` · usado el ${new Date(premio.canjeadoEn).toLocaleString('es-VE')}`}
            </div>
            {!premio.canjeadoEn && (premio.tipo === 'personalizada' ? (
              <button type="button" className="qr__boton" style={{ marginTop: '0.5rem' }} disabled={ocupado} onClick={entregar}>
                Marcar como entregado
              </button>
            ) : (
              <p className="mc__ayuda">Este premio se canjea en la caja: el cajero escribe el código al cobrar.</p>
            ))}
          </div>
        </div>
      )}
    </fieldset>
  )
}

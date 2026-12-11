// Panel del organizador: genera un pasaporte para un visitante (p. ej. si no
// puede escanear el QR de la entrada) y le muestra su código y el QR de su app.
import { useState, type FormEvent } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { unirse, urlMiPasaporte, type Pasaporte } from './api'

export function CrearPasaporte({ alCrear }: { alCrear: (p: Pasaporte) => void }) {
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [creado, setCreado] = useState<Pasaporte | null>(null)

  async function crear(e: FormEvent) {
    e.preventDefault()
    if (!nombre.trim() || !telefono.trim()) {
      setError('Escribe el nombre y el teléfono.')
      return
    }
    setEnviando(true)
    setError(null)
    try {
      const p = await unirse(nombre.trim(), telefono.trim())
      setCreado(p)
      setNombre('')
      setTelefono('')
      alCrear(p)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el pasaporte.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <fieldset>
      <legend>Generar un pasaporte</legend>
      <p className="mc__ayuda">Para un visitante que no puede escanear el QR de la entrada. Si ese teléfono ya tiene uno, sale el mismo.</p>
      <form className="mc__rejilla" onSubmit={crear}>
        <label>Nombre<input value={nombre} maxLength={60} onChange={(e) => setNombre(e.target.value)} /></label>
        <label>Teléfono<input value={telefono} maxLength={20} inputMode="tel" placeholder="04141234567"
          onChange={(e) => setTelefono(e.target.value)} /></label>
        <button type="submit" className="qr__boton" style={{ alignSelf: 'end' }} disabled={enviando}>
          {enviando ? 'Generando…' : 'Generar pasaporte'}
        </button>
      </form>
      {error && <p className="mc__error">{error}</p>}

      {creado && (
        <div className="pp-generado">
          <div className="pp-generado__qr">
            {creado.llave ? (
              <QRCodeSVG value={urlMiPasaporte(creado.llave)} size={150} marginSize={1} />
            ) : (
              <QRCodeSVG value={creado.codigo} size={150} marginSize={1} />
            )}
          </div>
          <div>
            <div className="mc__ayuda">Pasaporte de {creado.cliente.nombre}</div>
            <div className="pp-generado__codigo">{creado.codigo}</div>
            <p className="mc__ayuda">
              {creado.llave
                ? 'El visitante escanea este QR con su teléfono y le queda su pasaporte. En la caja se usa el código.'
                : 'Código para la caja.'}
            </p>
            {creado.llave && (
              <a className="qr__enlace" href={urlMiPasaporte(creado.llave)} target="_blank" rel="noreferrer">
                Abrir su pasaporte ↗
              </a>
            )}
          </div>
        </div>
      )}
    </fieldset>
  )
}

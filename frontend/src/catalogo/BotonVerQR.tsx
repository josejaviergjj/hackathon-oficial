// Botón "Ver QR" para la caja: muestra el QR que lleva al catálogo público
// del stand (https://hackathon-oficial.vercel.app/c/<standId>).
import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { urlCatalogo } from './api'
import './catalogo.css'

export default function BotonVerQR({ standId }: { standId: string }) {
  const [abierto, setAbierto] = useState(false)
  const url = urlCatalogo(standId)

  return (
    <>
      <button type="button" className="qr__boton" onClick={() => setAbierto(true)}>
        Ver QR
      </button>

      {abierto && (
        <div className="qr__fondo" role="dialog" aria-modal="true" aria-label="QR del catálogo"
          onClick={() => setAbierto(false)}>
          <div className="qr__caja" onClick={(e) => e.stopPropagation()}>
            <h2>Escanea para ver el catálogo</h2>
            <div className="qr__codigo">
              <QRCodeSVG value={url} size={240} marginSize={2} />
            </div>
            <a href={url} target="_blank" rel="noreferrer" className="qr__enlace">{url}</a>
            <button type="button" className="qr__boton" onClick={() => setAbierto(false)}>
              Cerrar
            </button>
          </div>
        </div>
      )}
    </>
  )
}

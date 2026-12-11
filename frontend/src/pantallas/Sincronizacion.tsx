import { useEffect, useState } from 'react'
import { getEstadoDispositivos, mensajeDeError } from '../api'
import { useRed } from '../red'
import type { DispositivoEstado, EstadoDispositivos, EstadoStandSync, Sincronizacion } from '../tipos'

const CADA_MS = 5000

const ESTADOS: Record<EstadoStandSync, { icono: string; texto: string }> = {
  al_dia: { icono: '🟢', texto: 'Al día' },
  subiendo: { icono: '🟡', texto: 'Subiendo ventas' },
  sin_conexion: { icono: '🔴', texto: 'Sin conexión' },
  sin_cajas: { icono: '⚪', texto: 'Sin cajas abiertas' },
}

const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' })

function hace(segundos: number) {
  if (segundos < 60) return `hace ${segundos} s`
  const min = Math.floor(segundos / 60)
  return min < 60 ? `hace ${min} min` : `hace ${Math.floor(min / 60)} h`
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

function textoCaja(d: DispositivoEstado) {
  const partes = [
    d.estado === 'en_linea'
      ? 'en línea'
      : d.simulandoSinInternet
        ? 'sin conexión (simulado)'
        : `sin conexión ${hace(d.segundosSinLatido)}`,
  ]
  if (d.pendientes > 0) partes.push(`${d.pendientes} por subir`)
  return partes.join(' · ')
}

function textoSubida(s: Sincronizacion) {
  const quien = s.dispositivo ?? s.usuario
  const [desde, hasta] = [hora(s.vendidasDesde), hora(s.vendidasHasta)]
  const rango = desde === hasta ? desde : `${desde}–${hasta}`
  const resultado = [
    s.creadas ? plural(s.creadas, 'nueva', 'nuevas') : '',
    s.yaExistian ? plural(s.yaExistian, 'ya estaba', 'ya estaban') : '',
    s.rechazadas ? plural(s.rechazadas, 'rechazada', 'rechazadas') : '',
  ].filter(Boolean)
  return `${quien} subió ${plural(s.ventas, 'venta hecha', 'ventas hechas')} sin internet (${rango}): ${resultado.join(', ')}`
}

/** Organizador: qué caja está sin internet, cuánto le falta subir y las últimas subidas. Se refresca cada 5 s. */
export function PanelSincronizacion() {
  const [datos, setDatos] = useState<EstadoDispositivos | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { enLinea } = useRed()

  useEffect(() => {
    if (!enLinea) return
    let vivo = true
    const cargar = () =>
      getEstadoDispositivos()
        .then((d) => {
          if (!vivo) return
          setDatos(d)
          setError(null)
        })
        .catch((e) => vivo && setError(mensajeDeError(e)))
    cargar()
    const t = setInterval(cargar, CADA_MS)
    return () => {
      vivo = false
      clearInterval(t)
    }
  }, [enLinea])

  return (
    <div className="sync">
      <div className="sync__cabecera">
        <h2>📡 Sincronización en vivo</h2>
        <span className="muted pequeno">
          {datos ? `Actualizado ${hora(datos.generadoEn)} · cada 5 s` : 'Cargando…'}
        </span>
      </div>
      {!enLinea && <p className="aviso">Este panel necesita internet.</p>}
      {error && <p className="error">{error}</p>}

      {datos && (
        <>
          <div className="cifras">
            <div className="cifra">
              <span className="muted">Cajas en línea</span>
              <strong className="exito">{datos.total.cajasEnLinea}</strong>
            </div>
            <div className="cifra">
              <span className="muted">Sin conexión</span>
              <strong className={datos.total.cajasSinConexion ? 'error' : ''}>{datos.total.cajasSinConexion}</strong>
            </div>
            <div className="cifra">
              <span className="muted">Ventas por subir</span>
              <strong className={datos.total.pendientes ? 'aviso' : ''}>{datos.total.pendientes}</strong>
            </div>
            <div className="cifra">
              <span className="muted">Rechazadas hoy</span>
              <strong className={datos.total.rechazadasHoy ? 'error' : ''}>{datos.total.rechazadasHoy}</strong>
            </div>
          </div>

          <div className="rejilla">
            {datos.stands.map((s) => (
              <section key={s.standId} className={`tarjeta sync-stand sync-stand--${s.estado}`}>
                <header className="sync-stand__cabecera">
                  <strong>{s.nombre}</strong>
                  <span className="sync-stand__estado">
                    {ESTADOS[s.estado].icono} {ESTADOS[s.estado].texto}
                  </span>
                </header>
                {s.dispositivos.length === 0 ? (
                  <p className="muted pequeno">Ninguna caja ha mandado señal todavía.</p>
                ) : (
                  <ul className="sync-cajas">
                    {s.dispositivos.map((d) => (
                      <li key={d.dispositivoId} className={d.estado === 'sin_conexion' ? 'error' : ''}>
                        <span>{d.estado === 'en_linea' ? '🟢' : '🔴'} {d.nombre}</span>
                        <span className="pequeno">{textoCaja(d)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="muted pequeno">
                  Hoy: {plural(s.ventasHoy, 'venta', 'ventas')}
                  {s.ventasSinConexionHoy > 0 && ` (${s.ventasSinConexionHoy} sin internet)`}
                  {s.rechazadasHoy > 0 && ` · ${plural(s.rechazadasHoy, 'rechazada', 'rechazadas')}`}
                  {s.ultimaVentaRecibida && ` · última ${hora(s.ultimaVentaRecibida)}`}
                </p>
              </section>
            ))}
          </div>

          <section className="tarjeta">
            <h3>Últimas subidas</h3>
            {datos.sincronizaciones.length === 0 ? (
              <p className="muted">Aún ninguna caja ha subido ventas hechas sin internet.</p>
            ) : (
              <ul className="sync-subidas">
                {datos.sincronizaciones.map((s, i) => (
                  <li key={s.en + i}>
                    <span className="sync-subidas__hora">{hora(s.en)}</span>
                    <span>
                      <strong>{s.stand}</strong> · {textoSubida(s)}
                      {s.rechazos.map((r) => (
                        <span key={r.id} className="error pequeno sync-subidas__rechazo">
                          ✕ {r.codigo}: {r.error}
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}

import { useState } from 'react'
import { ApiError, cargarDemo, mensajeDeError, type ResultadoDemo } from '../api'
import { usd } from '../formato'
import { refrescarRespaldo, useRespaldo, ventasDelRespaldo } from '../respaldo'

const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' })

/** Organizador: si el servidor se reinició (Render borró el disco), ofrece restaurar el respaldo. */
export function AvisoReinicio() {
  const { reinicio, restaurar, descartar, olvidar } = useRespaldo(true)
  const [estado, setEstado] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null)
  const [trabajando, setTrabajando] = useState(false)
  /** Mensaje del servidor cuando el respaldo guardado es de otros datos (p. ej. los stands viejos). */
  const [otrosDatos, setOtrosDatos] = useState<string | null>(null)

  async function hacer(f: () => Promise<string>) {
    setTrabajando(true)
    try {
      setEstado({ tipo: 'exito', texto: await f() })
    } catch (e) {
      if (e instanceof ApiError && e.codigo === 'RESPALDO_DE_OTROS_DATOS') {
        olvidar()
        setOtrosDatos(e.message)
        setEstado(null)
      } else setEstado({ tipo: 'error', texto: mensajeDeError(e) })
    } finally {
      setTrabajando(false)
    }
  }

  if (otrosDatos)
    return (
      <section className="aviso-banda aviso-banda--error" role="alert">
        <div>
          <strong>Ese respaldo es de otros datos y no se puede restaurar.</strong>
          <p>{otrosDatos} Ya lo borramos de este navegador. Si vas a presentar, carga la demo de la feria.</p>
        </div>
        <div className="aviso-banda__acciones">
          <button
            className="primario"
            disabled={trabajando}
            onClick={async () => {
              if (!confirm('Esto borra los datos de hoy y carga la mañana de feria de ejemplo. ¿Seguir?')) return
              setTrabajando(true)
              try {
                const r = await cargarDemo()
                await refrescarRespaldo().catch(() => {})
                setOtrosDatos(null)
                setEstado({ tipo: 'exito', texto: `Demo cargada: ${r.ventas} ventas y ${r.pasaportes} pasaportes.` })
              } catch (e) {
                setEstado({ tipo: 'error', texto: mensajeDeError(e) })
              } finally {
                setTrabajando(false)
              }
            }}
          >
            {trabajando ? 'Cargando…' : 'Cargar demo'}
          </button>
          <button disabled={trabajando} onClick={() => setOtrosDatos(null)}>Cerrar</button>
        </div>
        {estado?.tipo === 'error' && <p className="error">{estado.texto}</p>}
      </section>
    )

  if (!reinicio) return estado ? <p className={`aviso-banda aviso-banda--${estado.tipo}`}>{estado.texto}</p> : null

  return (
    <section className="aviso-banda aviso-banda--error" role="alert">
      <div>
        <strong>El servidor se reinició y volvió a los datos iniciales.</strong>
        <p>
          Tienes un respaldo de las {hora(reinicio.creadoEn)} con {ventasDelRespaldo(reinicio)} ventas. Restáuralo para no
          perder nada: lo que las cajas subieron mientras tanto se suma, no se pisa.
        </p>
      </div>
      <div className="aviso-banda__acciones">
        <button
          className="primario"
          disabled={trabajando}
          onClick={() =>
            hacer(async () => {
              const r = await restaurar()
              return r
                ? `Datos restaurados: ${r.ventas} ventas${r.ventasQueLlegaronDespues ? ` (${r.ventasQueLlegaronDespues} llegaron después del reinicio)` : ''}.`
                : 'Nada que restaurar.'
            })
          }
        >
          {trabajando ? 'Restaurando…' : 'Restaurar datos'}
        </button>
        <button
          disabled={trabajando}
          onClick={() =>
            confirm('¿Seguir con los datos actuales del servidor? El respaldo guardado se reemplaza.') &&
            hacer(async () => {
              await descartar()
              return 'Se siguió con los datos actuales del servidor.'
            })
          }
        >
          Seguir sin restaurar
        </button>
      </div>
    </section>
  )
}

/** Organizador: carga una mañana de feria de ejemplo para la demo. */
export function TarjetaDemo() {
  const [resultado, setResultado] = useState<ResultadoDemo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)

  async function cargar() {
    if (!confirm('Esto borra los datos de hoy y carga una mañana de feria de ejemplo (ventas, cajas, pasaportes). ¿Seguir?'))
      return
    setCargando(true)
    setError(null)
    try {
      const r = await cargarDemo()
      setResultado(r)
      await refrescarRespaldo().catch(() => {}) // que el respaldo sea el de la demo (no un "reinicio")
    } catch (e) {
      setError(mensajeDeError(e))
    } finally {
      setCargando(false)
    }
  }

  return (
    <section className="tarjeta demo">
      <div>
        <h3>Datos de demo</h3>
        <p className="muted pequeno">
          Una mañana de feria lista para presentar: ventas con todos los métodos y vuelto mixto, una anulada, cajas
          abiertas, pasaportes y una tablet que vendió sin internet. La última torta queda en 1 para la prueba en vivo.
        </p>
      </div>
      <button className="primario" onClick={cargar} disabled={cargando}>
        {cargando ? 'Cargando…' : 'Cargar datos de demo'}
      </button>
      {error && <p className="error">{error}</p>}
      {resultado && (
        <div className="demo__resultado">
          <p className="exito">
            Listo: {resultado.ventas} ventas ({resultado.anuladas} anulada{resultado.anuladas === 1 ? '' : 's'}) por{' '}
            {usd(resultado.totalUsd)}, {resultado.pasaportes} pasaportes y {resultado.premios} premios.
          </p>
          {resultado.pasaporteDemo && (
            <p className="pequeno">
              Pasaporte para probar en la caja: <strong className="codigo">{resultado.pasaporteDemo.codigo}</strong> (
              {resultado.pasaporteDemo.nombre})
            </p>
          )}
        </div>
      )}
    </section>
  )
}

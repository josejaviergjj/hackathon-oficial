import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  anularMovimiento,
  crearCuenta,
  editarCuenta,
  getCuentas,
  getLibro,
  getResumenCuentas,
  mensajeDeError,
  moverCuenta,
  transferir,
} from '../api'
import { aNumero, usd } from '../formato'
import { Icono } from '../iconos'
import { enMoneda } from '../monedas'
import { useRed } from '../red'
import type { Config, Cuenta, CuentaNueva, CuentasStand, DatosCobro, LibroCuenta, ResumenCuentas } from '../tipos'
import { useCadaRato } from '../vivo'

type Accion =
  | { tipo: 'ingreso' | 'retiro' | 'transferir'; cuenta: Cuenta }
  | { tipo: 'editar'; cuenta: Cuenta | null }

const fecha = (iso: string) =>
  new Date(iso).toLocaleString('es-VE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

const DATOS_VACIOS: DatosCobro = { banco: null, telefono: null, documento: null, titular: null, correo: null, numeroCuenta: null }
const CAMPOS_COBRO: [keyof DatosCobro, string][] = [
  ['banco', 'Banco'],
  ['telefono', 'Teléfono'],
  ['documento', 'Cédula o RIF'],
  ['titular', 'Titular'],
  ['correo', 'Correo'],
  ['numeroCuenta', 'N.º de cuenta'],
]

function Copiar({ texto }: { texto: string }) {
  const [hecho, setHecho] = useState(false)
  return (
    <button
      type="button"
      className="copiar"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto)
        } catch {
          // sin permiso: el texto está a la vista
        }
        setHecho(true)
        setTimeout(() => setHecho(false), 1400)
      }}
    >
      {hecho ? 'Copiado' : 'Copiar'}
    </button>
  )
}

/** Datos de cobro de una cuenta (banco, teléfono, cédula…), cada uno con Copiar. */
export function DatosCobroVista({ datos }: { datos: DatosCobro | null | undefined }) {
  const filas = CAMPOS_COBRO.filter(([k]) => datos?.[k])
  if (!datos || !filas.length) return null
  return (
    <dl className="datos-cobro">
      {filas.map(([k, etiqueta]) => (
        <div key={k}>
          <dt>{etiqueta}</dt>
          <dd>
            <span>{datos[k]}</span>
            <Copiar texto={String(datos[k])} />
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Organizador: total de cada stand; al tocar uno se ven sus cuentas. */
export function CuentasFeria({ config }: { config: Config | null }) {
  const [resumen, setResumen] = useState<ResumenCuentas | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [standId, setStandId] = useState<string | null>(null)

  const cargarResumen = () =>
    getResumenCuentas()
      .then(setResumen)
      .catch((e) => setError(mensajeDeError(e)))
  useEffect(() => {
    cargarResumen()
  }, [standId])
  useCadaRato(cargarResumen, 15_000, !standId)

  if (standId)
    return (
      <div className="pantalla">
        <button className="volver" onClick={() => setStandId(null)}>← Todos los stands</button>
        <h2>{resumen?.stands.find((s) => s.standId === standId)?.nombre}</h2>
        <Cuentas standId={standId} config={config} />
      </div>
    )

  return (
    <div className="pantalla">
      {error && <p className="error">{error}</p>}
      {!resumen && !error && <p className="muted">Cargando…</p>}
      {resumen && (
        <>
          <div className="cifras">
            <div className="cifra">
              <span className="muted pequeno">Dinero de toda la feria</span>
              <strong>{usd(resumen.totalUsd)}</strong>
              <span className="muted pequeno">sumando todas las cuentas en $</span>
            </div>
          </div>
          <section className="tarjeta">
            <h3>Por stand</h3>
            <table className="tabla">
              <thead>
                <tr><th>Stand</th><th>Cuentas</th><th className="num">Total en $</th><th /></tr>
              </thead>
              <tbody>
                {resumen.stands.map((s) => (
                  <tr key={s.standId}>
                    <td><strong>{s.nombre}</strong></td>
                    <td className="muted pequeno">
                      {s.cuentas.map((c) => `${c.nombre}: ${enMoneda(c.saldo, c.moneda)}`).join(' · ')}
                    </td>
                    <td className="num"><strong>{usd(s.totalUsd)}</strong></td>
                    <td className="num"><button onClick={() => setStandId(s.standId)}>Ver cuentas</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  )
}

/** Cuentas de un stand: saldo de cada una, sus movimientos, ingresos, retiros y transferencias. */
export function Cuentas({ standId, config }: { standId: string; config: Config | null }) {
  const { enLinea } = useRed()
  const [datos, setDatos] = useState<CuentasStand | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [accion, setAccion] = useState<Accion | null>(null)
  const [abierta, setAbierta] = useState<string | null>(null)

  const cargar = useCallback(() => {
    getCuentas(standId)
      .then((d) => {
        setDatos(d)
        setError(null)
      })
      .catch((e) => setError(mensajeDeError(e)))
  }, [standId])

  useEffect(() => {
    cargar()
  }, [cargar])
  useCadaRato(cargar, 15_000)

  if (!enLinea && !datos) return <p className="aviso">Las cuentas necesitan internet.</p>
  if (error && !datos) return <p className="error">{error}</p>
  if (!datos) return <p className="muted">Cargando cuentas…</p>

  const activas = datos.cuentas.filter((c) => c.activa)
  const efectivoUsd = activas.filter((c) => c.esEfectivo).reduce((s, c) => s + c.saldoUsd, 0)
  const bancosUsd = activas.filter((c) => !c.esEfectivo).reduce((s, c) => s + c.saldoUsd, 0)
  // /config solo trae los métodos activos: los demás de la cuenta van atenuados.
  const metodoActivo = (id: string) => config?.metodosPago.find((m) => m.id === id)
  const libroDe = datos.cuentas.find((c) => c.id === abierta) ?? null

  return (
    <div className="pantalla cuentas">
      <div className="cuentas__arriba">
        <div className="cifra cuentas__total">
          <span className="muted pequeno">Total general</span>
          <strong>{usd(datos.totalUsd)}</strong>
          <span className="muted pequeno">
            Efectivo en caja <b>{usd(efectivoUsd)}</b> · En bancos <b>{usd(bancosUsd)}</b>
          </span>
          <span className="muted pequeno">todas las cuentas pasadas a $ con la tasa del día</span>
        </div>
        <button className="primario" onClick={() => setAccion({ tipo: 'editar', cuenta: null })}>Nueva cuenta</button>
      </div>

      {datos.sinCuenta.map((s) => (
        <p key={s.metodo} className="aviso cuentas__sin">
          <span>
            <strong>{s.nombre}</strong> no está en ninguna cuenta: hay {enMoneda(s.monto, s.moneda)} cobrados que no
            se ven en el total. Asígnalo a una cuenta en {s.moneda}.
          </span>
          {datos.cuentas.some((c) => c.moneda === s.moneda) && (
            <button onClick={() => setAccion({ tipo: 'editar', cuenta: datos.cuentas.find((c) => c.moneda === s.moneda)! })}>
              Asignar
            </button>
          )}
        </p>
      ))}
      {error && <p className="error">{error}</p>}

      <div className={`cuentas__cuerpo ${libroDe ? 'cuentas__cuerpo--libro' : ''}`}>
      <div className="cuentas__grilla">
        {datos.cuentas.map((c) => (
          <article key={c.id} className={`tarjeta cuenta ${c.activa ? '' : 'cuenta--inactiva'} ${abierta === c.id ? 'cuenta--abierta' : ''}`}>
            <header className="cuenta__cabeza">
              <span className="cuenta__moneda">{c.moneda}</span>
              <div>
                <strong>{c.nombre}</strong>
                <span className="muted pequeno">{c.esEfectivo ? 'Efectivo' : 'Banco o digital'}{!c.activa && ' · desactivada'}</span>
              </div>
              <button className="cuenta__editar" aria-label={`Editar ${c.nombre}`} onClick={() => setAccion({ tipo: 'editar', cuenta: c })}>
                Editar
              </button>
            </header>
            <div className="cuenta__saldo">
              <strong>{enMoneda(c.saldo, c.moneda)}</strong>
              {c.moneda !== 'USD' && <span className="muted">≈ {usd(c.saldoUsd)}</span>}
            </div>
            <div className="cuenta__flujo pequeno">
              <span className="cuenta__entra">Entró {enMoneda(c.entradas, c.moneda)}</span>
              <span className="cuenta__sale">Salió {enMoneda(c.salidas, c.moneda)}</span>
            </div>
            <div className="cuenta__metodos">
              {c.metodos.length ? (
                c.metodos.map((id, i) => {
                  const m = metodoActivo(id)
                  const nombre = m?.nombre ?? c.nombresMetodos[i] ?? id
                  return config && !m ? (
                    <span key={id} className="etiqueta etiqueta--apagada" title="Método apagado">{nombre}</span>
                  ) : (
                    <span key={id} className="etiqueta">{nombre}</span>
                  )
                })
              ) : (
                <span className="muted pequeno">Ningún método cae aquí</span>
              )}
            </div>
            <DatosCobroVista datos={c.datosCobro} />
            <div className="cuenta__acciones">
              <button onClick={() => setAccion({ tipo: 'ingreso', cuenta: c })}>Ingreso</button>
              <button onClick={() => setAccion({ tipo: 'retiro', cuenta: c })}>Retiro</button>
              <button onClick={() => setAccion({ tipo: 'transferir', cuenta: c })} disabled={datos.cuentas.length < 2}>
                Transferir
              </button>
              <button className="cuenta__libro-boton" onClick={() => setAbierta(abierta === c.id ? null : c.id)}>
                {abierta === c.id ? 'Ocultar movimientos' : 'Movimientos'}
              </button>
            </div>
          </article>
        ))}
      </div>
      {libroDe && (
        <aside className="tarjeta cuentas__libro">
          <header className="cuentas__libro-cabeza">
            <div>
              <span className="muted pequeno">Movimientos</span>
              <h3>{libroDe.nombre}</h3>
            </div>
            <button aria-label="Cerrar movimientos" onClick={() => setAbierta(null)}>
              <Icono nombre="cerrar" tam={16} />
            </button>
          </header>
          <Libro key={libroDe.id} cuentaId={libroDe.id} moneda={libroDe.moneda} onCambio={cargar} />
        </aside>
      )}
      </div>

      {accion && (
        <Ventana
          titulo={
            accion.tipo === 'editar'
              ? accion.cuenta ? `Editar ${accion.cuenta.nombre}` : 'Nueva cuenta'
              : accion.tipo === 'transferir' ? `Transferir desde ${accion.cuenta.nombre}` : `${accion.tipo === 'ingreso' ? 'Ingreso a' : 'Retiro de'} ${accion.cuenta.nombre}`
          }
          onCerrar={() => setAccion(null)}
        >
          {accion.tipo === 'editar' ? (
            <FormCuenta
              standId={standId}
              cuenta={accion.cuenta}
              config={config}
              onListo={() => {
                setAccion(null)
                cargar()
              }}
            />
          ) : accion.tipo === 'transferir' ? (
            <FormTransferencia
              desde={accion.cuenta}
              cuentas={datos.cuentas.filter((c) => c.id !== accion.cuenta.id && c.activa)}
              tasas={datos.tasas}
              onListo={() => {
                setAccion(null)
                cargar()
              }}
            />
          ) : (
            <FormMovimiento
              tipo={accion.tipo}
              cuenta={accion.cuenta}
              onListo={() => {
                setAccion(null)
                cargar()
              }}
            />
          )}
        </Ventana>
      )}
    </div>
  )
}

function Ventana({ titulo, onCerrar, children }: { titulo: string; onCerrar: () => void; children: React.ReactNode }) {
  return (
    <div className="ventana-fondo" onClick={onCerrar}>
      <div className="ventana tarjeta" role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
        <header className="ventana__cabeza">
          <h3>{titulo}</h3>
          <button aria-label="Cerrar" onClick={onCerrar}><Icono nombre="cerrar" tam={16} /></button>
        </header>
        {children}
      </div>
    </div>
  )
}

function useEnvio(onListo: () => void) {
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  async function enviar(f: () => Promise<unknown>) {
    setEnviando(true)
    setError(null)
    try {
      await f()
      onListo()
    } catch (e) {
      setError(mensajeDeError(e))
    } finally {
      setEnviando(false)
    }
  }
  return { error, enviando, enviar }
}

function FormMovimiento({ tipo, cuenta, onListo }: { tipo: 'ingreso' | 'retiro'; cuenta: Cuenta; onListo: () => void }) {
  const [monto, setMonto] = useState('')
  const [concepto, setConcepto] = useState('')
  const { error, enviando, enviar } = useEnvio(onListo)
  const n = aNumero(monto)

  return (
    <form
      className="formulario"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        enviar(() => moverCuenta(cuenta.id, { tipo, monto: n, concepto: concepto.trim() || (tipo === 'ingreso' ? 'Ingreso' : 'Retiro') }))
      }}
    >
      <p className="muted pequeno">Saldo actual: {enMoneda(cuenta.saldo, cuenta.moneda)}</p>
      <label>Monto en {cuenta.moneda}<input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} autoFocus required /></label>
      <label>Concepto<input value={concepto} onChange={(e) => setConcepto(e.target.value)} placeholder={tipo === 'ingreso' ? 'Fondo para vuelto' : 'Compra de insumos'} maxLength={80} /></label>
      {error && <p className="error">{error}</p>}
      <button className="primario" disabled={enviando || !(n > 0)}>
        {enviando ? 'Guardando…' : `${tipo === 'ingreso' ? 'Registrar ingreso' : 'Registrar retiro'} de ${n > 0 ? enMoneda(n, cuenta.moneda) : '…'}`}
      </button>
    </form>
  )
}

function FormTransferencia({
  desde,
  cuentas,
  tasas,
  onListo,
}: {
  desde: Cuenta
  cuentas: Cuenta[]
  tasas: Record<string, number>
  onListo: () => void
}) {
  const [hacia, setHacia] = useState(cuentas[0]?.id ?? '')
  const [monto, setMonto] = useState('')
  const [destino, setDestino] = useState('')
  const [concepto, setConcepto] = useState('')
  const { error, enviando, enviar } = useEnvio(onListo)
  const otra = cuentas.find((c) => c.id === hacia)
  const n = aNumero(monto)
  const cambia = otra && otra.moneda !== desde.moneda
  const estimado = cambia && tasas[desde.moneda] && tasas[otra.moneda] ? (n / tasas[desde.moneda]) * tasas[otra.moneda] : n

  if (!cuentas.length) return <p className="muted">No hay otra cuenta activa a la cual transferir.</p>
  return (
    <form
      className="formulario"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        enviar(() =>
          transferir({
            desde: desde.id,
            hacia,
            monto: n,
            ...(cambia && destino ? { montoDestino: aNumero(destino) } : {}),
            ...(concepto.trim() ? { concepto: concepto.trim() } : {}),
          }),
        )
      }}
    >
      <p className="muted pequeno">Disponible: {enMoneda(desde.saldo, desde.moneda)}</p>
      <label>
        Hacia
        <select value={hacia} onChange={(e) => setHacia(e.target.value)}>
          {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre} ({c.moneda})</option>)}
        </select>
      </label>
      <label>Sale de {desde.nombre} ({desde.moneda})<input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} autoFocus required /></label>
      {cambia && (
        <label>
          Llegan a {otra.nombre} ({otra.moneda})
          <input inputMode="decimal" value={destino} onChange={(e) => setDestino(e.target.value)} placeholder={n > 0 ? `≈ ${estimado.toFixed(2)} con la tasa del día` : ''} />
          <span className="muted pequeno">Déjalo vacío para usar la tasa del día, o escribe lo que de verdad llegó.</span>
        </label>
      )}
      <label>Concepto<input value={concepto} onChange={(e) => setConcepto(e.target.value)} placeholder="Depósito al banco" maxLength={80} /></label>
      {error && <p className="error">{error}</p>}
      <button className="primario" disabled={enviando || !(n > 0) || !hacia}>
        {enviando ? 'Transfiriendo…' : `Transferir${n > 0 ? ` ${enMoneda(n, desde.moneda)}` : ''}${cambia && n > 0 ? ` → llegan ≈ ${enMoneda(destino ? aNumero(destino) : estimado, otra.moneda)}` : ''}`}
      </button>
    </form>
  )
}

function FormCuenta({ standId, cuenta, config, onListo }: { standId: string; cuenta: Cuenta | null; config: Config | null; onListo: () => void }) {
  const [nombre, setNombre] = useState(cuenta?.nombre ?? '')
  const [moneda, setMoneda] = useState(cuenta?.moneda ?? 'BS')
  const [saldoInicial, setSaldoInicial] = useState(String(cuenta?.saldoInicial ?? 0))
  const [esEfectivo, setEsEfectivo] = useState(cuenta?.esEfectivo ?? false)
  const [activa, setActiva] = useState(cuenta?.activa ?? true)
  const [metodos, setMetodos] = useState<string[]>(cuenta?.metodos ?? [])
  const [cobro, setCobro] = useState<DatosCobro>({ ...DATOS_VACIOS, ...(cuenta?.datosCobro ?? {}) })
  const { error, enviando, enviar } = useEnvio(onListo)
  const metodosMoneda = (config?.metodosPago ?? []).filter((m) => m.moneda === moneda)

  return (
    <form
      className="formulario"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        const datos: CuentaNueva = { nombre: nombre.trim(), moneda, saldoInicial: aNumero(saldoInicial) || 0, esEfectivo, metodos, datosCobro: cobro }
        enviar(() => (cuenta ? editarCuenta(cuenta.id, { ...datos, activa }) : crearCuenta(standId, datos)))
      }}
    >
      <div className="formulario__fila">
        <label>Nombre<input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Banesco, Caja $…" required maxLength={40} autoFocus /></label>
        <label>
          Moneda
          <select value={moneda} disabled={!!cuenta} onChange={(e) => { setMoneda(e.target.value); setMetodos([]) }}>
            {(config?.monedas ?? ['USD', 'BS']).map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <label>Saldo inicial<input inputMode="decimal" value={saldoInicial} onChange={(e) => setSaldoInicial(e.target.value)} /></label>
      </div>
      <label className="casilla"><input type="checkbox" checked={esEfectivo} onChange={(e) => setEsEfectivo(e.target.checked)} /> Es efectivo (de aquí sale el vuelto)</label>
      {cuenta && <label className="casilla"><input type="checkbox" checked={activa} onChange={(e) => setActiva(e.target.checked)} /> Activa</label>}
      <fieldset className="formulario__grupo">
        <legend>Qué métodos de pago caen aquí</legend>
        {metodosMoneda.length === 0 && <span className="muted pequeno">No hay métodos en {moneda}.</span>}
        {metodosMoneda.map((m) => (
          <label key={m.id} className="casilla">
            <input
              type="checkbox"
              checked={metodos.includes(m.id)}
              onChange={(e) => setMetodos((xs) => (e.target.checked ? [...xs, m.id] : xs.filter((x) => x !== m.id)))}
            />
            {m.nombre}
          </label>
        ))}
        <span className="muted pequeno">Un método cae en una sola cuenta: si ya estaba en otra, se mueve a esta.</span>
      </fieldset>
      <fieldset className="formulario__grupo">
        <legend>Datos para cobrar (salen en el QR para el pago móvil)</legend>
        <div className="formulario__fila">
          {CAMPOS_COBRO.map(([k, t]) => (
            <label key={k}>
              {t}
              <input value={cobro[k] ?? ''} onChange={(e) => setCobro((c) => ({ ...c, [k]: e.target.value || null }))} maxLength={60} />
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p className="error">{error}</p>}
      <button className="primario" disabled={enviando || !nombre.trim()}>{enviando ? 'Guardando…' : cuenta ? 'Guardar cambios' : 'Crear cuenta'}</button>
    </form>
  )
}

function Libro({ cuentaId, moneda, onCambio }: { cuentaId: string; moneda: string; onCambio: () => void }) {
  const [libro, setLibro] = useState<LibroCuenta | null>(null)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(() => {
    getLibro(cuentaId)
      .then(setLibro)
      .catch((e) => setError(mensajeDeError(e)))
  }, [cuentaId])
  useEffect(() => {
    cargar()
  }, [cargar])
  useCadaRato(cargar, 15_000)

  async function anular(id: string) {
    const motivo = prompt('¿Por qué anulas este movimiento?')
    if (!motivo?.trim()) return
    try {
      await anularMovimiento(id, motivo.trim())
      cargar()
      onCambio()
    } catch (e) {
      setError(mensajeDeError(e))
    }
  }

  if (error) return <p className="error">{error}</p>
  if (!libro) return <p className="muted pequeno">Cargando movimientos…</p>
  return (
    <div className="libro">
      <table className="tabla">
        <thead>
          <tr><th>Fecha</th><th>Concepto</th><th className="num">Monto</th><th className="num">Saldo</th><th /></tr>
        </thead>
        <tbody>
          {libro.lineas.map((l, i) => (
            <tr key={i} className={l.anulado ? 'libro__anulado' : ''}>
              <td className="pequeno">{fecha(l.fecha)}</td>
              <td>
                {l.concepto}
                {l.anulado && <div className="pequeno">Anulado: {l.anulado.motivo}</div>}
              </td>
              <td className={`num ${l.monto >= 0 ? 'libro__entra' : 'libro__sale'}`}>{l.monto >= 0 ? '+' : '−'}{enMoneda(Math.abs(l.monto), moneda)}</td>
              <td className="num">{enMoneda(l.saldo, moneda)}</td>
              <td className="num">
                {l.movimientoId && !l.anulado && <button className="enlace" onClick={() => anular(l.movimientoId!)}>Anular</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

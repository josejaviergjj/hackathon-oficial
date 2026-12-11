import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  crearMetodoPago,
  crearMoneda,
  editarCuenta,
  editarMetodoPago,
  editarMoneda,
  getCuentas,
  getMetodosPago,
  getMonedas,
  getTasa,
  mensajeDeError,
} from '../api'
import { aNumero, bs } from '../formato'
import type { Cuenta, DatosCobro, MetodoPago, MonedaConfig, Tasa } from '../tipos'
import { DatosCobroVista } from './Cuentas'

const fechaTasa = (iso: string) =>
  new Date(iso).toLocaleString('es-VE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

/**
 * Organizador (sin standId): monedas de la feria y métodos de pago generales.
 * Emprendedor (con standId): solo los métodos propios de su stand.
 */
export function Monedas({ standId, onCambio }: { standId?: string | null; onCambio: () => void }) {
  const [monedas, setMonedas] = useState<MonedaConfig[]>([])
  const [metodos, setMetodos] = useState<MetodoPago[]>([])
  const [cuentas, setCuentas] = useState<Cuenta[]>([])
  const [tasa, setTasa] = useState<Tasa | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const esOrganizador = !standId

  const cargar = useCallback(async () => {
    try {
      const [ms, mps, cs, ts] = await Promise.all([
        getMonedas(),
        getMetodosPago(standId),
        standId ? getCuentas(standId).then((d) => d.cuentas) : Promise.resolve([] as Cuenta[]),
        getTasa().catch(() => null),
      ])
      setMonedas(ms)
      setMetodos(mps)
      setCuentas(cs)
      setTasa(ts)
      setError(null)
    } catch (e) {
      setError(mensajeDeError(e))
    }
  }, [standId])
  useEffect(() => {
    cargar()
  }, [cargar])

  async function hacer(f: () => Promise<unknown>, texto: string) {
    setError(null)
    try {
      await f()
      setAviso(texto)
      await cargar()
      onCambio()
    } catch (e) {
      setError(mensajeDeError(e))
    }
  }

  const activas = monedas.filter((m) => m.activa)

  return (
    <div className="pantalla">
      {error && <p className="error">{error}</p>}
      {aviso && <p className="exito">{aviso}</p>}

      {esOrganizador && (
        <section className="tarjeta">
          <h3>Monedas</h3>
          <p className="muted pequeno">Todo se lleva en $. Cada moneda dice cuántas unidades vale 1 $. El bolívar usa la tasa del día.</p>
          <div className="monedas-grilla">
            {monedas.map((m) => (
              <article key={m.codigo} className={`moneda-tarjeta ${m.activa ? '' : 'moneda-tarjeta--apagada'}`}>
                <header>
                  <span className="moneda-tarjeta__codigo">{m.simbolo}</span>
                  <div>
                    <strong>{m.nombre}</strong>
                    <span className="muted pequeno">{m.codigo}{m.base && ' · base'}</span>
                  </div>
                  <label className="interruptor-mini">
                    <input
                      type="checkbox"
                      checked={m.activa}
                      disabled={m.base}
                      onChange={(e) => hacer(() => editarMoneda(m.codigo, { activa: e.target.checked }), `${m.codigo} ${e.target.checked ? 'activada' : 'desactivada'}.`)}
                    />
                    Activa
                  </label>
                </header>
                <div className="moneda-tarjeta__tasa">
                  <span>1 $ =</span>
                  {m.base || m.codigo === 'BS' ? (
                    <strong>{(m.codigo === 'BS' && tasa ? tasa.bsPorUsd : m.porUsd).toLocaleString('es-VE', { maximumFractionDigits: 4 })}</strong>
                  ) : (
                    <input
                      inputMode="decimal"
                      defaultValue={String(m.porUsd).replace('.', ',')}
                      aria-label={`Unidades de ${m.codigo} por 1 $`}
                      onBlur={(e) => {
                        const n = aNumero(e.target.value)
                        if (n > 0 && n !== m.porUsd) hacer(() => editarMoneda(m.codigo, { porUsd: n }), `Tasa de ${m.codigo} guardada.`)
                      }}
                    />
                  )}
                  <span>{m.codigo}</span>
                </div>
                <span className="muted pequeno">
                  {m.codigo === 'BS'
                    ? tasa
                      ? `Tasa ${tasa.fuente} del ${fechaTasa(tasa.actualizadaEn)} (${tasa.modo === 'automatica' ? 'automática' : 'manual'}). Se cambia en Tasa del día.`
                      : 'Se cambia en Tasa del día.'
                    : m.base
                      ? 'Todo se lleva en esta moneda.'
                      : `1 ${m.codigo} ≈ ${bs(m.enBs)}`}
                </span>
              </article>
            ))}
          </div>
          <NuevaMoneda onCrear={(m) => hacer(() => crearMoneda(m), `Moneda ${m.codigo} creada.`)} />
        </section>
      )}

      <section className="tarjeta">
        <h3>{esOrganizador ? 'Métodos de pago' : 'Métodos de pago de mi stand'}</h3>
        <p className="muted pequeno">
          Cómo paga el cliente. Los "efectivo" dan vuelto; los que piden referencia avisan si se repite.
          {!esOrganizador && ' Los generales los define el organizador; aquí puedes crear los tuyos (p. ej. Zelle).'}
        </p>
        <div className="metodos-grilla">
          {metodos.filter((m) => m.activo !== false).map((m) => (
            <TarjetaMetodo
              key={m.id}
              metodo={m}
              mio={esOrganizador || m.standId === standId}
              standId={standId ?? null}
              cuentas={cuentas}
              hacer={hacer}
            />
          ))}
        </div>
        {metodos.some((m) => m.activo === false) && (
          <details className="metodos-apagados">
            <summary>Otros métodos (apagados): {metodos.filter((m) => m.activo === false).length}</summary>
            <ul>
              {metodos.filter((m) => m.activo === false).map((m) => (
                <li key={m.id}>
                  <span>
                    <strong>{m.nombre}</strong> <span className="muted pequeno">{m.moneda}{m.ayuda && ` · ${m.ayuda}`}</span>
                  </span>
                  {(esOrganizador || m.standId === standId) ? (
                    <button onClick={() => hacer(() => editarMetodoPago(m.id, { activo: true }), `${m.nombre} activado.`)}>Activar</button>
                  ) : (
                    <span className="muted pequeno">Lo activa el organizador</span>
                  )}
                </li>
              ))}
            </ul>
          </details>
        )}
        <NuevoMetodo
          monedas={(activas.length ? activas.map((m) => m.codigo) : ['USD', 'BS'])}
          onCrear={(m) =>
            hacer(
              () => crearMetodoPago({ ...m, standId: standId ?? null }),
              m.datosCobro ? `Método ${m.nombre} creado con su cuenta: ya sale en el QR.` : `Método ${m.nombre} creado.`,
            )
          }
        />
      </section>
    </div>
  )
}

function NuevaMoneda({ onCrear }: { onCrear: (m: { codigo: string; nombre: string; simbolo: string; porUsd: number }) => void }) {
  const [codigo, setCodigo] = useState('')
  const [nombre, setNombre] = useState('')
  const [simbolo, setSimbolo] = useState('')
  const [porUsd, setPorUsd] = useState('')
  return (
    <form
      className="formulario__fila formulario__nueva"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        onCrear({ codigo: codigo.trim().toUpperCase(), nombre: nombre.trim(), simbolo: simbolo.trim() || codigo.trim().toUpperCase(), porUsd: aNumero(porUsd) })
        setCodigo('')
        setNombre('')
        setSimbolo('')
        setPorUsd('')
      }}
    >
      <label>Código<input value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="EUR" maxLength={6} required /></label>
      <label>Nombre<input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Euro" maxLength={30} required /></label>
      <label>Símbolo<input value={simbolo} onChange={(e) => setSimbolo(e.target.value)} placeholder="€" maxLength={5} /></label>
      <label>1 $ =<input inputMode="decimal" value={porUsd} onChange={(e) => setPorUsd(e.target.value)} placeholder="0,92" required /></label>
      <button className="primario" disabled={!codigo.trim() || !(aNumero(porUsd) > 0)}>Agregar moneda</button>
    </form>
  )
}

const CAMPOS_COBRO: [keyof DatosCobro, string, string][] = [
  ['banco', 'Banco', 'Banesco (0134)'],
  ['telefono', 'Teléfono', '0414…'],
  ['documento', 'Cédula o RIF', 'V-…'],
  ['titular', 'Titular', ''],
  ['correo', 'Correo', 'para Zelle o PayPal'],
  ['numeroCuenta', 'N.º de cuenta', ''],
]
const COBRO_VACIO: DatosCobro = { banco: null, telefono: null, documento: null, titular: null, correo: null, numeroCuenta: null }

function NuevoMetodo({
  monedas,
  onCrear,
}: {
  monedas: string[]
  onCrear: (m: {
    nombre: string
    moneda: string
    daVuelto: boolean
    pideReferencia: boolean
    aDistancia: boolean
    ayuda: string | null
    datosCobro?: DatosCobro
  }) => void
}) {
  const [nombre, setNombre] = useState('')
  const [moneda, setMoneda] = useState(monedas[0] ?? 'USD')
  const [daVuelto, setDaVuelto] = useState(false)
  const [pideReferencia, setPideReferencia] = useState(true)
  const [aDistancia, setADistancia] = useState(true)
  const [ayuda, setAyuda] = useState('')
  const [conDatos, setConDatos] = useState(false)
  const [cobro, setCobro] = useState<DatosCobro>(COBRO_VACIO)
  return (
    <form
      className="formulario formulario__nueva"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        const hayDatos = conDatos && Object.values(cobro).some((v) => v)
        onCrear({
          nombre: nombre.trim(),
          moneda,
          daVuelto,
          pideReferencia,
          aDistancia,
          ayuda: ayuda.trim() || null,
          ...(hayDatos ? { datosCobro: cobro } : {}),
        })
        setNombre('')
        setAyuda('')
        setCobro(COBRO_VACIO)
        setConDatos(false)
      }}
    >
      <strong>Nuevo método</strong>
      <div className="formulario__fila">
        <label>Nombre<input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Zelle, Mercantil, Binance…" maxLength={30} required /></label>
        <label>
          Moneda
          <select value={moneda} onChange={(e) => setMoneda(e.target.value)}>
            {monedas.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
      </div>
      <label>Cómo se paga (lo lee el comprador)<input value={ayuda} onChange={(e) => setAyuda(e.target.value)} placeholder="Correo y titular de la cuenta Zelle. Referencia: el código de confirmación." maxLength={140} /></label>
      <div className="formulario__casillas">
        <label className="casilla"><input type="checkbox" checked={daVuelto} onChange={(e) => setDaVuelto(e.target.checked)} /> Es efectivo (da vuelto)</label>
        <label className="casilla"><input type="checkbox" checked={pideReferencia} onChange={(e) => setPideReferencia(e.target.checked)} /> Pide referencia</label>
        <label className="casilla"><input type="checkbox" checked={aDistancia} onChange={(e) => setADistancia(e.target.checked)} /> Se paga desde el teléfono (sale en el QR)</label>
        <label className="casilla"><input type="checkbox" checked={conDatos} onChange={(e) => setConDatos(e.target.checked)} /> Agregar los datos de cobro ahora</label>
      </div>
      {conDatos && (
        <fieldset className="formulario__grupo">
          <legend>Datos de cobro: se crea su cuenta y sale en el QR</legend>
          <div className="formulario__fila">
            {CAMPOS_COBRO.map(([k, texto, ejemplo]) => (
              <label key={k}>
                {texto}
                <input value={cobro[k] ?? ''} placeholder={ejemplo} maxLength={60} onChange={(e) => setCobro((c) => ({ ...c, [k]: e.target.value || null }))} />
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <button className="primario" disabled={!nombre.trim()}>Agregar método</button>
    </form>
  )
}

/** Un método de pago: dónde cae el dinero y cómo lo ve el comprador en el QR. */
function TarjetaMetodo({
  metodo: m,
  mio,
  standId,
  cuentas,
  hacer,
}: {
  metodo: MetodoPago
  mio: boolean
  standId: string | null
  cuentas: Cuenta[]
  hacer: (f: () => Promise<unknown>, texto: string) => Promise<void>
}) {
  const cuenta = cuentas.find((c) => c.metodos.includes(m.id)) ?? null
  const opciones = cuentas.filter((c) => c.activa && (c.moneda === m.moneda || c.id === cuenta?.id))
  const conDatos = !!cuenta && Object.values(cuenta.datosCobro ?? {}).some(Boolean)

  /** Mueve el método de una cuenta a otra (PATCH de las dos cuentas). */
  function caeEn(destinoId: string) {
    const destino = cuentas.find((c) => c.id === destinoId) ?? null
    hacer(async () => {
      if (cuenta) await editarCuenta(cuenta.id, { metodos: cuenta.metodos.filter((x) => x !== m.id) })
      if (destino) await editarCuenta(destino.id, { metodos: [...destino.metodos, m.id] })
    }, destino ? `${m.nombre} ahora cae en «${destino.nombre}».` : `${m.nombre} ya no cae en ninguna cuenta.`)
  }

  const casilla = (campo: 'aDistancia' | 'daVuelto' | 'pideReferencia', texto: string, valor: boolean) => (
    <label className={`interruptor-mini ${mio ? '' : 'interruptor-mini--fijo'}`}>
      <input
        type="checkbox"
        checked={valor}
        disabled={!mio}
        onChange={(e) => hacer(() => editarMetodoPago(m.id, { [campo]: e.target.checked }), 'Método guardado.')}
      />
      {texto}
    </label>
  )

  return (
    <article className="metodo-tarjeta">
      <header>
        <div>
          <strong>{m.nombre}</strong>
          <span className="muted pequeno">
            {m.moneda} · {m.standId ? (m.standId === standId ? 'Mi stand' : 'Un stand') : 'Toda la feria'}
            {m.deFabrica && ' · de fábrica'}
          </span>
        </div>
        {mio && (
          <button className="enlace" onClick={() => hacer(() => editarMetodoPago(m.id, { activo: false }), `${m.nombre} apagado.`)}>
            Apagar
          </button>
        )}
      </header>
      {m.ayuda && <p className="muted pequeno metodo-tarjeta__ayuda">{m.ayuda}</p>}
      <div className="metodo-tarjeta__casillas">
        {casilla('aDistancia', 'Sale en el QR', !!m.aDistancia)}
        {casilla('daVuelto', 'Efectivo (da vuelto)', m.daVuelto)}
        {casilla('pideReferencia', 'Pide referencia', m.pideReferencia)}
      </div>
      {standId && (
        <label className="metodo-tarjeta__cae">
          Cae en
          <select value={cuenta?.id ?? ''} onChange={(e) => caeEn(e.target.value)}>
            <option value="">— ninguna cuenta —</option>
            {opciones.map((c) => (
              <option key={c.id} value={c.id}>{c.nombre} ({c.moneda})</option>
            ))}
          </select>
        </label>
      )}
      {standId && !cuenta && <p className="aviso pequeno">Lo que se cobre así no se ve en ninguna cuenta.</p>}
      {standId && m.aDistancia && (
        <div className="metodo-tarjeta__comprador">
          <span className="pequeno"><strong>Así lo ve el comprador</strong> en el QR:</span>
          {conDatos ? (
            <DatosCobroVista datos={cuenta!.datosCobro} />
          ) : (
            <p className="aviso pequeno">
              {cuenta ? `«${cuenta.nombre}» no tiene datos de cobro: agrégalos con Editar en Cuentas.` : 'Elige una cuenta con datos de cobro.'}
            </p>
          )}
        </div>
      )}
    </article>
  )
}

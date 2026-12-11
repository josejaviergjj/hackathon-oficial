import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  crearMetodoPago,
  crearMoneda,
  editarMetodoPago,
  editarMoneda,
  getMetodosPago,
  getMonedas,
  mensajeDeError,
} from '../api'
import { aNumero, bs } from '../formato'
import type { DatosCobro, MetodoPago, MonedaConfig } from '../tipos'

/**
 * Organizador (sin standId): monedas de la feria y métodos de pago generales.
 * Emprendedor (con standId): solo los métodos propios de su stand.
 */
export function Monedas({ standId, onCambio }: { standId?: string | null; onCambio: () => void }) {
  const [monedas, setMonedas] = useState<MonedaConfig[]>([])
  const [metodos, setMetodos] = useState<MetodoPago[]>([])
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const esOrganizador = !standId

  const cargar = useCallback(async () => {
    try {
      const [ms, mps] = await Promise.all([getMonedas(), getMetodosPago(standId)])
      setMonedas(ms)
      setMetodos(mps)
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
          <table className="tabla">
            <thead>
              <tr><th>Código</th><th>Nombre</th><th>Símbolo</th><th className="num">1 $ =</th><th className="num">En Bs</th><th>Activa</th></tr>
            </thead>
            <tbody>
              {monedas.map((m) => (
                <tr key={m.codigo}>
                  <td><strong>{m.codigo}</strong>{m.base && <span className="etiqueta">base</span>}</td>
                  <td>{m.nombre}</td>
                  <td>{m.simbolo}</td>
                  <td className="num">
                    {m.base ? (
                      `${m.porUsd.toLocaleString('es-VE')} ${m.codigo}`
                    ) : (
                      <input
                        className="tabla__entrada"
                        inputMode="decimal"
                        defaultValue={String(m.porUsd).replace('.', ',')}
                        aria-label={`Unidades de ${m.codigo} por 1 $`}
                        onBlur={(e) => {
                          const n = aNumero(e.target.value)
                          if (n > 0 && n !== m.porUsd) hacer(() => editarMoneda(m.codigo, { porUsd: n }), `Tasa de ${m.codigo} guardada.`)
                        }}
                      />
                    )}
                  </td>
                  <td className="num muted">{m.codigo === 'BS' ? '—' : bs(m.enBs)}</td>
                  <td>
                    <input
                      type="checkbox"
                      checked={m.activa}
                      disabled={m.base}
                      aria-label={`${m.codigo} activa`}
                      onChange={(e) => hacer(() => editarMoneda(m.codigo, { activa: e.target.checked }), `${m.codigo} ${e.target.checked ? 'activada' : 'desactivada'}.`)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <NuevaMoneda onCrear={(m) => hacer(() => crearMoneda(m), `Moneda ${m.codigo} creada.`)} />
        </section>
      )}

      <section className="tarjeta">
        <h3>{esOrganizador ? 'Métodos de pago' : 'Métodos de pago de mi stand'}</h3>
        <p className="muted pequeno">
          Cómo paga el cliente. Los "efectivo" dan vuelto; los que piden referencia avisan si se repite.
          {!esOrganizador && ' Los generales los define el organizador; aquí puedes crear los tuyos (p. ej. Zelle).'}
        </p>
        <table className="tabla">
          <thead>
            <tr><th>Nombre</th><th>Moneda</th><th>De</th><th>Efectivo</th><th>Pide referencia</th><th>Sale en el QR</th><th>Activo</th></tr>
          </thead>
          <tbody>
            {metodos.map((m) => {
              const mio = esOrganizador ? true : m.standId === standId
              return (
                <tr key={m.id} className={m.activo === false ? 'fila--apagada' : ''}>
                  <td>
                    <strong>{m.nombre}</strong>
                    {m.deFabrica && <span className="etiqueta">de fábrica</span>}
                    {m.ayuda && <div className="muted pequeno">{m.ayuda}</div>}
                  </td>
                  <td>{m.moneda}</td>
                  <td className="muted pequeno">{m.standId ? (m.standId === standId ? 'Mi stand' : 'Un stand') : 'Toda la feria'}</td>
                  <td><input type="checkbox" checked={m.daVuelto} disabled={!mio} aria-label="Efectivo" onChange={(e) => hacer(() => editarMetodoPago(m.id, { daVuelto: e.target.checked }), 'Método guardado.')} /></td>
                  <td><input type="checkbox" checked={m.pideReferencia} disabled={!mio} aria-label="Pide referencia" onChange={(e) => hacer(() => editarMetodoPago(m.id, { pideReferencia: e.target.checked }), 'Método guardado.')} /></td>
                  <td><input type="checkbox" checked={!!m.aDistancia} disabled={!mio} aria-label="Sale en el QR" onChange={(e) => hacer(() => editarMetodoPago(m.id, { aDistancia: e.target.checked }), 'Método guardado.')} /></td>
                  <td><input type="checkbox" checked={m.activo !== false} disabled={!mio} aria-label="Activo" onChange={(e) => hacer(() => editarMetodoPago(m.id, { activo: e.target.checked }), e.target.checked ? 'Método activado.' : 'Método desactivado.')} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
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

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
import type { MetodoPago, MonedaConfig } from '../tipos'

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
            <tr><th>Nombre</th><th>Moneda</th><th>De</th><th>Efectivo</th><th>Pide referencia</th><th>Activo</th></tr>
          </thead>
          <tbody>
            {metodos.map((m) => {
              const mio = esOrganizador ? true : m.standId === standId
              return (
                <tr key={m.id} className={m.activo === false ? 'fila--apagada' : ''}>
                  <td><strong>{m.nombre}</strong></td>
                  <td>{m.moneda}</td>
                  <td className="muted pequeno">{m.standId ? (m.standId === standId ? 'Mi stand' : 'Un stand') : 'Toda la feria'}</td>
                  <td><input type="checkbox" checked={m.daVuelto} disabled={!mio} aria-label="Efectivo" onChange={(e) => hacer(() => editarMetodoPago(m.id, { daVuelto: e.target.checked }), 'Método guardado.')} /></td>
                  <td><input type="checkbox" checked={m.pideReferencia} disabled={!mio} aria-label="Pide referencia" onChange={(e) => hacer(() => editarMetodoPago(m.id, { pideReferencia: e.target.checked }), 'Método guardado.')} /></td>
                  <td><input type="checkbox" checked={m.activo !== false} disabled={!mio} aria-label="Activo" onChange={(e) => hacer(() => editarMetodoPago(m.id, { activo: e.target.checked }), e.target.checked ? 'Método activado.' : 'Método desactivado.')} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <NuevoMetodo
          monedas={(activas.length ? activas.map((m) => m.codigo) : ['USD', 'BS'])}
          onCrear={(m) => hacer(() => crearMetodoPago({ ...m, standId: standId ?? null }), `Método ${m.nombre} creado.`)}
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

function NuevoMetodo({
  monedas,
  onCrear,
}: {
  monedas: string[]
  onCrear: (m: { nombre: string; moneda: string; daVuelto: boolean; pideReferencia: boolean }) => void
}) {
  const [nombre, setNombre] = useState('')
  const [moneda, setMoneda] = useState(monedas[0] ?? 'USD')
  const [daVuelto, setDaVuelto] = useState(false)
  const [pideReferencia, setPideReferencia] = useState(true)
  return (
    <form
      className="formulario__fila formulario__nueva"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        onCrear({ nombre: nombre.trim(), moneda, daVuelto, pideReferencia })
        setNombre('')
      }}
    >
      <label>Nombre<input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Zelle" maxLength={30} required /></label>
      <label>
        Moneda
        <select value={moneda} onChange={(e) => setMoneda(e.target.value)}>
          {monedas.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </label>
      <label className="casilla"><input type="checkbox" checked={daVuelto} onChange={(e) => setDaVuelto(e.target.checked)} /> Efectivo</label>
      <label className="casilla"><input type="checkbox" checked={pideReferencia} onChange={(e) => setPideReferencia(e.target.checked)} /> Pide referencia</label>
      <button className="primario" disabled={!nombre.trim()}>Agregar método</button>
    </form>
  )
}

// Pantalla "Pasaporte" del organizador: resumen, QR de la entrada, editor del
// programa (diseño, reglas, niveles y premios) con vista previa, y miembros.
import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  getMiembros,
  getOpcionesPasaporte,
  getPrograma,
  guardarPrograma,
  URL_ENTRADA,
  type DisenoPasaporte,
  type Nivel,
  type OpcionesPasaporte,
  type Pasaporte,
  type Programa,
  type Recompensa,
  type Resumen,
} from './api'
import { CrearPasaporte } from './CrearPasaporte'
import { DarSellos } from './DarSellos'
import { Tarjeta } from './Tarjeta'
import { ValidarPremio } from './ValidarPremio'
import './pasaporte.css'
import '../catalogo/editor.css'
import '../catalogo/catalogo.css'

const NOMBRES: Record<string, string> = {
  logo: 'Logo del stand', check: 'Check', x: 'Equis', estrella: 'Estrella', corazon: 'Corazón',
  taza: 'Taza', circulo: 'Círculo', diamante: 'Diamante', rayo: 'Rayo', regalo: 'Regalo', numero: 'Número',
  punteado: 'Punteado', tenue: 'Tenue', cuadrado: 'Cuadrado', redondeado: 'Redondeado',
  pequena: 'Pequeña', mediana: 'Mediana', grande: 'Grande',
  descuento_porcentaje: '% de descuento', descuento_monto: '$ de descuento', producto: 'Producto gratis',
  personalizada: 'Otro (sorteo, regalo…)',
  repetir_ultimo: 'Repetir el último nivel', reiniciar: 'Volver a empezar', terminar: 'Terminar',
  stand: '1 sello por stand distinto', compra: '1 sello por compra',
}
const nombre = (v: string) => NOMBRES[v] ?? v

const recompensaVacia = (): Recompensa => ({
  tipo: 'descuento_porcentaje', valor: 10, productoId: null, titulo: '', descripcion: '',
})

export default function PanelPasaporte() {
  const [opciones, setOpciones] = useState<OpcionesPasaporte | null>(null)
  const [guardado, setGuardado] = useState<Programa | null>(null)
  const [b, setB] = useState<Programa | null>(null)
  const [resumen, setResumen] = useState<Resumen | null>(null)
  const [miembros, setMiembros] = useState<Pasaporte[]>([])
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [verQR, setVerQR] = useState(false)
  const [elegido, setElegido] = useState('')

  const cargar = () =>
    Promise.all([getPrograma(), getMiembros()]).then(([r, ms]) => {
      setGuardado(r.programa)
      setB(r.programa)
      setResumen(r.resumen)
      setMiembros(ms)
    })

  useEffect(() => {
    getOpcionesPasaporte().then(setOpciones).catch(() => {})
    cargar().catch((e) => setMensaje({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo cargar' }))
  }, [])

  if (!b || !guardado) {
    return (
      <section className="mc">
        <h2>Pasaporte de la feria</h2>
        <p className={mensaje ? 'mc__error' : ''}>{mensaje?.texto ?? 'Cargando…'}</p>
      </section>
    )
  }

  const cambiar = (c: Partial<Programa>) => setB({ ...b, ...c })
  const diseno = (c: Partial<DisenoPasaporte>) => cambiar({ diseno: { ...b.diseno, ...c } })
  const nivel = (i: number, c: Partial<Nivel>) =>
    cambiar({ niveles: b.niveles.map((n, j) => (j === i ? { ...n, ...c } : n)) })
  const recompensa = (i: number, c: Partial<Recompensa>) =>
    nivel(i, { recompensa: { ...b.niveles[i].recompensa, ...c } })
  const agregarNivel = () =>
    cambiar({
      niveles: [...b.niveles, {
        id: `n-${Date.now().toString(36)}`, nombre: `Nivel ${b.niveles.length + 1}`, sellos: 2, color: null,
        recompensa: recompensaVacia(), enElCamino: [],
      }],
    })
  const quitarNivel = (i: number) => cambiar({ niveles: b.niveles.filter((_, j) => j !== i) })
  const sinCambios = JSON.stringify(b) === JSON.stringify(guardado)

  async function guardar() {
    if (!b) return
    setGuardando(true)
    setMensaje(null)
    try {
      const nuevo = await guardarPrograma({
        activo: b.activo, nombre: b.nombre, diseno: b.diseno, reglas: b.reglas, niveles: b.niveles,
        alTerminar: b.alTerminar,
      })
      setGuardado(nuevo)
      setB(nuevo)
      setMensaje({ tipo: 'ok', texto: 'Guardado.' })
    } catch (e) {
      setMensaje({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo guardar' })
    } finally {
      setGuardando(false)
    }
  }

  const select = (valor: string, valores: string[] | undefined, al: (v: string) => void) => (
    <select value={valor} onChange={(e) => al(e.target.value)}>
      {(valores ?? [valor]).map((v) => <option key={v} value={v}>{nombre(v)}</option>)}
    </select>
  )
  const primerNivel = b.niveles[0]

  return (
    <section className="mc">
      <header className="mc__cabecera">
        <div>
          <h2>Pasaporte de la feria</h2>
          <p className="mc__ayuda">Un pasaporte para toda la feria: cada stand distinto pone su sello.</p>
        </div>
        <label className="mc__interruptor">
          <input type="checkbox" checked={b.activo} onChange={(e) => cambiar({ activo: e.target.checked })} />
          {b.activo ? 'Activo' : 'Apagado'}
        </label>
        <button type="button" className="qr__boton" onClick={() => setVerQR(true)}>Ver QR de la entrada</button>
      </header>

      {resumen && (
        <div className="mc__rejilla">
          {([
            ['Miembros', resumen.miembros], ['Sellos hoy', resumen.sellosHoy],
            ['Premios ganados', resumen.premiosGanados], ['Premios canjeados', resumen.premiosCanjeados],
            ['Stands participantes', resumen.standsParticipantes],
          ] as [string, number][]).map(([t, v]) => (
            <div key={t} className="pp-caja">
              <div className="mc__ayuda">{t}</div>
              <strong style={{ fontSize: '1.6rem' }}>{v}</strong>
            </div>
          ))}
        </div>
      )}

      <div className="mc__formulario">
        <h3 style={{ margin: 0 }}>Pasaportes y premios</h3>
        <CrearPasaporte alCrear={(p) => { setElegido(p.codigo); cargar().catch(() => {}) }} />
        <DarSellos key={elegido} codigoInicial={elegido} alCambiar={() => cargar().catch(() => {})} />
        <ValidarPremio alCambiar={() => cargar().catch(() => {})} />
        <h3 style={{ margin: '0.5rem 0 0' }}>Diseño y reglas</h3>
      </div>

      <div className="mc__cuerpo">
        <div className="mc__formulario">
          <fieldset>
            <legend>Estilo</legend>
            <div className="mc__temas">
              {opciones?.estilos.map((e) => (
                <button key={e.id} type="button" onClick={() => diseno({ ...e.diseno, estilo: e.id })}
                  className={`mc__tema${b.diseno.estilo === e.id ? ' mc__tema--activo' : ''}`}
                  style={{ background: `linear-gradient(135deg, ${e.diseno.colorFondo}, ${e.diseno.colorFondo2})`,
                    color: e.diseno.colorTexto }}>
                  <span className="mc__muestra" style={{ background: e.diseno.colorSello }} />
                  <strong>{e.nombre}</strong>
                </button>
              ))}
            </div>
            <div className="mc__rejilla">
              {([
                ['colorFondo', 'Fondo'], ['colorFondo2', 'Fondo 2 (degradado)'], ['colorTexto', 'Texto'], ['colorSello', 'Sellos'],
              ] as [keyof DisenoPasaporte, string][]).map(([k, t]) => (
                <label key={k}>{t}
                  <input type="color" value={b.diseno[k] as string} onChange={(e) => diseno({ [k]: e.target.value })} />
                </label>
              ))}
              <label>Ícono del sello{select(b.diseno.icono, opciones?.iconos, (v) => diseno({ icono: v }))}</label>
              <label>Casilla vacía{select(b.diseno.selloVacio, opciones?.sellosVacios,
                (v) => diseno({ selloVacio: v as DisenoPasaporte['selloVacio'] }))}</label>
              <label>Forma{select(b.diseno.forma, opciones?.formas, (v) => diseno({ forma: v as DisenoPasaporte['forma'] }))}</label>
              <label>Tamaño{select(b.diseno.tamanoFigura, opciones?.tamanos,
                (v) => diseno({ tamanoFigura: v as DisenoPasaporte['tamanoFigura'] }))}</label>
            </div>
            <label className="mc__check"><input type="checkbox" checked={b.diseno.inclinar}
              onChange={(e) => diseno({ inclinar: e.target.checked })} /> Sellos inclinados, como de tinta</label>
            <label className="mc__check"><input type="checkbox" checked={b.diseno.marcarPremios}
              onChange={(e) => diseno({ marcarPremios: e.target.checked })} /> Marcar las casillas con premio</label>
          </fieldset>

          <fieldset>
            <legend>Textos</legend>
            <label>Título<input value={b.diseno.titulo} maxLength={60} onChange={(e) => diseno({ titulo: e.target.value })} /></label>
            <label>Mensaje<input value={b.diseno.mensaje} maxLength={160} onChange={(e) => diseno({ mensaje: e.target.value })} /></label>
            <label>Condiciones<textarea rows={2} value={b.diseno.condiciones} maxLength={400}
              onChange={(e) => diseno({ condiciones: e.target.value })} /></label>
          </fieldset>

          <fieldset>
            <legend>Reglas</legend>
            <div className="mc__rejilla">
              <label>Cómo se ganan sellos{select(b.reglas.sellosPor, opciones?.sellosPor,
                (v) => cambiar({ reglas: { ...b.reglas, sellosPor: v as Programa['reglas']['sellosPor'] } }))}</label>
              <label>Compra mínima ($)<input type="number" min={0} step={0.5} value={b.reglas.compraMinima}
                onChange={(e) => cambiar({ reglas: { ...b.reglas, compraMinima: Number(e.target.value) } })} /></label>
              <label>Al terminar{select(b.alTerminar, opciones?.alTerminar,
                (v) => cambiar({ alTerminar: v as Programa['alTerminar'] }))}</label>
            </div>
          </fieldset>

          <fieldset>
            <legend>Niveles y premios</legend>
            {b.niveles.map((n, i) => (
              <div key={n.id} className="pp-caja" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div className="mc__rejilla">
                  <label>Nombre<input value={n.nombre} maxLength={30} onChange={(e) => nivel(i, { nombre: e.target.value })} /></label>
                  <label>Sellos<input type="number" min={2} max={opciones?.maxSellos ?? 30} value={n.sellos}
                    onChange={(e) => nivel(i, { sellos: Number(e.target.value) })} /></label>
                  <label>Color<input type="color" value={n.color ?? b.diseno.colorSello}
                    onChange={(e) => nivel(i, { color: e.target.value })} /></label>
                </div>
                <div className="mc__rejilla">
                  <label>Premio final{select(n.recompensa.tipo, opciones?.tiposRecompensa,
                    (v) => recompensa(i, { tipo: v as Recompensa['tipo'] }))}</label>
                  {(n.recompensa.tipo === 'descuento_porcentaje' || n.recompensa.tipo === 'descuento_monto') && (
                    <label>{n.recompensa.tipo === 'descuento_porcentaje' ? 'Porcentaje' : 'Monto ($)'}
                      <input type="number" min={0} value={n.recompensa.valor}
                        onChange={(e) => recompensa(i, { valor: Number(e.target.value) })} />
                    </label>
                  )}
                  {n.recompensa.tipo === 'producto' && (
                    <label>Id del producto<input value={n.recompensa.productoId ?? ''} placeholder="p-galleta-gigante"
                      onChange={(e) => recompensa(i, { productoId: e.target.value || null })} /></label>
                  )}
                  <label>Título del premio<input value={n.recompensa.titulo} maxLength={60} placeholder="Lo escribe solo si lo dejas vacío"
                    onChange={(e) => recompensa(i, { titulo: e.target.value })} /></label>
                </div>
                {n.enElCamino.length > 0 && (
                  <p className="mc__ayuda">
                    En el camino: {n.enElCamino.map((e) => `sello ${e.sello} → ${e.recompensa.titulo}`).join(' · ')}
                  </p>
                )}
                {b.niveles.length > 1 && (
                  <button type="button" className="qr__boton" style={{ alignSelf: 'flex-start' }} onClick={() => quitarNivel(i)}>
                    Quitar nivel
                  </button>
                )}
              </div>
            ))}
            {b.niveles.length < (opciones?.maxNiveles ?? 10) && (
              <button type="button" className="qr__boton" onClick={agregarNivel}>+ Agregar nivel</button>
            )}
          </fieldset>

          <div className="mc__acciones">
            {mensaje && <span className={mensaje.tipo === 'error' ? 'mc__error' : 'mc__ok'}>{mensaje.texto}</span>}
            <button type="button" disabled={sinCambios || guardando} onClick={() => setB(guardado)}>Deshacer</button>
            <button type="button" className="mc__guardar" disabled={sinCambios || guardando} onClick={guardar}>
              {guardando ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </div>

        <aside className="mc__vista" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <p className="mc__ayuda">Vista previa</p>
          {primerNivel && (
            <Tarjeta diseno={b.diseno} nivel={primerNivel} sellos={Math.min(1, primerNivel.sellos)}
              nombres={['Sugar Bloom']} subtitulo={`${primerNivel.nombre} · 1 de ${primerNivel.sellos}`} />
          )}

          <div className="pp-caja">
            <h3 style={{ marginTop: 0 }}>Miembros ({miembros.length})</h3>
            {miembros.length === 0 && <p className="mc__ayuda">Todavía nadie se ha inscrito.</p>}
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {miembros.map((m) => (
                <li key={m.codigo} style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem',
                  paddingBottom: '0.4rem', borderBottom: '1px solid var(--border)' }}>
                  <span style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <span><strong>{m.cliente.nombre}</strong> <span className="mc__ayuda">{m.codigo}</span></span>
                    <span className="mc__ayuda">
                      {m.terminado ? 'Completo' : `${m.nivel.nombre} ${m.sellos}/${m.nivel.sellos}`}
                    </span>
                  </span>
                  {m.premios.filter((x) => !x.canjeadoEn).map((x) => (
                    <span key={x.codigo} className="mc__ayuda">Premio <strong>{x.codigo}</strong> · {x.titulo}</span>
                  ))}
                  <button type="button" className="qr__boton" style={{ alignSelf: 'flex-start', padding: '0.2rem 0.6rem' }}
                    onClick={() => { setElegido(m.codigo); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
                    Dar sellos
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="qr__boton" style={{ marginTop: '0.75rem' }}
              onClick={() => cargar().catch(() => {})}>Actualizar</button>
          </div>
        </aside>
      </div>

      {verQR && (
        <div className="qr__fondo" role="dialog" aria-modal="true" aria-label="QR de la entrada" onClick={() => setVerQR(false)}>
          <div className="qr__caja" onClick={(e) => e.stopPropagation()}>
            <h2>Escanea y consigue tu pasaporte</h2>
            <div className="qr__codigo"><QRCodeSVG value={URL_ENTRADA} size={260} marginSize={2} /></div>
            <a href={URL_ENTRADA} target="_blank" rel="noreferrer" className="qr__enlace">{URL_ENTRADA}</a>
            <button type="button" className="qr__boton" onClick={() => setVerQR(false)}>Cerrar</button>
          </div>
        </div>
      )}
    </section>
  )
}

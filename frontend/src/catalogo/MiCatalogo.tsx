// Pantalla "Mi catálogo" del emprendedor: personaliza la página del QR.
// Lee GET /catalogo-web/temas y GET /stands/:id/catalogo-web; guarda con PATCH.
// Al lado, una vista previa real de /c/<standId> que se recarga al guardar.
import { useEffect, useState } from 'react'
import { getListas, getProductos } from '../api'
import type { ListaPrecios, Producto } from '../tipos'
import {
  getCatalogoWeb,
  getOpcionesCatalogo,
  guardarCatalogoWeb,
  urlCatalogo,
  type CambiosCatalogoWeb,
  type CatalogoWeb,
  type Moneda,
  type OpcionesCatalogo,
} from './api'
import './editor.css'

const NOMBRES: Record<string, string> = {
  claro: 'Claro', oscuro: 'Oscuro',
  rectas: 'Rectas', suaves: 'Suaves', redondas: 'Redondas',
  borde: 'Con borde', sombra: 'Con sombra', plana: 'Plana',
  grande: 'Grandes', mediano: 'Medianas', chico: 'Chicas',
  cuadricula: 'Cuadrícula', lista: 'Lista',
  moderna: 'Moderna', elegante: 'Elegante', amigable: 'Amigable', clasica: 'Clásica',
  urbana: 'Urbana', dulce: 'Dulce', geometrica: 'Geométrica', letrero: 'Letrero',
}
const nombre = (v: string) => NOMBRES[v] ?? v

type Ajuste = 'color' | 'fondo' | 'letra' | 'esquinas' | 'tarjeta' | 'tamano' | 'distribucion'

export default function MiCatalogo({ standId }: { standId: string }) {
  const [opciones, setOpciones] = useState<OpcionesCatalogo | null>(null)
  const [productos, setProductos] = useState<Producto[]>([])
  const [listas, setListas] = useState<ListaPrecios[]>([])
  const [guardado, setGuardado] = useState<CatalogoWeb | null>(null)
  const [borrador, setBorrador] = useState<CatalogoWeb | null>(null)
  const [estado, setEstado] = useState<{ tipo: 'ok' | 'error' | 'info'; texto: string } | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [versionVista, setVersionVista] = useState(0)

  useEffect(() => {
    Promise.all([getOpcionesCatalogo(), getCatalogoWeb(standId), getProductos(standId), getListas(standId)])
      .then(([o, c, ps, ls]) => {
        setOpciones(o)
        setGuardado(c)
        setBorrador(c)
        setProductos(ps)
        setListas(ls)
      })
      .catch((e) => setEstado({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo cargar' }))
  }, [standId])

  if (!borrador || !opciones || !guardado) {
    return (
      <section className="mc">
        <h2>Mi catálogo</h2>
        <p className={estado?.tipo === 'error' ? 'mc__error' : ''}>
          {estado?.texto ?? 'Cargando…'}
        </p>
        {estado?.tipo === 'error' && <p className="mc__ayuda">Esta pantalla necesita internet.</p>}
      </section>
    )
  }

  const b = borrador
  const cambiar = (c: Partial<CatalogoWeb>) => setBorrador({ ...b, ...c })
  const temaActual = opciones.temas.find((t) => t.id === b.diseno.tema)
  // Valor que se ve: lo que el stand cambió, o si no, lo del tema.
  const valor = (k: Ajuste): string =>
    (b.diseno[k] as string | undefined) ?? (temaActual?.diseno[k] as string | undefined) ?? b.disenoFinal[k]
  const ajustar = (k: Ajuste, v: string) => cambiar({ diseno: { ...b.diseno, [k]: v } })
  // El backend mezcla `diseno` e ignora los null: para que no queden ajustes del
  // tema anterior, se mandan todos los valores del tema nuevo.
  const elegirTema = (id: string) => {
    const t = opciones.temas.find((x) => x.id === id)
    if (t) cambiar({ diseno: { ...t.diseno, tema: id } })
  }

  const alternar = (campo: 'destacados' | 'ocultos', id: string) => {
    const lista = b[campo]
    cambiar({ [campo]: lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id] })
  }
  const alternarMoneda = (m: Moneda) => {
    const nuevas = b.monedas.includes(m) ? b.monedas.filter((x) => x !== m) : [...b.monedas, m]
    if (nuevas.length > 0) cambiar({ monedas: nuevas })
  }
  const texto = (v: string) => (v.trim() === '' ? null : v)
  const sinCambios = JSON.stringify(b) === JSON.stringify(guardado)

  async function guardar() {
    setGuardando(true)
    setEstado(null)
    const cambios: CambiosCatalogoWeb = {
      publicado: b.publicado,
      titulo: b.titulo,
      eslogan: b.eslogan,
      descripcion: b.descripcion,
      logo: b.logo,
      portada: b.portada,
      whatsapp: b.whatsapp ? b.whatsapp.replace(/\D/g, '') : null,
      redes: b.redes,
      diseno: b.diseno,
      listaId: b.listaId,
      monedas: b.monedas,
      mostrarAgotados: b.mostrarAgotados,
      pedidosPorWhatsapp: b.pedidosPorWhatsapp,
      destacados: b.destacados,
      destacadosTitulo: b.destacadosTitulo,
      ocultos: b.ocultos,
      descripciones: b.descripciones,
    }
    try {
      const nuevo = await guardarCatalogoWeb(standId, cambios)
      setGuardado(nuevo)
      setBorrador(nuevo)
      setVersionVista((v) => v + 1)
      setEstado({ tipo: 'ok', texto: 'Guardado. Así lo ven tus clientes.' })
    } catch (e) {
      setEstado({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo guardar' })
    } finally {
      setGuardando(false)
    }
  }

  // La vista previa usa la misma app (local o Vercel).
  const urlVista = `${window.location.origin}/c/${encodeURIComponent(standId)}`

  return (
    <section className="mc">
      <header className="mc__cabecera">
        <div>
          <h2>Mi catálogo</h2>
          <p className="mc__ayuda">La página que ve tu cliente al escanear el QR.</p>
        </div>
        <label className="mc__interruptor">
          <input type="checkbox" checked={b.publicado} onChange={(e) => cambiar({ publicado: e.target.checked })} />
          {b.publicado ? 'Publicado' : 'En pausa'}
        </label>
        <a className="mc__enlace" href={urlCatalogo(standId)} target="_blank" rel="noreferrer">Ver mi catálogo ↗</a>
      </header>

      <div className="mc__cuerpo">
        <div className="mc__formulario">
          <fieldset>
            <legend>Tema</legend>
            <div className="mc__temas">
              {opciones.temas.map((t) => (
                <button key={t.id} type="button" onClick={() => elegirTema(t.id)}
                  className={`mc__tema${b.diseno.tema === t.id ? ' mc__tema--activo' : ''}`}
                  style={{ background: t.diseno.fondo === 'oscuro' ? '#18181b' : '#fff',
                    color: t.diseno.fondo === 'oscuro' ? '#f4f4f5' : '#18181b' }}>
                  <span className="mc__muestra" style={{ background: t.diseno.color }} />
                  <strong>{t.nombre}</strong>
                  <small>{t.descripcion}</small>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>Ajustes del diseño</legend>
            <div className="mc__rejilla">
              <label>Color principal
                <input type="color" value={valor('color')} onChange={(e) => ajustar('color', e.target.value)} />
              </label>
              {([
                ['fondo', 'Fondo', opciones.fondos],
                ['letra', 'Letra', opciones.letras],
                ['esquinas', 'Esquinas', opciones.esquinas],
                ['tarjeta', 'Tarjetas', opciones.tarjetas],
                ['tamano', 'Tamaño', opciones.tamanos],
                ['distribucion', 'Distribución', opciones.distribuciones],
              ] as [Ajuste, string, string[]][]).map(([k, etiqueta, valores]) => (
                <label key={k}>{etiqueta}
                  <select value={valor(k)} onChange={(e) => ajustar(k, e.target.value)}>
                    {valores.map((v) => <option key={v} value={v}>{nombre(v)}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>Textos e imágenes</legend>
            <label>Título<input value={b.titulo} maxLength={80} onChange={(e) => cambiar({ titulo: e.target.value })} /></label>
            <label>Eslogan<input value={b.eslogan ?? ''} maxLength={160} onChange={(e) => cambiar({ eslogan: texto(e.target.value) })} /></label>
            <label>Descripción<textarea value={b.descripcion ?? ''} maxLength={600} rows={2}
              onChange={(e) => cambiar({ descripcion: texto(e.target.value) })} /></label>
            <div className="mc__rejilla">
              <label>Logo (emoji o URL)<input value={b.logo ?? ''} maxLength={500} onChange={(e) => cambiar({ logo: texto(e.target.value) })} /></label>
              <label>Portada (URL de imagen)<input value={b.portada ?? ''} maxLength={500} placeholder="https://…"
                onChange={(e) => cambiar({ portada: texto(e.target.value) })} /></label>
            </div>
          </fieldset>

          <fieldset>
            <legend>Contacto y pedidos</legend>
            <div className="mc__rejilla">
              <label>WhatsApp<input value={b.whatsapp ?? ''} inputMode="tel" maxLength={20} placeholder="584141234567"
                onChange={(e) => cambiar({ whatsapp: texto(e.target.value) })} /></label>
              {(['instagram', 'tiktok', 'facebook'] as const).map((r) => (
                <label key={r}>{r === 'tiktok' ? 'TikTok' : r[0].toUpperCase() + r.slice(1)}
                  <input value={b.redes[r] ?? ''} maxLength={120} placeholder="usuario"
                    onChange={(e) => cambiar({ redes: { ...b.redes, [r]: e.target.value.trim() } })} />
                </label>
              ))}
            </div>
            <label className="mc__check">
              <input type="checkbox" checked={b.pedidosPorWhatsapp}
                onChange={(e) => cambiar({ pedidosPorWhatsapp: e.target.checked })} />
              Botón "Pedir por WhatsApp" en el carrito
            </label>
          </fieldset>

          <fieldset>
            <legend>Precios</legend>
            <div className="mc__rejilla">
              <label>Lista de precios
                <select value={b.listaId} onChange={(e) => cambiar({ listaId: e.target.value })}>
                  {listas.map((l) => <option key={l.id} value={l.id}>{l.nombre}</option>)}
                </select>
              </label>
              <div className="mc__grupo">Mostrar precios en
                <label className="mc__check"><input type="checkbox" checked={b.monedas.includes('USD')}
                  onChange={() => alternarMoneda('USD')} /> Dólares</label>
                <label className="mc__check"><input type="checkbox" checked={b.monedas.includes('BS')}
                  onChange={() => alternarMoneda('BS')} /> Bolívares</label>
              </div>
            </div>
            <label className="mc__check">
              <input type="checkbox" checked={b.mostrarAgotados}
                onChange={(e) => cambiar({ mostrarAgotados: e.target.checked })} />
              Mostrar productos agotados (en gris)
            </label>
          </fieldset>

          <fieldset>
            <legend>Productos</legend>
            <label>Título de los destacados
              <input value={b.destacadosTitulo} maxLength={40} onChange={(e) => cambiar({ destacadosTitulo: e.target.value })} />
            </label>
            <table className="mc__tabla">
              <thead>
                <tr><th>Producto</th><th>Destacado</th><th>Oculto</th><th>Descripción en el catálogo</th></tr>
              </thead>
              <tbody>
                {productos.map((p) => (
                  <tr key={p.id}>
                    <td>{p.emoji} {p.nombre}</td>
                    <td><input type="checkbox" aria-label={`Destacar ${p.nombre}`} checked={b.destacados.includes(p.id)}
                      onChange={() => alternar('destacados', p.id)} /></td>
                    <td><input type="checkbox" aria-label={`Ocultar ${p.nombre}`} checked={b.ocultos.includes(p.id)}
                      onChange={() => alternar('ocultos', p.id)} /></td>
                    <td><input value={b.descripciones[p.id] ?? ''} maxLength={200} placeholder="Opcional"
                      onChange={(e) => cambiar({ descripciones: { ...b.descripciones, [p.id]: e.target.value } })} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </fieldset>

          <div className="mc__acciones">
            {estado && <span className={estado.tipo === 'error' ? 'mc__error' : 'mc__ok'}>{estado.texto}</span>}
            <button type="button" disabled={sinCambios || guardando} onClick={() => setBorrador(guardado)}>
              Deshacer
            </button>
            <button type="button" className="mc__guardar" disabled={sinCambios || guardando} onClick={guardar}>
              {guardando ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </div>

        <aside className="mc__vista">
          <p className="mc__ayuda">Vista previa (se actualiza al guardar)</p>
          <iframe key={versionVista} src={urlVista} title="Vista previa del catálogo" />
        </aside>
      </div>
    </section>
  )
}

import { useEffect, useMemo } from 'react'

/** Sonido de caja registradora con Web Audio (sin archivos). */
function sonarCaja() {
  try {
    const ctx = new AudioContext()
    for (const [inicio, freq, dur] of [[0, 1568, 0.09], [0.08, 2093, 0.35]] as const) {
      const osc = ctx.createOscillator()
      const vol = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.value = freq
      vol.gain.setValueAtTime(0.0001, ctx.currentTime + inicio)
      vol.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + inicio + 0.01)
      vol.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + inicio + dur)
      osc.connect(vol).connect(ctx.destination)
      osc.start(ctx.currentTime + inicio)
      osc.stop(ctx.currentTime + inicio + dur)
    }
    setTimeout(() => ctx.close(), 800)
  } catch {
    // sin sonido
  }
}

const COLORES = ['var(--accent)', '#f59e0b', '#10b981', '#3b82f6', '#ec4899', '#fde68a']

/** Explosión de papelitos y sello de "Venta" al cerrar una venta (sin internet: sello ámbar, sin papelitos). */
export function Celebracion({ total, sinInternet, onFin }: { total: string; sinInternet: boolean; onFin: () => void }) {
  const piezas = useMemo(
    () =>
      Array.from({ length: sinInternet ? 0 : 42 }, (_, i) => ({
        x: (Math.random() - 0.5) * 2 * 340,
        y: -(120 + Math.random() * 260),
        giro: Math.random() * 720 - 360,
        retraso: Math.random() * 0.08,
        color: COLORES[i % COLORES.length],
        ancho: 6 + Math.random() * 6,
        redondo: i % 3 === 0,
      })),
    [sinInternet],
  )

  useEffect(() => {
    if (!sinInternet) sonarCaja()
    const t = setTimeout(onFin, 1500)
    return () => clearTimeout(t)
  }, [sinInternet, onFin])

  return (
    <div className="celebracion" aria-hidden="true">
      {piezas.map((p, i) => (
        <span
          key={i}
          className="celebracion__pieza"
          style={
            {
              '--x': `${p.x}px`,
              '--y': `${p.y}px`,
              '--giro': `${p.giro}deg`,
              animationDelay: `${p.retraso}s`,
              background: p.color,
              width: p.ancho,
              height: p.redondo ? p.ancho : p.ancho * 1.8,
              borderRadius: p.redondo ? '50%' : 2,
            } as React.CSSProperties
          }
        />
      ))}
      <div className={`celebracion__sello ${sinInternet ? 'celebracion__sello--offline' : ''}`}>
        <svg viewBox="0 0 52 52" className="celebracion__check">
          <circle cx="26" cy="26" r="24" />
          <path d={sinInternet ? 'M26 14v14M26 35v1' : 'M15 27l7 7 15-16'} />
        </svg>
        <strong>{sinInternet ? 'Guardada sin internet' : '¡Venta!'}</strong>
        <span>{total}</span>
      </div>
    </div>
  )
}

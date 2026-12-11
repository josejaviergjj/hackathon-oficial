// Cliente de la API. Los endpoints y formatos salen de CONTRATO.md.
// En local apunta a http://localhost:3001/api; en producción se define
// VITE_API_URL (por ejemplo en el panel de Vercel).
export const API_URL: string =
  import.meta.env.VITE_API_URL ?? 'http://localhost:3001/api'

// Hace la petición y devuelve el JSON. Si el backend responde con error,
// lanza el mensaje de { "error": "..." } como pide el contrato.
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const message =
      body && typeof body.error === 'string' ? body.error : `HTTP ${res.status}`
    throw new Error(message)
  }
  return body as T
}

// GET /api/health -> { "ok": true }
export type Health = { ok: boolean }

export function getHealth(signal?: AbortSignal): Promise<Health> {
  return request<Health>('/health', { signal })
}

// 简易 API 客户端。开发环境下走 Vite 代理；如直接打开静态页面，可改 BASE。
const BASE = ''

async function request(path, opts = {}) {
  const res = await fetch(BASE + path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`${res.status} ${res.statusText} ${text}`)
  }
  return res.json()
}

export const api = {
  list: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== '' && v != null)
    ).toString()
    return request('/api/items' + (qs ? '?' + qs : ''))
  },
  create: (data) => request('/api/items', { method: 'POST', body: JSON.stringify(data) }),
  update: (id, data) =>
    request(`/api/items/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  remove: (id) => request(`/api/items/${id}`, { method: 'DELETE' }),
  tags: () => request('/api/tags'),
  stats: () => request('/api/stats'),
  upload: async (file) => {
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch(BASE + '/api/upload', { method: 'POST', body: fd })
    if (!res.ok) throw new Error('upload failed')
    return res.json()
  },
}

export function resolveCover(cover) {
  if (!cover) return ''
  if (cover.startsWith('http://') || cover.startsWith('https://')) return cover
  return BASE + cover
}

import { useEffect, useRef, useState } from 'react'
import { X, Upload, Loader2, Plus, Trash2 } from 'lucide-react'
import StarRating from './StarRating.jsx'
import { api, resolveCover } from '../api.js'

const empty = {
  title: '',
  type: 'manga',
  url: '',
  links: [{ url: '', note: '' }],
  cover: '',
  tags: '',
  note: '',
  rating: 0,
}

export default function ItemForm({ open, initial, onClose, onSaved }) {
  const [form, setForm] = useState(empty)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef(null)

  useEffect(() => {
    if (open) {
      setForm(normalizeInitial(initial))
      setError('')
    }
  }, [open, initial])

  if (!open) return null

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const setLink = (index, key, value) => {
    setForm((f) => ({
      ...f,
      links: f.links.map((link, i) => (i === index ? { ...link, [key]: value } : link)),
    }))
  }
  const addLink = () => setForm((f) => ({ ...f, links: [...f.links, { url: '', note: '' }] }))
  const removeLink = (index) => {
    setForm((f) => {
      const links = f.links.filter((_, i) => i !== index)
      return { ...f, links: links.length ? links : [{ url: '', note: '' }] }
    })
  }

  const handleUpload = async (file) => {
    if (!file) return
    setUploading(true)
    setError('')
    try {
      const { url } = await api.upload(file)
      set('cover', url)
    } catch (e) {
      setError('封面上传失败：' + e.message)
    } finally {
      setUploading(false)
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    const links = form.links
      .map((link) => ({ url: link.url.trim(), note: link.note.trim() }))
      .filter((link) => link.url)
    if (!form.title.trim() || links.length === 0) {
      setError('标题和链接不能为空')
      return
    }
    setSaving(true)
    setError('')
    try {
      const payload = {
        ...form,
        title: form.title.trim(),
        url: links[0].url,
        links,
        tags: form.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .join(','),
        rating: Number(form.rating) || 0,
      }
      if (initial?.id) {
        await api.update(initial.id, payload)
      } else {
        await api.create(payload)
      }
      onSaved?.()
    } catch (e) {
      setError('保存失败：' + e.message)
    } finally {
      setSaving(false)
    }
  }

  const coverPreview = resolveCover(form.cover)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-zinc-950 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/5 px-5 py-3">
          <h2 className="text-base font-semibold">
            {initial?.id ? '编辑条目' : '新增条目'}
          </h2>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={submit} className="grid gap-4 p-5">
          {/* 类型切换 */}
          <div className="flex gap-2">
            {[
              { v: 'manga', label: '漫画' },
              { v: 'anime', label: '动漫' },
            ].map((o) => (
              <button
                key={o.v}
                type="button"
                onClick={() => set('type', o.v)}
                className={
                  'flex-1 rounded-lg border px-3 py-2 text-sm transition ' +
                  (form.type === o.v
                    ? 'border-violet-400/60 bg-violet-500/15 text-white'
                    : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:bg-white/5')
                }
              >
                {o.label}
              </button>
            ))}
          </div>

          <Field label="标题 *">
            <input
              value={form.title}
              onChange={(e) => set('title', e.target.value)}
              className={inputCls}
              placeholder="例如：进击的巨人"
              autoFocus
            />
          </Field>

          <Field label="链接 *">
            <div className="space-y-2">
              {form.links.map((link, index) => (
                <div key={index} className="grid grid-cols-[1fr_104px_auto] gap-2">
                  <input
                    value={link.url}
                    onChange={(e) => setLink(index, 'url', e.target.value)}
                    className={inputCls}
                    placeholder="https://..."
                  />
                  <input
                    value={link.note}
                    onChange={(e) => setLink(index, 'note', e.target.value)}
                    className={inputCls}
                    placeholder="72话"
                  />
                  <button
                    type="button"
                    onClick={() => removeLink(index)}
                    className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-zinc-400 hover:bg-red-500/15 hover:text-red-300"
                    title="删除链接"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={addLink}
                className="inline-flex items-center gap-1.5 rounded-md bg-white/5 px-2.5 py-1.5 text-xs text-zinc-200 ring-1 ring-white/10 hover:bg-white/10"
              >
                <Plus size={12} />
                增加链接
              </button>
            </div>
          </Field>

          <Field label="封面">
            <div className="flex gap-3">
              <div className="flex h-24 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-white/[0.03]">
                {coverPreview ? (
                  <img src={coverPreview} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-xs text-zinc-600">无封面</span>
                )}
              </div>
              <div className="flex-1 space-y-2">
                <input
                  value={form.cover}
                  onChange={(e) => set('cover', e.target.value)}
                  className={inputCls}
                  placeholder="图片 URL 或上传"
                />
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUpload(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="inline-flex items-center gap-1.5 rounded-md bg-white/5 px-2.5 py-1.5 text-xs text-zinc-200 ring-1 ring-white/10 hover:bg-white/10"
                >
                  {uploading ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                  {uploading ? '上传中...' : '上传图片'}
                </button>
              </div>
            </div>
          </Field>

          <Field label="标签（逗号分隔）">
            <input
              value={form.tags}
              onChange={(e) => set('tags', e.target.value)}
              className={inputCls}
              placeholder="例如：热血, 战斗, 经典"
            />
          </Field>

          <Field label="评分">
            <StarRating value={form.rating} onChange={(v) => set('rating', v)} size={22} />
          </Field>

          <Field label="备注">
            <textarea
              value={form.note}
              onChange={(e) => set('note', e.target.value)}
              className={inputCls + ' min-h-[72px] resize-y'}
              placeholder="任何想记的内容..."
            />
          </Field>

          {error && (
            <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm text-zinc-400 hover:bg-white/5 hover:text-white"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-500 to-pink-500 px-4 py-2 text-sm font-medium text-white shadow-lg shadow-violet-900/30 hover:opacity-95 disabled:opacity-60"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              保存
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

const inputCls =
  'w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-violet-400/50 focus:bg-white/[0.05]'

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-zinc-400">{label}</span>
      {children}
    </label>
  )
}

function normalizeInitial(initial) {
  if (!initial) return { ...empty, links: [{ url: '', note: '' }] }
  const links =
    Array.isArray(initial.links) && initial.links.length
      ? initial.links
      : initial.url
        ? [{ url: initial.url, note: '' }]
        : [{ url: '', note: '' }]

  return {
    ...empty,
    ...initial,
    links: links.map((link) => ({
      url: link.url || '',
      note: link.note || '',
    })),
  }
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Search, Library, BookOpen, Film, Tag, X, Loader2, Download, Upload } from 'lucide-react'
import { api, downloadBlob } from './api.js'
import ItemCard from './components/ItemCard.jsx'
import ItemForm from './components/ItemForm.jsx'

export default function App() {
  const [items, setItems] = useState([])
  const [tags, setTags] = useState([])
  const [stats, setStats] = useState({ total: 0, manga: 0, anime: 0 })
  const [q, setQ] = useState('')
  const [type, setType] = useState('') // '' | 'manga' | 'anime'
  const [activeTag, setActiveTag] = useState('')
  const [loading, setLoading] = useState(false)
  const [backupBusy, setBackupBusy] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const importRef = useRef(null)

  const load = async () => {
    setLoading(true)
    try {
      const [list, tagList, st] = await Promise.all([
        api.list({ q, type, tag: activeTag }),
        api.tags(),
        api.stats(),
      ])
      setItems(list)
      setTags(tagList)
      setStats(st)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  // 防抖加载
  useEffect(() => {
    const t = setTimeout(load, 200)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, type, activeTag])

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }
  const openEdit = (item) => {
    setEditing(item)
    setFormOpen(true)
  }
  const onDelete = async (item) => {
    if (!confirm(`确认删除「${item.title}」？`)) return
    await api.remove(item.id)
    load()
  }
  const exportBackup = async (format) => {
    setBackupBusy(true)
    try {
      const blob = await api.exportBackup(format)
      const date = new Date().toISOString().slice(0, 10)
      downloadBlob(blob, `otaku-shelf-backup-${date}.${format}`)
    } catch (e) {
      alert('导出失败：' + e.message)
    } finally {
      setBackupBusy(false)
    }
  }
  const importBackup = async (file) => {
    if (!file) return
    if (!confirm('导入会把备份里的条目追加到当前库中，继续吗？')) {
      importRef.current.value = ''
      return
    }
    setBackupBusy(true)
    try {
      const result = await api.importBackup(file)
      alert(`导入完成：${result.imported} 个条目`)
      load()
    } catch (e) {
      alert('导入失败：' + e.message)
    } finally {
      setBackupBusy(false)
      importRef.current.value = ''
    }
  }

  const filterTabs = useMemo(
    () => [
      { v: '', label: '全部', icon: Library, count: stats.total },
      { v: 'manga', label: '漫画', icon: BookOpen, count: stats.manga },
      { v: 'anime', label: '动漫', icon: Film, count: stats.anime },
    ],
    [stats]
  )

  return (
    <div className="min-h-screen">
      {/* 顶栏 */}
      <header className="sticky top-0 z-30 border-b border-white/5 bg-ink/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-5 py-3">
          <div className="flex items-center gap-2">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-pink-500 shadow-lg shadow-violet-900/40">
              <Library size={18} />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold">我的库</div>
              <div className="text-[10px] text-zinc-500">漫画 & 动漫收藏</div>
            </div>
          </div>

          <div className="relative ml-auto hidden flex-1 max-w-md md:block">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜索标题、标签、备注..."
              className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-2 pl-9 pr-9 text-sm outline-none placeholder:text-zinc-600 focus:border-violet-400/50"
            />
            {q && (
              <button
                onClick={() => setQ('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-500 hover:bg-white/10 hover:text-white"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <button
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-500 to-pink-500 px-3.5 py-2 text-sm font-medium shadow-lg shadow-violet-900/30 hover:opacity-95"
          >
            <Plus size={16} /> 新增
          </button>
          <div className="hidden items-center gap-1 md:flex">
            <button
              onClick={() => exportBackup('json')}
              disabled={backupBusy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 px-3 py-2 text-sm text-zinc-200 ring-1 ring-white/10 hover:bg-white/10 disabled:opacity-60"
            >
              <Download size={15} /> JSON
            </button>
            <button
              onClick={() => exportBackup('csv')}
              disabled={backupBusy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 px-3 py-2 text-sm text-zinc-200 ring-1 ring-white/10 hover:bg-white/10 disabled:opacity-60"
            >
              <Download size={15} /> CSV
            </button>
            <button
              onClick={() => importRef.current?.click()}
              disabled={backupBusy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 px-3 py-2 text-sm text-zinc-200 ring-1 ring-white/10 hover:bg-white/10 disabled:opacity-60"
            >
              <Upload size={15} /> 导入
            </button>
          </div>
          <input
            ref={importRef}
            type="file"
            accept=".json,.csv,application/json,text/csv"
            className="hidden"
            onChange={(e) => importBackup(e.target.files?.[0])}
          />
        </div>

        {/* 移动端搜索 */}
        <div className="border-t border-white/5 px-5 py-2 md:hidden">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜索..."
              className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-2 pl-9 pr-3 text-sm outline-none focus:border-violet-400/50"
            />
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <button
              onClick={() => exportBackup('json')}
              disabled={backupBusy}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/5 px-2 py-1.5 text-xs text-zinc-200 ring-1 ring-white/10 disabled:opacity-60"
            >
              <Download size={13} /> JSON
            </button>
            <button
              onClick={() => exportBackup('csv')}
              disabled={backupBusy}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/5 px-2 py-1.5 text-xs text-zinc-200 ring-1 ring-white/10 disabled:opacity-60"
            >
              <Download size={13} /> CSV
            </button>
            <button
              onClick={() => importRef.current?.click()}
              disabled={backupBusy}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/5 px-2 py-1.5 text-xs text-zinc-200 ring-1 ring-white/10 disabled:opacity-60"
            >
              <Upload size={13} /> 导入
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-6">
        {/* 类型 Tab */}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {filterTabs.map((t) => {
            const Icon = t.icon
            const active = type === t.v
            return (
              <button
                key={t.v || 'all'}
                onClick={() => setType(t.v)}
                className={
                  'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm transition ' +
                  (active
                    ? 'bg-white text-ink shadow'
                    : 'bg-white/5 text-zinc-300 ring-1 ring-white/5 hover:bg-white/10')
                }
              >
                <Icon size={14} />
                {t.label}
                <span
                  className={
                    'rounded-full px-1.5 text-[10px] ' +
                    (active ? 'bg-ink/10 text-ink' : 'bg-white/10 text-zinc-400')
                  }
                >
                  {t.count}
                </span>
              </button>
            )
          })}
        </div>

        {/* 标签筛选 */}
        {tags.length > 0 && (
          <div className="mb-6 flex flex-wrap items-center gap-1.5">
            <Tag size={13} className="text-zinc-500" />
            {tags.map((t) => {
              const active = activeTag === t
              return (
                <button
                  key={t}
                  onClick={() => setActiveTag(active ? '' : t)}
                  className={
                    'rounded-md px-2 py-0.5 text-xs transition ' +
                    (active
                      ? 'bg-violet-500/30 text-violet-100 ring-1 ring-violet-400/40'
                      : 'bg-white/5 text-zinc-400 ring-1 ring-white/5 hover:text-zinc-200')
                  }
                >
                  #{t}
                </button>
              )
            })}
            {activeTag && (
              <button
                onClick={() => setActiveTag('')}
                className="ml-1 rounded-md px-2 py-0.5 text-xs text-zinc-500 hover:text-white"
              >
                清除
              </button>
            )}
          </div>
        )}

        {/* 内容网格 */}
        {loading && items.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-zinc-500">
            <Loader2 className="mr-2 animate-spin" size={18} /> 加载中...
          </div>
        ) : items.length === 0 ? (
          <EmptyState onCreate={openCreate} hasFilter={!!(q || type || activeTag)} />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {items.map((it) => (
              <ItemCard key={it.id} item={it} onEdit={openEdit} onDelete={onDelete} />
            ))}
          </div>
        )}
      </main>

      <ItemForm
        open={formOpen}
        initial={editing}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false)
          load()
        }}
      />
    </div>
  )
}

function EmptyState({ onCreate, hasFilter }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 px-6 py-16 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-violet-500/30 to-pink-500/30 ring-1 ring-white/10">
        <Library size={24} />
      </div>
      <h3 className="mt-4 text-base font-semibold">
        {hasFilter ? '没有匹配的条目' : '你的库还是空的'}
      </h3>
      <p className="mt-1 max-w-xs text-sm text-zinc-500">
        {hasFilter ? '换个关键词或清除筛选试试。' : '点击下方按钮，把第一个收藏加进来吧。'}
      </p>
      {!hasFilter && (
        <button
          onClick={onCreate}
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-500 to-pink-500 px-4 py-2 text-sm font-medium shadow-lg shadow-violet-900/30 hover:opacity-95"
        >
          <Plus size={14} /> 新增第一个
        </button>
      )}
    </div>
  )
}

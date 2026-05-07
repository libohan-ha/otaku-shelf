import { ExternalLink, Pencil, Trash2, BookOpen, Film } from 'lucide-react'
import StarRating from './StarRating.jsx'
import { resolveCover } from '../api.js'

export default function ItemCard({ item, onEdit, onDelete }) {
  const cover = resolveCover(item.cover)
  const tags = (item.tags || '').split(',').map((t) => t.trim()).filter(Boolean)
  const links = getLinks(item)
  const primaryUrl = links[0]?.url || item.url

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-2xl border border-white/5 bg-white/[0.03] backdrop-blur transition hover:border-white/15 hover:bg-white/[0.05]">
      {/* 封面 */}
      <a
        href={primaryUrl}
        target="_blank"
        rel="noreferrer"
        className="relative block aspect-[3/4] overflow-hidden bg-gradient-to-br from-zinc-800 to-zinc-900"
      >
        {cover ? (
          <img
            src={cover}
            alt={item.title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            onError={(e) => {
              e.currentTarget.style.display = 'none'
            }}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-zinc-600">
            {item.type === 'anime' ? <Film size={42} /> : <BookOpen size={42} />}
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/80 to-transparent" />
        <span
          className={
            'absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-medium backdrop-blur ' +
            (item.type === 'anime'
              ? 'bg-pink-500/30 text-pink-100 ring-1 ring-pink-400/40'
              : 'bg-violet-500/30 text-violet-100 ring-1 ring-violet-400/40')
          }
        >
          {item.type === 'anime' ? '动漫' : '漫画'}
        </span>
        <div className="absolute right-2 top-2 rounded-full bg-black/40 p-1.5 opacity-0 backdrop-blur transition group-hover:opacity-100">
          <ExternalLink size={14} />
        </div>
      </a>

      {/* 信息区 */}
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{item.title}</h3>
        </div>

        <StarRating value={item.rating} readOnly size={14} />

        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {tags.slice(0, 4).map((t) => (
              <span
                key={t}
                className="rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] text-zinc-300 ring-1 ring-white/5"
              >
                #{t}
              </span>
            ))}
          </div>
        )}

        {item.note && (
          <p className="line-clamp-2 text-xs text-zinc-400">{item.note}</p>
        )}

        {links.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {links.slice(0, 4).map((link, index) => (
              <a
                key={`${link.url}-${index}`}
                href={link.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex max-w-full items-center gap-1 rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] text-zinc-300 ring-1 ring-white/5 hover:bg-white/10 hover:text-white"
                title={link.note ? `${link.note}: ${link.url}` : link.url}
              >
                <ExternalLink size={10} />
                <span className="truncate">{link.note || `链接${index + 1}`}</span>
              </a>
            ))}
            {links.length > 4 && (
              <span className="rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] text-zinc-500 ring-1 ring-white/5">
                +{links.length - 4}
              </span>
            )}
          </div>
        )}

        <div className="mt-auto flex items-center justify-end gap-1 pt-1 opacity-0 transition group-hover:opacity-100">
          <button
            onClick={() => onEdit(item)}
            className="rounded-md p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white"
            title="编辑"
          >
            <Pencil size={14} />
          </button>
          <button
            onClick={() => onDelete(item)}
            className="rounded-md p-1.5 text-zinc-300 hover:bg-red-500/20 hover:text-red-300"
            title="删除"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    </div>
  )
}

function getLinks(item) {
  if (Array.isArray(item.links) && item.links.length) {
    return item.links.filter((link) => link?.url)
  }
  return item.url ? [{ url: item.url, note: '' }] : []
}

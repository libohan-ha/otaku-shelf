import { Star } from 'lucide-react'

export default function StarRating({ value = 0, onChange, size = 16, readOnly = false }) {
  const stars = [1, 2, 3, 4, 5]
  return (
    <div className="flex items-center gap-0.5">
      {stars.map((s) => {
        const active = s <= Math.round(value)
        return (
          <button
            key={s}
            type="button"
            disabled={readOnly}
            onClick={() => onChange?.(s === value ? 0 : s)}
            className={
              'transition-transform ' +
              (readOnly ? 'cursor-default' : 'hover:scale-110 cursor-pointer')
            }
            aria-label={`${s} 星`}
          >
            <Star
              size={size}
              className={
                active
                  ? 'fill-amber-400 stroke-amber-400'
                  : 'fill-transparent stroke-zinc-500'
              }
            />
          </button>
        )
      })}
    </div>
  )
}

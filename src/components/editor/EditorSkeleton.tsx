import { DEFAULT_LABELS } from './labels'

/** Esqueleto de carregamento (leve: sem Tiptap/Yjs). */
export function EditorSkeleton({ label = DEFAULT_LABELS.loading }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="overflow-hidden rounded-2xl border border-line bg-surface"
    >
      <span className="sr-only">{label}</span>
      <div className="flex gap-1 border-b border-line p-1.5">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="h-10 w-10 shrink-0 skeleton rounded-lg" />
        ))}
      </div>
      <div className="mx-auto max-w-[46rem] space-y-3 px-5 py-8 md:px-14 md:py-12">
        <div className="h-7 w-2/5 skeleton rounded" />
        <div className="h-4 w-full skeleton rounded" />
        <div className="h-4 w-11/12 skeleton rounded" />
        <div className="h-4 w-3/4 skeleton rounded" />
      </div>
    </div>
  )
}

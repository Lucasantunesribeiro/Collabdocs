import { DEFAULT_LABELS } from './labels'

/** Esqueleto de carregamento (leve: sem Tiptap/Yjs). */
export function EditorSkeleton({ label = DEFAULT_LABELS.loading }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="overflow-hidden rounded-lg border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900"
    >
      <span className="sr-only">{label}</span>
      <div className="flex gap-2 border-b border-slate-300 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-800">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="h-10 w-10 shrink-0 animate-pulse rounded-md bg-slate-200 dark:bg-slate-700" />
        ))}
      </div>
      <div className="space-y-3 p-6">
        <div className="h-7 w-2/5 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
        <div className="h-4 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
        <div className="h-4 w-11/12 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
        <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
      </div>
    </div>
  )
}

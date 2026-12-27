import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export function Loading({
  label,
  page = false,
}: {
  label: string
  page?: boolean
}) {
  return (
    <div role="status" className={page ? 'mx-auto w-full max-w-6xl p-6' : ''}>
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="grid gap-5 motion-safe:animate-pulse">
        {page && (
          <div className="space-y-3">
            <div className="h-7 w-44 rounded-md bg-foreground/10" />
            <div className="h-4 w-2/5 rounded-md bg-foreground/10" />
          </div>
        )}
        <div className="card divide-y divide-border px-5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-4 py-5">
              <div className="size-9 rounded-lg bg-foreground/10" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-1/3 rounded bg-foreground/10" />
                <div className="h-3 w-2/3 rounded bg-foreground/10" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon
  title: string
  children: ReactNode
}) {
  return (
    <div className="card items-center gap-2 px-4 py-9 text-center">
      <span className="rounded-lg bg-neutral-foreground/10 p-2.5 text-neutral-foreground">
        <Icon size={20} aria-hidden="true" />
      </span>
      <p className="text-sm font-semibold">{title}</p>
      <div className="max-w-sm text-sm text-neutral-foreground">{children}</div>
    </div>
  )
}

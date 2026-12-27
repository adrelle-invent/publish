import { Link } from 'react-router'

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      to="/home"
      aria-label="AD. Publish home"
      className="text-lg font-bold tracking-tighter text-foreground"
    >
      AD<span className="text-primary">.</span>
      {!compact && <span className="ml-1">Publish</span>}
    </Link>
  )
}

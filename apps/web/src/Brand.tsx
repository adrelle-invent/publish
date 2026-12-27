import { Link } from 'react-router'

export function Brand({
  compact = false,
  placeholder = false,
}: {
  compact?: boolean
  placeholder?: boolean
}) {
  const content = (
    <>
      AD<span className="text-primary">.</span>
      {!compact && <span className="ml-1">Publish</span>}
    </>
  )
  const props = {
    'aria-label': 'AD. Publish home',
    className: 'text-lg font-bold tracking-tighter text-foreground',
  }
  return placeholder ? (
    <a href="#" {...props}>
      {content}
    </a>
  ) : (
    <Link to="/home" {...props}>
      {content}
    </Link>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { Brand } from '../../Brand'

export function Header({ signedIn }: { signedIn: boolean }) {
  const [mobile, setMobile] = useState(false)
  const header = useRef<HTMLElement>(null)
  useEffect(() => {
    function close() {
      setMobile(false)
    }
    function outside(e: PointerEvent) {
      if (!header.current?.contains(e.target as Node)) close()
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  return (
    <header
      ref={header}
      className="relative z-20 border-b border-border bg-card"
      onClick={(e) => {
        if ((e.target as Element).closest('a')) {
          setMobile(false)
        }
      }}
    >
      <div className="site-width flex h-19 items-center justify-between gap-3 text-sm font-medium">
        <Brand />
        <nav
          aria-label="Main navigation"
          className={
            (mobile ? 'grid' : 'hidden') +
            ' absolute inset-x-0 top-full items-center gap-3 border-b border-border bg-card px-6 py-5 md:static md:flex md:gap-4 md:border-0 md:p-0 lg:gap-9'
          }
        >
          {[
            ['/features', 'Features'],
            ['/integrations', 'Integrations'],
            ['/home#engineering', 'Architecture'],
            ['/home#atlas', 'Atlas'],
            ['/home#about', 'About'],
          ].map(([to, label]) => (
            <Link className="hover:text-primary" to={to} key={to}>
              {label}
            </Link>
          ))}
          {!signedIn && (
            <Link to="/login" className="md:hidden">
              Log in
            </Link>
          )}
        </nav>
        <div className="flex items-center gap-3 lg:gap-7">
          {!signedIn && (
            <Link className="hidden hover:text-primary md:block" to="/login">
              Log in
            </Link>
          )}
          <Link
            to={signedIn ? '/' : '/demo'}
            className="button button-primary h-10! px-4!"
          >
            {signedIn ? 'Overview' : 'Try demo'}
            <ArrowUpRight className="hidden sm:block" size={16} />
          </Link>
          <button
            aria-label="Menu"
            aria-expanded={mobile}
            className="cursor-pointer md:hidden"
            onClick={() => setMobile(!mobile)}
          >
            {mobile ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ArrowUpRight, ChevronDown, Menu, X } from 'lucide-react'
import { Brand } from '../../Brand'
import { columns, pathFor } from './content'

export function Header({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState('')
  const [mobile, setMobile] = useState(false)
  const header = useRef<HTMLElement>(null)
  useEffect(() => {
    function close() {
      setOpen('')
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
  function menu(label: string, items: string[]) {
    return (
      <div className="relative" key={label}>
        <button
          className="flex cursor-pointer items-center gap-1.5 py-2 hover:text-primary"
          aria-expanded={open === label}
          onClick={() => setOpen(open === label ? '' : label)}
        >
          {label}
          <ChevronDown size={15} />
        </button>
        {open === label && (
          <div className="grid rounded-xl bg-card p-2 md:absolute md:top-11 md:-left-4 md:w-48 md:border md:border-border md:shadow-lg">
            {items.map((item) => (
              <Link
                key={item}
                className="rounded-lg px-3 py-2.5 hover:bg-primary-tint hover:text-primary"
                to={pathFor(item)}
              >
                {item}
              </Link>
            ))}
          </div>
        )}
      </div>
    )
  }
  return (
    <header
      ref={header}
      className="relative z-20 border-b border-border bg-card"
      onClick={(e) => {
        if ((e.target as Element).closest('a')) {
          setOpen('')
          setMobile(false)
        }
      }}
    >
      <div className="site-width flex h-19 items-center justify-between gap-3 text-sm font-medium">
        <Link to="/home">
          <Brand />
        </Link>
        <nav
          aria-label="Main navigation"
          className={
            (mobile ? 'grid' : 'hidden') +
            ' absolute inset-x-0 top-full items-center gap-3 border-b border-border bg-card px-6 py-5 md:static md:flex md:gap-6 md:border-0 md:p-0 lg:gap-9'
          }
        >
          {menu('Product', ['Features', 'Changelog', 'Demo'])}
          <Link to="/integrations" className="hover:text-primary">
            Integrations
          </Link>
          <Link to="/pricing" className="hover:text-primary">
            Pricing
          </Link>
          {menu('Resources', columns.Resources)}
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
            to={signedIn ? '/' : '/register'}
            className="button button-primary h-10! px-4!"
          >
            {signedIn ? 'Workspace' : 'Get started'}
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

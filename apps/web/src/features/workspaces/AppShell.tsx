import { useRef, useState, type ReactNode } from 'react'
import { NavLink, Link, useLocation } from 'react-router'
import type { User } from 'firebase/auth'
import {
  CalendarDays,
  ChevronRight,
  CircleHelp,
  History,
  LayoutDashboard,
  Library,
  Link2,
  Menu,
  PanelLeft,
  PenLine,
  X,
} from 'lucide-react'
import { AccountMenu } from './AccountMenu'
import { Brand } from '../../Brand'

const navigation = [
  { group: 'Publishing', to: '/', label: 'Overview', Icon: LayoutDashboard },
  { group: 'Publishing', to: '/posts', label: 'Posts', Icon: Library },
  {
    group: 'Publishing',
    to: '/calendar',
    label: 'Calendar',
    Icon: CalendarDays,
  },
  { group: 'Publishing', to: '/publications', label: 'History', Icon: History },
  { group: 'Manage', to: '/accounts', label: 'Accounts', Icon: Link2 },
  {
    group: 'Manage',
    to: '/support',
    label: 'Help center',
    Icon: CircleHelp,
  },
]
type Identity = { user: User }
function Navigation({
  user,
  close,
  compact = false,
}: Identity & { close?: () => void; compact?: boolean }) {
  return (
    <>
      <nav
        aria-label="Main navigation"
        className={compact ? 'sidebar-content' : 'sidebar-content space-y-6'}
      >
        {['Publishing', 'Manage'].map((group) => (
          <div key={group}>
            <h2
              className={
                compact
                  ? 'sr-only'
                  : 'px-3 mb-2 text-[11px] uppercase tracking-wider font-semibold text-neutral-foreground'
              }
            >
              {group}
            </h2>
            <ul className="sidebar-menu">
              {navigation
                .filter((item) => item.group === group)
                .map(({ to, label, Icon }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      onClick={close}
                      title={compact ? label : undefined}
                      className={({ isActive }) =>
                        `sidebar-item text-sm py-2.5 ${compact ? 'justify-center px-0' : ''} ${isActive ? 'active' : ''}`
                      }
                    >
                      <Icon size={17} aria-hidden="true" />
                      <span className={compact ? 'sr-only' : ''}>{label}</span>
                    </NavLink>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </nav>

      <AccountMenu user={user} compact={compact} close={close} />
    </>
  )
}
function MobileMenu(props: Identity) {
  const drawer = useRef<HTMLDialogElement>(null)
  const close = () => drawer.current?.close()
  return (
    <>
      <button
        className="button button-ghost button-icon md:hidden"
        aria-label="Open navigation"
        onClick={() => drawer.current?.showModal()}
      >
        <Menu size={20} />
      </button>
      <dialog
        ref={drawer}
        aria-label="Main navigation"
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-dvh max-w-full bg-card text-foreground backdrop:bg-black/40"
        onClick={(event) => {
          if (event.target === drawer.current) close()
        }}
      >
        <div className="sidebar h-dvh max-w-full">
          <div className="sidebar-header">
            <span className="text-base font-semibold">Menu</span>
            <button
              className="button button-ghost button-icon"
              aria-label="Close navigation"
              onClick={close}
            >
              <X size={18} />
            </button>
          </div>
          <Navigation {...props} close={close} />
        </div>
      </dialog>
    </>
  )
}
export function AppShell({
  children,
  user,
}: Identity & { children: ReactNode }) {
  const location = useLocation()
  const current = location.pathname.startsWith('/compose')
    ? { group: 'Publishing', label: 'Compose' }
    : navigation.find(
        (item) =>
          item.to === location.pathname ||
          location.pathname.startsWith(item.to + '/'),
      )
  const [compact, setCompact] = useState(false)
  return (
    <div className="app-shell h-dvh">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:z-50 button button-primary"
      >
        Skip to content
      </a>
      <aside className="app-shell-sidebar">
        <div
          className={`sidebar h-dvh motion-reduce:transition-none ${compact ? 'sidebar-compact' : 'md:max-lg:w-52 lg:w-60'}`}
        >
          <div className="sidebar-header">
            <Brand compact={compact} />
          </div>
          <Navigation user={user} compact={compact} />
        </div>
      </aside>
      <div className="app-shell-main">
        <header className="app-shell-header bg-card gap-2 shrink-0 max-md:px-3">
          <MobileMenu user={user} />
          <span className="md:hidden">
            <Brand />
          </span>
          <div className="hidden md:flex gap-3 items-center text-sm">
            <button
              className="button button-ghost button-icon"
              aria-expanded={!compact}
              aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={() => setCompact(!compact)}
            >
              <PanelLeft size={17} />
            </button>
            <span className="text-neutral-foreground">{current?.group}</span>
            <ChevronRight size={14} className="text-neutral-foreground" />
            <span className="font-medium">{current?.label}</span>
          </div>
          <div className="ml-auto flex items-center gap-2 min-w-0">
            {!location.pathname.startsWith('/compose') && (
              <Link to="/compose" className="button button-primary button-sm">
                <PenLine size={15} />
                Compose
              </Link>
            )}
          </div>
        </header>
        <main
          className="app-shell-content max-sm:p-4"
          id="main-content"
          tabIndex={-1}
          key={location.pathname}
        >
          <div className="mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  )
}

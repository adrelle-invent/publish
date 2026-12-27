import { useRef, useState, type ReactNode } from 'react'
import { NavLink, Link, useLocation } from 'react-router'
import { signOut, type User } from 'firebase/auth'
import {
  CalendarDays,
  ChevronRight,
  CircleHelp,
  History,
  LayoutDashboard,
  Library,
  Link2,
  LogOut,
  Menu,
  PanelLeft,
  PenLine,
  X,
} from 'lucide-react'
import { auth } from '../../lib/firebase'
import { Brand } from '../../Brand'
import { RenameWorkspace, type Workspace } from './RenameWorkspace'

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
  { group: 'Workspace', to: '/accounts', label: 'Accounts', Icon: Link2 },
  {
    group: 'Workspace',
    to: '/support',
    label: 'Help center',
    Icon: CircleHelp,
  },
]
type Identity = { user: User; workspace?: Workspace }
function Navigation({
  user,
  workspace,
  close,
  compact = false,
}: Identity & { close?: () => void; compact?: boolean }) {
  const [failed, setFailed] = useState(false)
  return (
    <>
      <nav
        aria-label="Workspace"
        className={compact ? 'sidebar-content' : 'sidebar-content space-y-6'}
      >
        {['Publishing', 'Workspace'].map((group) => (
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

      <div
        className={`sidebar-footer flex items-center gap-2 ${compact ? 'flex-col px-2' : 'px-4'}`}
      >
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-2 text-left enabled:cursor-pointer enabled:hover:text-primary"
          disabled={!workspace}
          title="Rename workspace"
          aria-label="Rename workspace"
          onClick={() => {
            close?.()
            document
              .querySelector<HTMLDialogElement>('#rename-workspace')
              ?.showModal()
          }}
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold uppercase text-primary">
            {(user.email || 'A').charAt(0)}
          </span>
          {!compact && (
            <span className="min-w-0">
              <span
                className="block truncate text-sm font-medium"
                title={user.email ?? undefined}
              >
                {user.email}
              </span>
              <span className="block truncate text-xs text-neutral-foreground">
                {workspace?.name || 'Workspace'}
              </span>
            </span>
          )}
        </button>
        <button
          className="button button-ghost button-icon shrink-0 text-neutral-foreground hover:text-foreground"
          aria-label="Sign out"
          title="Sign out"
          onClick={() => {
            if (auth) void signOut(auth).catch(() => setFailed(true))
          }}
        >
          <LogOut size={17} />
        </button>
      </div>
      {failed && (
        <p role="alert" className="p-2 text-xs text-danger">
          Sign out failed. Try again.
        </p>
      )}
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
        aria-label="Workspace navigation"
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-dvh max-w-full bg-card text-foreground backdrop:bg-black/40"
        onClick={(event) => {
          if (event.target === drawer.current) close()
        }}
      >
        <div className="sidebar h-dvh max-w-full">
          <div className="sidebar-header">
            <span className="text-base font-semibold">Workspace</span>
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
  workspace,
  onSave,
}: Identity & { children: ReactNode; onSave: (workspace: Workspace) => void }) {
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
      {workspace && (
        <RenameWorkspace workspace={workspace} user={user} onSave={onSave} />
      )}
      <aside className="app-shell-sidebar">
        <div
          className={`sidebar h-dvh motion-reduce:transition-none ${compact ? 'sidebar-compact' : 'md:max-lg:w-52 lg:w-60'}`}
        >
          <div className="sidebar-header">
            <Brand compact={compact} />
          </div>
          <Navigation user={user} workspace={workspace} compact={compact} />
        </div>
      </aside>
      <div className="app-shell-main">
        <header className="app-shell-header bg-card gap-2 shrink-0 max-md:px-3">
          <MobileMenu user={user} workspace={workspace} />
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
            <Link to="/compose" className="button button-primary button-sm">
              <PenLine size={15} />
              Compose
            </Link>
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

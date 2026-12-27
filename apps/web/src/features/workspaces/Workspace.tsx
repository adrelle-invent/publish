import {
  CalendarDays,
  ChevronDown,
  CircleHelp,
  History as HistoryIcon,
  LayoutDashboard,
  Library,
  Link2,
  LogOut,
  PenLine,
  Settings2,
} from 'lucide-react'
import { Calendar } from '../posts/Calendar'
import { Composer } from '../posts/Composer'
import { Posts, Results, History, Overview } from '../posts/Posts'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes } from 'react-router'
import { signOut, type User } from 'firebase/auth'
import { Brand } from '../../Brand'
import { Accounts } from '../accounts/Accounts'
import { api, ApiError } from '../../lib/api'
import { auth } from '../../lib/firebase'

type Workspace = { id: string; name: string }

function Settings({
  workspace,
  user,
  onSave,
}: {
  workspace: Workspace
  user: User
  onSave: (workspace: Workspace) => void
}) {
  const [name, setName] = useState(workspace.name)
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  return (
    <form
      className="card gap-6 p-6"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!name.trim()) return
        setSaving(true)
        const controller = new AbortController()
        pending.current = controller
        setMessage('')
        try {
          const updated = await api<Workspace>(
            user,
            'workspaces/' + workspace.id,
            controller.signal,
            'PATCH',
            { name: name.trim() },
          )
          onSave(updated)
          setName(updated.name)
          setMessage('Workspace name saved.')
        } catch {
          setMessage('Unable to save your workspace name. Try again.')
        } finally {
          setSaving(false)
        }
      }}
    >
      <h1 className="text-2xl font-semibold">Workspace settings</h1>
      <div className="form-group">
        <label htmlFor="workspace" className="form-label">
          Workspace name
        </label>
        <input
          id="workspace"
          className="form-input form-input-lg"
          value={name}
          disabled={saving}
          maxLength={80}
          required
          onChange={(e) => {
            setName(e.target.value)
            setMessage('')
          }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button
          className="button button-primary"
          disabled={saving || !name.trim() || name.trim() === workspace.name}
        >
          {saving ? 'Saving…' : 'Save changes'}
        </button>
        <span role="status" className="text-sm">
          {message}
        </span>
      </div>
    </form>
  )
}

export function WorkspaceApp({ user }: { user: User }) {
  const [workspace, setWorkspace] = useState<Workspace>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    async function load() {
      const profile = await api<{ default_workspace_id: string }>(
        user,
        'auth/bootstrap',
        signal,
        'POST',
      )
      const current = await api<Workspace>(
        user,
        'workspaces/' + profile.default_workspace_id,
        signal,
      )
      if (!signal.aborted) setWorkspace(current)
    }
    void load().catch(cause => {
      if (signal.aborted) return
      if (cause instanceof ApiError && cause.status === 401) {
        setError('Your session is no longer valid. Sign out and sign in again.')
      } else if (cause instanceof ApiError && cause.status === 503) {
        setError('The workspace service is unavailable. Please try again later.')
      } else {
        setError('Unable to open your workspace. Please try again.')
      }
    })
    return () => controller.abort()
  }, [attempt, user])

  const navigation = [
    { label: 'Overview', to: '/', Icon: LayoutDashboard },
    { label: 'Posts', to: '/posts', Icon: Library },
    { label: 'Calendar', to: '/calendar', Icon: CalendarDays },
    { label: 'Accounts', to: '/accounts', Icon: Link2 },
    { label: 'History', to: '/publications', Icon: HistoryIcon },
    { label: 'Settings', to: '/settings/workspace', Icon: Settings2 },
  ]
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <header className="relative z-10 flex flex-col gap-4 border-b border-border bg-card px-4 pt-5 lg:sticky lg:top-0 lg:h-dvh lg:gap-8 lg:border-r lg:border-b-0 lg:py-7">
        <div className="flex flex-wrap items-center justify-between gap-3 pr-12 lg:px-2">
          <Brand />
          <Link to="/compose" className="button button-primary lg:hidden!">
            <PenLine size={16} />
            Compose
          </Link>
        </div>
        <Link
          to="/compose"
          className="button button-primary hidden! h-11! lg:inline-flex!"
        >
          <PenLine size={17} />
          Compose
        </Link>
        <nav
          className="flex gap-1 overflow-x-auto pb-2 lg:flex-col"
          aria-label="Workspace"
        >
          {navigation.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              className="flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-3 text-sm font-medium text-neutral-foreground hover:bg-background aria-[current=page]:bg-primary-tint aria-[current=page]:text-primary"
            >
              <Icon className="hidden lg:block" size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <Link
          to="/support"
          className="mt-auto hidden items-center gap-2 px-3 text-sm text-neutral-foreground hover:text-primary lg:flex"
        >
          <CircleHelp size={18} />
          Help center
        </Link>
        <details className="absolute top-5 right-4 lg:relative lg:inset-auto lg:border-t lg:border-border lg:pt-4">
          <summary className="flex cursor-pointer list-none items-center gap-2">
            <span className="grid size-9 place-items-center rounded-full bg-primary-tint text-sm font-semibold text-primary">
              {user.email?.slice(0, 1).toUpperCase() || 'A'}
            </span>
            <span className="hidden min-w-0 flex-1 truncate text-sm font-medium lg:block">
              {user.displayName || user.email || 'Account'}
            </span>
            <span className="sr-only">Account menu</span>
            <ChevronDown size={15} className="hidden lg:block" />
          </summary>
          <div className="card absolute right-0 z-20 mt-2 w-56 gap-3 p-4 text-sm lg:bottom-full lg:mb-2">
            <span className="break-all">{user.email}</span>
            <Link className="button button-outline lg:hidden!" to="/support">
              Help center
            </Link>
            <button
              className="button button-secondary"
              onClick={() => {
                if (auth) void signOut(auth)
              }}
            >
              <LogOut size={16} />
              Sign out
            </button>
          </div>
        </details>
      </header>
      <main className="mx-auto w-full min-w-0 max-w-6xl px-5 py-8 sm:p-10 lg:p-12">
        {error ? (
          <section className="card items-start gap-4 p-6">
            <p role="alert">{error}</p>
            <button
              className="button button-primary"
              onClick={() => {
                setError('')
                setAttempt(attempt + 1)
              }}
            >
              Retry
            </button>
          </section>
        ) : !workspace ? (
          <p role="status">Opening your workspace…</p>
        ) : (
          <Routes>
            <Route
              path="/compose"
              element={
                <Composer key="new" user={user} workspaceId={workspace.id} />
              }
            />
            <Route
              path="/compose/:postId"
              element={
                <Composer key="edit" user={user} workspaceId={workspace.id} />
              }
            />
            <Route
              path="/calendar"
              element={<Calendar user={user} workspaceId={workspace.id} />}
            />
            <Route
              path="/posts"
              element={<Posts user={user} workspaceId={workspace.id} />}
            />
            <Route
              path="/posts/:postId"
              element={<Results user={user} workspaceId={workspace.id} />}
            />
            <Route
              path="/publications"
              element={<History user={user} workspaceId={workspace.id} />}
            />
            <Route
              path="/"
              element={
                <Overview
                  user={user}
                  workspaceId={workspace.id}
                  name={workspace.name}
                />
              }
            />
            <Route
              path="/accounts"
              element={
                <Accounts
                  user={user}
                  workspaceId={workspace.id}
                  choosing={false}
                />
              }
            />
            <Route
              path="/accounts/facebook/select"
              element={
                <Accounts
                  key="select"
                  user={user}
                  workspaceId={workspace.id}
                  choosing
                />
              }
            />
            <Route
              path="/settings/workspace"
              element={
                <Settings
                  workspace={workspace}
                  user={user}
                  onSave={setWorkspace}
                />
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </main>
    </div>
  )
}

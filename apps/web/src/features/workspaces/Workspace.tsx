import { Calendar } from '../posts/Calendar'
import { Composer } from '../posts/Composer'
import { Posts, Results, History, Overview } from '../posts/Posts'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes } from 'react-router'
import { signOut, type User } from 'firebase/auth'
import { Brand } from '../../Brand'
import { Accounts } from '../accounts/Accounts'
import { api } from '../../lib/api'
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
    void load().catch(() => {
      if (!signal.aborted)
        setError(
          'Unable to open your workspace. Retry or sign out and sign in again.',
        )
    })
    return () => controller.abort()
  }, [attempt, user])

  return (
    <>
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-5 px-5 py-4">
          <Link to="/">
            <Brand />
          </Link>
          <nav
            className="order-last flex w-full flex-wrap gap-3 text-xs sm:text-sm md:order-none md:w-auto md:pl-6"
            aria-label="Workspace"
          >
            <NavLink className="aria-[current=page]:font-bold" to="/">
              Overview
            </NavLink>
            <NavLink className="aria-[current=page]:font-bold" to="/compose">
              Compose
            </NavLink>
            <NavLink className="aria-[current=page]:font-bold" to="/calendar">
              Calendar
            </NavLink>
            <NavLink className="aria-[current=page]:font-bold" to="/posts">
              Posts
            </NavLink>
            <NavLink className="aria-[current=page]:font-bold" to="/accounts">
              Accounts
            </NavLink>
            <NavLink
              className="hidden sm:inline aria-[current=page]:font-bold"
              to="/settings/workspace"
            >
              Settings
            </NavLink>
          </nav>
          <details className="relative ml-auto">
            <summary className="button button-outline">Account ▾</summary>
            <div className="card absolute right-0 z-10 mt-2 w-56 gap-3 p-4 text-sm">
              <span className="break-all">{user.email}</span>
              <Link
                className="button button-outline sm:hidden!"
                to="/settings/workspace"
                onClick={(event) =>
                  event.currentTarget
                    .closest('details')
                    ?.removeAttribute('open')
                }
              >
                Settings
              </Link>
              <button
                className="button button-secondary"
                onClick={() => {
                  if (auth) void signOut(auth)
                }}
              >
                Sign out
              </button>
            </div>
          </details>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-10">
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
    </>
  )
}

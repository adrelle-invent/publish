import {
  pendingWorkspaceName,
  completeRegistration,
} from '../auth/registration'
import { Calendar } from '../posts/Calendar'
import { Composer } from '../posts/Composer'
import { Posts, Results, History, Overview } from '../posts/Posts'
import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import type { User } from 'firebase/auth'
import { Accounts } from '../accounts/Accounts'
import { api, ApiError } from '../../lib/api'
import { AppShell } from './AppShell'
import type { Workspace } from './RenameWorkspace'
import { Loading } from '../../States'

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
      const name = await pendingWorkspaceName(user.uid)
      if (signal.aborted) return
      const current = await api<Workspace>(
        user,
        'workspaces/' + profile.default_workspace_id,
        signal,
        name ? 'PATCH' : 'GET',
        name ? { name } : undefined,
      )
      if (!signal.aborted) {
        if (name) completeRegistration(user.uid)
        setWorkspace(current)
      }
    }
    void load().catch((cause) => {
      if (signal.aborted) return
      if (cause instanceof ApiError && cause.status === 401) {
        setError('Your session is no longer valid. Sign out and sign in again.')
      } else if (cause instanceof ApiError && cause.status === 503) {
        setError('Publish is unavailable. Please try again later.')
      } else {
        setError('Unable to load your account. Please try again.')
      }
    })
    return () => controller.abort()
  }, [attempt, user])

  return (
    <AppShell user={user}>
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
        <Loading page label="Loading Publish…" />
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
            element={<Overview user={user} workspaceId={workspace.id} />}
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
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
    </AppShell>
  )
}

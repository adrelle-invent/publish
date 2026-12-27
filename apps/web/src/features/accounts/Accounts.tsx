import { Link2 } from 'lucide-react'
import { Loading, EmptyState } from '../../States'
import { Integrations } from './Integrations'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import type { User } from 'firebase/auth'
import { api, ApiError } from '../../lib/api'

type Page = { id: string; name: string; eligible: boolean }
type Account = {
  id: string
  name: string
  status: string
  last_validated_at: string | null
}
type Listing = { mode: 'mock' | 'live'; accounts: Account[] }
type Props = { user: User; workspaceId: string; choosing: boolean }

function callbackMessage(reason: string | null) {
  switch (reason) {
    case null:
      return ''
    case 'denied':
      return 'Facebook authorization was canceled or denied.'
    case 'expired':
      return 'The connection request expired. Start again.'
    case 'insufficient_permissions':
      return 'Allow Page access in Facebook and try again.'
    case 'rate_limited':
      return 'Facebook is limiting requests. Try again later.'
    case 'too_many_pages':
      return 'Choose fewer Pages when authorizing Facebook.'
    default:
      return 'Facebook could not complete the connection. Try again.'
  }
}

export function Accounts({ user, workspaceId, choosing }: Props) {
  const path = 'workspaces/' + workspaceId + '/accounts'
  const [listing, setListing] = useState<Listing>()
  const [pages, setPages] = useState<Page[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [search] = useSearchParams()
  const [notice, setNotice] = useState(callbackMessage(search.get('error')))
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(0)
  const action = useRef<AbortController | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    async function load() {
      const data = await api<Listing>(user, path, signal)
      const options = choosing
        ? await api<Page[]>(user, path + '/facebook/pending', signal)
        : []
      if (!signal.aborted) {
        setPages(options)
        setListing(data)
      }
    }
    void load().catch(() => {
      if (!signal.aborted)
        setNotice(
          choosing
            ? 'This selection is unavailable. Start a new connection.'
            : 'Facebook Pages are unavailable. You can still create and save drafts.',
        )
    })
    return () => {
      controller.abort()
      action.current?.abort()
    }
  }, [user, path, choosing, retry])

  async function run(task: (signal: AbortSignal) => Promise<void>) {
    const controller = new AbortController()
    action.current = controller
    setBusy(true)
    setNotice('')
    try {
      await task(controller.signal)
    } catch (e) {
      if (!controller.signal.aborted)
        setNotice(
          e instanceof ApiError && e.status === 429
            ? callbackMessage('rate_limited')
            : 'Could not complete this action. Refresh and try again.',
        )
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  function connect() {
    void run(async (signal) => {
      const { url } = await api<{ url: string }>(
        user,
        path + '/facebook/connect',
        signal,
        'POST',
      )
      window.location.assign(url)
    })
  }

  function finish(confirm: boolean) {
    void run(async (signal) => {
      if (confirm)
        await api(user, path + '/facebook/confirm', signal, 'POST', {
          page_ids: selected,
        })
      else await api(user, path + '/facebook/pending', signal, 'DELETE')
      navigate('/accounts', { replace: true })
    })
  }

  function update(account: Account, remove: boolean) {
    if (
      remove &&
      !window.confirm(
        'Disconnect ' +
          account.name +
          '? AD. Publish will lose access to this Page.',
      )
    )
      return
    void run(async (signal) => {
      const url = path + '/' + account.id
      if (remove) await api(user, url, signal, 'DELETE')
      else await api(user, url + '/validate', signal, 'POST')
      const next = await api<Listing>(user, path, signal)
      setListing(next)
      setNotice(remove ? 'Page disconnected.' : 'Connection checked.')
    })
  }

  return (
    <section className="grid gap-6" aria-busy={busy}>
      <header className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">
          {choosing ? 'Choose Facebook Pages' : 'Connected accounts'}
        </h1>
        {!choosing && (
          <p className="text-sm text-neutral-foreground">
            Manage your publishing destinations and explore other channels.
          </p>
        )}
      </header>
      {listing?.mode === 'mock' && (
        <p className="flex items-center gap-3 text-sm">
          <span className="badge badge-info">Demo</span> Try sample Pages here.
          Nothing will be shared on Facebook.
        </p>
      )}
      {notice && (listing || choosing) && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {!listing ? (
        !notice ? (
          <Loading label="Loading accounts…" />
        ) : choosing ? (
          <Link className="underline" to="/accounts">
            Back to accounts
          </Link>
        ) : (
          <EmptyState icon={Link2} title="Can’t load Pages">
            <p role="status">{notice}</p>
            <button
              className="button button-outline mt-4"
              onClick={() => {
                setNotice('')
                setRetry((n) => n + 1)
              }}
            >
              Retry
            </button>
          </EmptyState>
        )
      ) : choosing ? (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Available Pages</h2>
            <p className="text-sm">
              Select the Pages you want to connect. You need permission to
              create content.
            </p>
          </div>
          {pages.length === 0 && (
            <p className="p-5">No Pages were shared with AD. Publish.</p>
          )}
          {pages.map((page) => (
            <label
              key={page.id}
              className="flex items-center gap-3 border-t border-border p-5"
            >
              <input
                type="checkbox"
                className="size-4 accent-primary"
                disabled={!page.eligible || busy}
                checked={selected.includes(page.id)}
                onChange={(e) =>
                  setSelected(
                    e.target.checked
                      ? [...selected, page.id]
                      : selected.filter((id) => id !== page.id),
                  )
                }
              />
              <span className="break-all">{page.name}</span>
              {!page.eligible && (
                <span className="badge badge-neutral ml-auto">Read only</span>
              )}
            </label>
          ))}
          <div className="flex flex-wrap justify-end gap-3 border-t border-border p-5">
            <button
              disabled={busy}
              className="button button-outline"
              onClick={() => finish(false)}
            >
              Cancel
            </button>
            <button
              disabled={busy || !selected.length}
              className="button button-primary"
              onClick={() => finish(true)}
            >
              Connect selected ({selected.length})
            </button>
          </div>
        </div>
      ) : listing.accounts.length === 0 ? (
        <EmptyState icon={Link2} title="No Pages connected">
          Choose Facebook below to connect the Pages you manage.
        </EmptyState>
      ) : (
        <ul className="card divide-y divide-border">
          {listing.accounts.map((account) => (
            <li
              key={account.id}
              className="flex flex-wrap items-center justify-between gap-4 p-5"
            >
              <div className="grid min-w-0 gap-2">
                <h2 className="break-all text-lg font-semibold">
                  {account.name}
                </h2>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  Facebook Page
                  <span
                    className={
                      'badge ' +
                      (account.status === 'connected'
                        ? 'badge-success'
                        : 'badge-warning')
                    }
                  >
                    {account.status.replaceAll('_', ' ')}
                  </span>
                </div>
                {account.last_validated_at && (
                  <small>
                    Checked{' '}
                    {new Date(account.last_validated_at).toLocaleString()}
                  </small>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  disabled={busy}
                  className="button button-outline"
                  onClick={() => update(account, false)}
                >
                  Check access
                </button>
                <button
                  disabled={busy}
                  className="button button-secondary"
                  onClick={connect}
                >
                  Reconnect
                </button>
                <button
                  disabled={busy}
                  className="button button-ghost"
                  onClick={() => update(account, true)}
                >
                  Disconnect
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {!choosing && (
        <Integrations available={!!listing} busy={busy} connect={connect} />
      )}
    </section>
  )
}

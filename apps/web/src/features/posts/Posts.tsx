import { Files } from 'lucide-react'
import { EmptyState, Loading } from '../../States'
import {
  ArrowUpRight,
  CalendarDays,
  FilePenLine,
  Link2,
  Plus,
} from 'lucide-react'
import { localInput } from './schedule'
import { useEffect, useState, useRef } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router'
import { api } from '../../lib/api'
import {
  describe,
  type Context,
  type ListResult,
  type Post,
  type Publication,
} from './types'
import { ImagePreview } from './ImagePreview'

const statusLabels: Record<string, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  pending: 'Waiting to publish',
  publishing: 'Publishing',
  published: 'Published',
  partially_published: 'Some Pages published',
  unknown: 'Check your Page',
  failed: 'Needs attention',
  cancelled: 'Cancelled',
}
const steps: Record<string, string> = {
  submitted: 'Post received',
  scheduled: 'Scheduled',
  dispatched: 'Ready to publish',
  claimed: 'Preparing post',
  started: 'Checking Page access',
  effect_started: 'Sending to Facebook',
  completed: 'Published',
  failed: 'Couldn’t publish',
  unknown: 'Waiting for confirmation',
  cancelled: 'Cancelled',
  expired: 'Interrupted',
  replay: 'Retry requested',
  retry: 'Trying again',
  reconciled: 'Post verified',
  rescheduled: 'Time changed',
}
function Status({ value }: { value: string }) {
  const tone =
    value === 'published'
      ? 'success'
      : value === 'failed'
        ? 'danger'
        : value === 'draft'
          ? 'neutral'
          : 'warning'
  return (
    <span className={'badge badge-' + tone}>
      {statusLabels[value] ?? value}
    </span>
  )
}

function useList<T extends { id: string }>(
  { user, workspaceId }: Context,
  resource: string,
) {
  const [items, setItems] = useState<T[]>([])
  const [cursor, setCursor] = useState<string | null>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)
  const active = useRef<AbortController | null>(null)
  const path = 'workspaces/' + workspaceId + '/' + resource
  useEffect(() => {
    const ctrl = new AbortController()
    void api<ListResult<T>>(user, path, ctrl.signal)
      .then((page) => {
        if (!ctrl.signal.aborted) {
          setItems(page.items)
          setCursor(page.next_cursor)
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError('Unable to load activity.')
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setBusy(false)
      })
    return () => {
      ctrl.abort()
      active.current?.abort()
    }
  }, [path, user])
  async function more() {
    setBusy(true)
    setError('')
    active.current = new AbortController()
    try {
      const page = await api<ListResult<T>>(
        user,
        path + (cursor ? '?cursor=' + cursor : ''),
        active.current.signal,
      )
      setItems((old) => [...old, ...page.items])
      setCursor(page.next_cursor)
    } catch {
      setError('Unable to load activity.')
    } finally {
      setBusy(false)
    }
  }
  const footer = (
    <>
      {error && <p role="alert">{error}</p>}
      {busy ? (
        <Loading label="Loading…" />
      ) : cursor || error ? (
        <button className="button button-outline" onClick={() => void more()}>
          {error ? 'Retry' : 'Load more'}
        </button>
      ) : null}
    </>
  )
  return {
    items,
    setItems,
    footer,
    loaded: cursor !== undefined,
    hasMore: !!cursor,
  }
}

export function Posts(props: Context) {
  const [params] = useSearchParams()
  const view = params.get('view') ?? 'all'
  const { items, setItems, loaded, hasMore, footer } = useList<Post>(
    props,
    'posts',
  )
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState('')
  async function remove(post: Post) {
    if (!window.confirm('Delete this draft? This cannot be undone.')) return
    setRemoving(post.id)
    setError('')
    const base = 'workspaces/' + props.workspaceId
    try {
      await api(
        props.user,
        base + '/posts/' + post.id + '?revision=' + post.revision,
        new AbortController().signal,
        'DELETE',
      )
      setItems((old) => old.filter((p) => p.id !== post.id))
      if (post.media_ids[0])
        void api(
          props.user,
          base + '/media/' + post.media_ids[0],
          new AbortController().signal,
          'DELETE',
        ).catch(() => {})
    } catch {
      setError('Unable to delete. Refresh to check the current draft.')
    } finally {
      setRemoving('')
    }
  }
  const visible = items.filter(
    (p) =>
      view === 'all' ||
      p.status === view ||
      (view === 'failed' &&
        ['partially_published', 'unknown'].includes(p.status)),
  )
  return (
    <section className="grid gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">Posts</h1>
        <Link className="button button-primary" to="/compose">
          Create post
        </Link>
      </header>
      <nav
        aria-label="Post filters"
        className="flex flex-wrap items-center gap-2"
      >
        {Object.entries({
          all: 'All',
          draft: 'Drafts',
          published: 'Published',
          failed: 'Needs attention',
        }).map(([key, label]) => (
          <Link
            key={key}
            aria-current={view === key ? 'page' : undefined}
            className={
              'button ' + (view === key ? 'button-secondary' : 'button-ghost')
            }
            to={'/posts?view=' + key}
          >
            {label}
          </Link>
        ))}
        <Link className="ml-auto text-sm underline" to="/publications">
          Publication history
        </Link>
      </nav>
      {error && <p role="alert">{error}</p>}
      {loaded && !visible.length && (
        <EmptyState icon={Files} title="No posts in this view">
          {hasMore
            ? 'Load more posts to see older matches.'
            : 'Try another filter or start a new post.'}
        </EmptyState>
      )}
      {!!visible.length && (
        <ul className="card divide-y divide-border">
          {visible.map((post) => (
            <li
              key={post.id}
              className="flex flex-wrap items-center justify-between gap-4 p-5"
            >
              <div className="min-w-0 flex-1 basis-60">
                <div className="flex items-center gap-2">
                  <Status value={post.status} />
                  {post.account_ids.some((id) =>
                    id.startsWith('facebook_mock_'),
                  ) && <span className="badge badge-info">Demo</span>}
                </div>
                <p className="my-2 line-clamp-2 break-words font-medium">
                  {describe(post)}
                </p>
                <small className="text-neutral-foreground">
                  {new Date(post.updated_at).toLocaleString()} ·{' '}
                  {post.account_ids.length}{' '}
                  {post.account_ids.length === 1 ? 'Page' : 'Pages'}
                </small>
              </div>
              {post.status === 'draft' ? (
                <div className="flex gap-2">
                  <Link
                    to={'/compose/' + post.id}
                    className="button button-outline"
                  >
                    Edit draft
                  </Link>
                  <button
                    disabled={!!removing}
                    className="button button-ghost"
                    onClick={() => void remove(post)}
                  >
                    Delete
                  </button>
                </div>
              ) : (
                <Link
                  className="button button-outline"
                  to={'/posts/' + post.id}
                >
                  View results
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      {footer}
    </section>
  )
}

function Outcome({ item }: { item: Publication }) {
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <strong className="break-all">{item.account_name}</strong>
        <Status value={item.status} />
        {item.mode === 'mock' && <span className="badge badge-info">Demo</span>}
      </div>
      <small className="text-neutral-foreground">
        {new Date(item.updated_at).toLocaleString()}
      </small>
      {item.external_post_id && (
        <small className="break-all">Post ID · {item.external_post_id}</small>
      )}
      {item.error_message && <p className="text-sm">{item.error_message}</p>}
    </div>
  )
}

export function History(props: Context) {
  const { items, loaded, footer } = useList<Publication>(props, 'publications')
  return (
    <section className="grid gap-5">
      <h1 className="text-3xl font-semibold">Publication history</h1>
      {loaded && !items.length && (
        <EmptyState icon={Files} title="No publications yet">
          Your published posts will appear here.
        </EmptyState>
      )}
      {items.map((item) => (
        <article key={item.id} className="card gap-3 p-5">
          <Outcome item={item} />
          <p className="line-clamp-2 break-words">
            {describe(item.content_snapshot)}
          </p>
          <Link className="text-sm underline" to={'/posts/' + item.post_id}>
            View results
          </Link>
        </article>
      ))}
      {footer}
    </section>
  )
}

interface Job {
  retry_at: string | null
  status: string
  started_at: string | null
  completed_at: string | null
  attempt_count: number
}

interface JobEvent {
  id: number
  event: string
  created_at: string
}

function Execution({
  user,
  workspaceId,
  jobId,
  refresh,
  live,
  reload,
}: Context & {
  jobId: string
  refresh: number
  live: boolean
  reload: () => void
}) {
  const [notice, setNotice] = useState('')
  const [details, setDetails] = useState<{ job: Job; events: JobEvent[] }>()
  const [unavailable, setUnavailable] = useState(false)
  useEffect(() => {
    const ctrl = new AbortController()
    const path = 'workspaces/' + workspaceId + '/jobs/' + jobId
    void Promise.all([
      api<Job>(user, path, ctrl.signal),
      api<JobEvent[]>(user, path + '/history', ctrl.signal),
    ])
      .then(([job, events]) => {
        if (ctrl.signal.aborted) return
        setDetails({ job, events })
        setUnavailable(false)
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setUnavailable(true)
      })
    return () => ctrl.abort()
  }, [user, workspaceId, jobId, refresh])
  if (unavailable)
    return (
      <p className="mt-3 text-sm">
        Post activity unavailable. Refresh to check again.
      </p>
    )
  if (!details) return null
  const { job, events } = details
  async function review() {
    const external_post_id =
      job.status === 'unknown'
        ? window.prompt(
            'Enter the confirmed Facebook post ID (pageID_postID) after checking the Page.',
          )
        : null
    if (job.status === 'unknown' && !external_post_id) return
    if (
      !window.confirm(
        external_post_id
          ? 'Confirm that this Facebook post is the intended publication?'
          : 'Retry this failed publication? This can create a real post on a connected Page.',
      )
    )
      return
    try {
      await api(
        user,
        'workspaces/' + workspaceId + '/jobs/' + jobId + '/review',
        new AbortController().signal,
        'POST',
        { attempt: job.attempt_count, external_post_id },
      )
      setNotice('')
      reload()
    } catch {
      setNotice('Could not verify the change. Refresh and check the Page.')
    }
  }
  return (
    <details className="mt-4 border-t border-border pt-3 text-sm">
      <summary className="cursor-pointer font-medium text-primary">
        {job.status === 'failed' || job.status === 'unknown'
          ? 'Review post and next steps'
          : 'Post activity'}
      </summary>
      {job.retry_at && (
        <p>Next attempt · {new Date(job.retry_at).toLocaleString()}</p>
      )}
      {(job.status === 'failed' || (live && job.status === 'unknown')) && (
        <button
          className="button button-outline mt-3"
          onClick={() => void review()}
        >
          {job.status === 'failed'
            ? 'Retry failed post'
            : 'Verify existing Facebook post'}
        </button>
      )}
      {notice && <p role="alert">{notice}</p>}
      <ol className="my-3 grid gap-1">
        {events.map((event) => (
          <li key={event.id} className="flex flex-wrap justify-between gap-2">
            <span className="font-medium">
              {steps[event.event.replace('job.', '')] ?? 'Status updated'}
            </span>
            <time
              className="text-neutral-foreground"
              dateTime={event.created_at}
            >
              {new Date(event.created_at).toLocaleString()}
            </time>
          </li>
        ))}
      </ol>
    </details>
  )
}

export function Results(props: Context) {
  const { postId } = useParams()
  const { state } = useLocation()
  const { workspaceId, user } = props
  const [results, setResults] = useState<Publication[]>()
  const [error, setError] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [paused, setPaused] = useState(false)
  const [version, setVersion] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    let polls = 0
    async function load() {
      try {
        const data = await api<Publication[]>(
          user,
          'workspaces/' + workspaceId + '/posts/' + postId + '/publications',
          ctrl.signal,
        )
        if (ctrl.signal.aborted) return
        setResults(data)
        setError(false)
        setVersion((v) => v + 1)
        const active = data.some(
          (item) =>
            item.job_id && ['pending', 'publishing'].includes(item.status),
        )
        setPaused(active && polls >= 30)
        if (active && polls++ < 30) timer = setTimeout(load, 2000)
      } catch {
        if (!ctrl.signal.aborted) setError(true)
      }
    }
    void load()
    return () => {
      ctrl.abort()
      clearTimeout(timer)
    }
  }, [user, workspaceId, postId, refresh])
  const draft = results?.[0]?.content_snapshot
  return (
    <section className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">Publication results</h1>
        <Link className="button button-outline" to="/posts">
          All posts
        </Link>
      </div>
      {state?.warn && (
        <p role="alert">
          The publish request could not be confirmed. Check each Page before
          trying again.
        </p>
      )}
      {error ? (
        <p role="alert">Unable to load publication results.</p>
      ) : !results ? (
        <Loading label="Loading…" />
      ) : !results.length ? (
        <p>
          No publication recorded.{' '}
          <Link className="underline" to={'/compose/' + postId}>
            Review draft
          </Link>
        </p>
      ) : null}
      {draft && (
        <article className="card">
          <p className="whitespace-pre-wrap break-words p-5">{draft.content}</p>
          {draft.link_url && <p className="break-all p-5">{draft.link_url}</p>}
          {draft.media_ids[0] && (
            <ImagePreview {...props} image={draft.media_ids[0]} />
          )}
        </article>
      )}
      {results?.map((item) => (
        <article className="card p-5" key={item.id}>
          <Outcome item={item} />
          {item.scheduled_at && (
            <Link
              className="mt-3 block text-sm underline"
              to={
                '/calendar?month=' +
                localInput(new Date(item.scheduled_at)).slice(0, 7)
              }
            >
              Scheduled for {new Date(item.scheduled_at).toLocaleString()} ·
              Manage in calendar
            </Link>
          )}
          {item.job_id && (
            <Execution
              {...props}
              jobId={item.job_id}
              refresh={version}
              live={item.mode === 'live'}
              reload={() => setRefresh((n) => n + 1)}
            />
          )}
        </article>
      ))}
      {paused && (
        <p role="status">
          Still waiting for confirmation. Refresh to check progress before
          posting again.
        </p>
      )}
      <button
        className="button button-outline justify-self-start"
        onClick={() => setRefresh((n) => n + 1)}
      >
        Refresh results
      </button>
    </section>
  )
}

export function Overview(props: Context & { name: string }) {
  const { items, loaded, footer } = useList<Post>(props, 'posts')
  return (
    <section className="grid gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-2 text-sm text-neutral-foreground">
            Workspace overview
          </p>
          <h1 className="break-words text-3xl font-semibold tracking-tight">
            {props.name}
          </h1>
        </div>
        <Link className="button button-primary" to="/compose">
          <Plus size={17} /> Create post
        </Link>
      </header>
      <div className="grid gap-4 md:grid-cols-3">
        {[
          {
            title: 'Drafts',
            hint: 'Pick up where you left off',
            to: '/posts?view=draft',
            Icon: FilePenLine,
          },
          {
            title: 'Calendar',
            hint: 'Plan upcoming posts',
            to: '/calendar',
            Icon: CalendarDays,
          },
          {
            title: 'Accounts',
            hint: 'Manage connected Pages',
            to: '/accounts',
            Icon: Link2,
          },
        ].map(({ title, hint, to, Icon }) => (
          <Link
            key={to}
            to={to}
            className="card group gap-3 p-5 transition-colors hover:border-primary!"
          >
            <div className="flex items-center justify-between">
              <span className="grid size-10 place-items-center rounded-xl bg-primary-tint text-primary">
                <Icon size={20} />
              </span>
              <ArrowUpRight
                className="text-neutral-foreground group-hover:text-primary"
                size={18}
              />
            </div>
            <div>
              <h2 className="text-lg! font-semibold!">{title}</h2>
              <p className="mt-1 text-sm text-neutral-foreground">{hint}</p>
            </div>
          </Link>
        ))}
      </div>
      <div className="card">
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <h2 className="text-xl! font-semibold">Recent posts</h2>
          <Link className="text-sm underline" to="/posts">
            View all posts
          </Link>
        </div>
        {!loaded ? (
          <div className="p-5">{footer}</div>
        ) : items.length === 0 ? (
          <EmptyState icon={Files} title="Your first draft starts here">
            Write a post now and connect a Page when you’re ready to publish.
            <div className="mt-4">
              <Link className="button button-outline" to="/compose">
                Create a draft
              </Link>
            </div>
          </EmptyState>
        ) : (
          items.slice(0, 5).map((post) => (
            <Link
              key={post.id}
              className="flex flex-wrap items-center justify-between gap-4 border-t border-border p-5 hover:bg-background"
              to={(post.status === 'draft' ? '/compose/' : '/posts/') + post.id}
            >
              <div className="min-w-0 flex-1 basis-48">
                <p className="line-clamp-1 break-words font-medium">
                  {describe(post)}
                </p>
                <small className="text-neutral-foreground">
                  {new Date(post.updated_at).toLocaleString()} ·{' '}
                  {post.account_ids.length}{' '}
                  {post.account_ids.length === 1 ? 'Page' : 'Pages'}
                </small>
              </div>
              <div className="flex items-center gap-2">
                <Status value={post.status} />
                {post.account_ids.some((id) =>
                  id.startsWith('facebook_mock_'),
                ) && <span className="badge badge-info">Demo</span>}
              </div>
            </Link>
          ))
        )}
      </div>
    </section>
  )
}

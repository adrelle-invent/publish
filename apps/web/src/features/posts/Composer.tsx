import { Loading } from '../../States'
import { futureTime, zone } from './schedule'
import { useEffect, useState, useRef } from 'react'
import { Link, useBlocker, useNavigate, useParams } from 'react-router'
import { api, ApiError } from '../../lib/api'
import { ImagePreview } from './ImagePreview'
import {
  canPublish,
  type AccountList,
  type Context,
  type Post,
  type Draft,
} from './types'

export function Composer(props: Context) {
  const { postId } = useParams()
  const { user, workspaceId } = props
  const [post, setPost] = useState<Post>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!postId) return
    const ctrl = new AbortController()
    void api<Post>(
      user,
      'workspaces/' + workspaceId + '/posts/' + postId,
      ctrl.signal,
    )
      .then((draft) => {
        if (!ctrl.signal.aborted) setPost(draft)
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true)
      })
    return () => ctrl.abort()
  }, [user, workspaceId, postId])
  if (failed)
    return (
      <p role="alert">
        Could not load this draft.{' '}
        <Link className="underline" to="/posts">
          Back to posts
        </Link>
      </p>
    )
  if (postId && post?.id !== postId)
    return <Loading label="Loading composer…" />
  if (post && post.status !== 'draft')
    return <Link to={'/posts/' + postId}>View publication results</Link>
  return <Editor {...props} key={postId} post={post} />
}

function Editor({ user, workspaceId, post }: Context & { post?: Post }) {
  const navigate = useNavigate()
  const base = 'workspaces/' + workspaceId
  const [targets, setTargets] = useState<AccountList | null>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    void api<AccountList>(user, base + '/accounts', ctrl.signal)
      .then((pages) => {
        if (!ctrl.signal.aborted) setTargets(pages)
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setTargets(null)
      })
    return () => ctrl.abort()
  }, [user, base, attempt])
  const [text, setText] = useState(post?.content ?? '')
  const [link, setLink] = useState(post?.link_url ?? '')
  const [showLink, setShowLink] = useState(!!post?.link_url)
  const [image, setImage] = useState<string | File | undefined>(
    post?.media_ids[0],
  )
  const [selected, setSelected] = useState(post?.account_ids ?? [])
  const [error, setError] = useState('')
  const [when, setWhen] = useState('')
  const [later, setLater] = useState(false)
  const [busy, setBusy] = useState('')
  const controller = useRef<AbortController | null>(null)
  const leaving = useRef(false)
  const modified =
    text !== (post?.content ?? '') ||
    link !== (post?.link_url ?? '') ||
    image !== post?.media_ids[0] ||
    selected.join() !== (post?.account_ids ?? []).join()
  const blocker = useBlocker(() => !leaving.current && (modified || !!busy))
  useEffect(() => {
    if (blocker.state === 'blocked') {
      if (!busy && window.confirm('Discard unsaved changes?')) blocker.proceed()
      else blocker.reset()
    }
  }, [blocker, busy])
  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      if (modified || busy) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [modified, busy])
  useEffect(() => () => controller.current?.abort(), [])
  const options =
    !targets || targets.publishing_enabled === false
      ? []
      : targets.accounts.filter(canPublish)
  const chosen = options.filter((a) => selected.includes(a.id))
  const preview = chosen[0]?.name ?? 'Your Facebook Page'
  const valid =
    chosen.length > 0 &&
    chosen.length === selected.length &&
    !!(text.trim() || image || link.trim())
  async function save(publish: boolean) {
    if (busy || (publish && !valid)) return
    setError('')
    const scheduled_at = publish && later ? futureTime(when) : null
    if (publish && later && !scheduled_at)
      return setError('Choose a valid future date and time.')
    if (link && !/^https?:\/\//i.test(link))
      return setError('Enter a full http or https link.')
    if (
      publish &&
      !window.confirm(
        (scheduled_at
          ? (targets?.mode === 'mock' ? 'Schedule demo' : 'Schedule post') +
            ' for ' +
            new Date(scheduled_at).toLocaleString() +
            ' ' +
            zone
          : targets?.mode === 'mock'
            ? 'Simulate publishing'
            : 'Publish now') +
          ' to ' +
          chosen.map((a) => a.name).join(', ') +
          '?',
      )
    )
      return
    controller.current = new AbortController()
    const signal = controller.current.signal
    let saved = post
    let submitting = false
    let uploaded = ''
    try {
      setBusy('Saving…')
      if (image instanceof File) {
        const form = new FormData()
        form.set('file', image)
        uploaded = (
          await api<{ id: string }>(user, base + '/media', signal, 'POST', form)
        ).id
      }
      const data: Draft = {
        content: text,
        link_url: link.trim() || null,
        account_ids: selected,
        media_ids: image ? [typeof image === 'string' ? image : uploaded] : [],
      }
      if (!post || modified)
        saved = await api<Post>(
          user,
          base + '/posts' + (post ? '/' + post.id : ''),
          signal,
          post ? 'PATCH' : 'POST',
          { ...data, revision: post?.revision },
        )
      if (!saved) return
      const old = post?.media_ids[0]
      if (old && old !== data.media_ids[0])
        void api(
          user,
          base + '/media/' + old,
          new AbortController().signal,
          'DELETE',
        ).catch(() => {})
      if (publish) {
        submitting = true
        setBusy(scheduled_at ? 'Scheduling…' : 'Publishing…')
        await api(
          user,
          base + '/posts/' + saved.id + '/publish',
          signal,
          'POST',
          { revision: saved.revision, scheduled_at },
        )
      }
      leaving.current = true
      navigate(
        scheduled_at
          ? '/calendar?month=' + when.slice(0, 7)
          : publish
            ? '/posts/' + saved.id
            : '/posts?view=draft',
        {
          replace: true,
        },
      )
    } catch (e) {
      if (signal.aborted) return
      if (submitting && saved) {
        leaving.current = true
        navigate('/posts/' + saved.id, { replace: true, state: { warn: true } })
        return
      }
      if (uploaded)
        void api(
          user,
          base + '/media/' + uploaded,
          new AbortController().signal,
          'DELETE',
        ).catch(() => {})
      setError(
        e instanceof ApiError && e.status === 409
          ? 'Draft changed. Reload before editing.'
          : e instanceof ApiError && [413, 422].includes(e.status)
            ? 'Check the Page selection, link or image format and size.'
            : 'Could not save. Check your connection and try again.',
      )
    } finally {
      setBusy('')
    }
  }
  return (
    <>
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">
          {post ? 'Edit draft' : 'Create post'}
        </h1>
        <Link className="button button-outline" to="/posts">
          Cancel
        </Link>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[1.25fr_1fr]">
        <fieldset disabled={!!busy} className="card min-w-0 gap-6 p-5 sm:p-6">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg! font-semibold">Publish to</h2>
              <Link to="/accounts" className="text-sm underline">
                Manage Pages
              </Link>
            </div>
            {targets?.mode === 'mock' && (
              <p className="mb-3 text-sm text-neutral-foreground">
                Demo mode · No posts will be sent to Facebook.
              </p>
            )}
            {targets === undefined ? (
              <p role="status">Loading Pages…</p>
            ) : targets === null ? (
              <p role="status" className="text-sm">
                Facebook Pages are unavailable. You can still save a draft.{' '}
                <button
                  type="button"
                  className="underline"
                  onClick={() => {
                    setTargets(undefined)
                    setAttempt((n) => n + 1)
                  }}
                >
                  Retry
                </button>
              </p>
            ) : targets.publishing_enabled === false ? (
              <p>Publishing is disabled. You can still save drafts.</p>
            ) : (
              options.length === 0 && (
                <p className="text-sm">
                  Connect a Page with publishing access to publish. You can
                  still save a draft.
                </p>
              )
            )}
            <div className="grid gap-2">
              {options.map((a) => (
                <label
                  key={a.id}
                  className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3 has-checked:border-primary has-checked:bg-primary-tint"
                >
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={selected.includes(a.id)}
                    disabled={!selected.includes(a.id) && selected.length >= 5}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...selected, a.id]
                          : selected.filter((id) => id !== a.id),
                      )
                    }
                  />
                  <span className="break-all text-sm font-medium">
                    {a.name}
                  </span>
                </label>
              ))}
            </div>
            {targets &&
              targets.publishing_enabled !== false &&
              chosen.length !== selected.length && (
                <button
                  className="button button-outline mt-3"
                  onClick={() => setSelected(chosen.map((a) => a.id))}
                >
                  Remove unavailable Pages
                </button>
              )}
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="message">
              Post content
            </label>
            <textarea
              id="message"
              className="form-textarea min-h-44 resize-y"
              maxLength={60000}
              placeholder="What would you like to share?"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <small className="text-right text-neutral-foreground">
              {text.length.toLocaleString()} / 60,000
            </small>
          </div>
          {showLink && (
            <div className="form-group">
              <label htmlFor="link" className="form-label">
                Link URL
              </label>
              <input
                id="link"
                type="url"
                className="form-input"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://example.com"
              />
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            {!showLink && !image && (
              <label className="button button-outline has-focus-visible:ring-2">
                Add image
                <input
                  type="file"
                  className="sr-only"
                  accept="image/jpeg,image/png"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (!file) return
                    if (
                      file.size > 8 * 1024 * 1024 ||
                      !['image/jpeg', 'image/png'].includes(file.type)
                    )
                      return setError('Choose a JPEG or PNG up to 8 MiB.')
                    setError('')
                    setImage(file)
                  }}
                />
              </label>
            )}
            {image ? (
              <button
                className="button button-outline"
                onClick={() => setImage(undefined)}
              >
                Remove image
              </button>
            ) : (
              <button
                className="button button-outline"
                onClick={() => {
                  setLink('')
                  setShowLink(!showLink)
                }}
              >
                {showLink ? 'Remove link' : 'Add link'}
              </button>
            )}
          </div>
          <div className="grid gap-3">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!options.length}
                checked={later}
                onChange={(e) => setLater(e.target.checked)}
              />{' '}
              Schedule for later
            </label>
            {later && (
              <label className="grid gap-2 text-sm">
                Publish date and time · {zone}
                <input
                  className="input w-full min-w-0"
                  type="datetime-local"
                  value={when}
                  onChange={(e) => setWhen(e.target.value)}
                />
                <small>Saving a draft leaves it unscheduled.</small>
              </label>
            )}
          </div>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-5">
            <button
              className="button button-outline"
              onClick={() => void save(false)}
            >
              Save draft
            </button>
            <button
              className="button button-primary"
              disabled={!valid}
              onClick={() => void save(true)}
            >
              {busy || (later ? 'Schedule post' : 'Publish now')}
            </button>
          </div>
        </fieldset>
        <aside className="grid min-w-0 gap-3">
          <h2 className="text-lg! font-semibold">Facebook preview</h2>
          <article className="card">
            <header className="flex items-center gap-3 p-5">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-tint font-semibold text-primary">
                {preview[0]}
              </span>
              <div className="min-w-0">
                <strong className="block break-all">{preview}</strong>
                <small className="text-neutral-foreground">Facebook Page</small>
              </div>
            </header>
            <p className="max-h-96 overflow-auto whitespace-pre-wrap break-words px-5 pb-5">
              {text || (!image && !link ? 'Your post will appear here.' : '')}
            </p>
            {link && (
              <p className="break-all border-t border-border bg-background p-5 text-sm">
                {link}
              </p>
            )}
            {image && (
              <ImagePreview
                user={user}
                workspaceId={workspaceId}
                image={image}
              />
            )}
          </article>
          <p className="text-sm text-neutral-foreground">
            {chosen.length} of 5 Pages selected
          </p>
        </aside>
      </div>
    </>
  )
}

import { CalendarClock } from 'lucide-react'
import { EmptyState, Loading } from '../../States'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api, ApiError } from '../../lib/api'
import { describe, type Context, type Draft } from './types'
import { localInput, futureTime, zone } from './schedule'

interface Entry {
  post_id: string
  scheduled_at: string
  generation: number
  mode: string
  draft: Draft
}

export function Calendar({ user, workspaceId }: Context) {
  const [params, setParams] = useSearchParams()
  const [today] = useState(() => new Date())
  const month = params.get('month') ?? ''
  const start = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month)
    ? new Date(month + '-01T00:00')
    : new Date(today.getFullYear(), today.getMonth(), 1)
  const first = (offset: number) =>
    new Date(start.getFullYear(), start.getMonth() + offset, 1)
  const [day, setDay] = useState<number>()
  const [entries, setEntries] = useState<Entry[]>()
  const [refresh, setRefresh] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const base = 'workspaces/' + workspaceId
  const path =
    base +
    '/calendar?' +
    new URLSearchParams({
      start: start.toISOString(),
      end: first(1).toISOString(),
    })
  useEffect(() => {
    const ctrl = new AbortController()
    void api<Entry[]>(user, path, ctrl.signal)
      .then((data) => {
        if (!ctrl.signal.aborted) setEntries(data)
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError('Unable to load scheduled posts.')
      })
    return () => ctrl.abort()
  }, [user, path, refresh])
  function move(date: Date) {
    setEntries(undefined)
    setDay(undefined)
    setParams({ month: localInput(date).slice(0, 7) })
    setRefresh((n) => n + 1)
  }
  async function change(entry: Entry, value?: string) {
    if (busy) return
    const scheduled_at = value === undefined ? null : futureTime(value)
    if (value !== undefined && !scheduled_at)
      return setError('Choose a valid future date and time.')
    if (
      !scheduled_at &&
      !window.confirm('Cancel this post for all selected Pages?')
    )
      return
    setBusy(true)
    setError('')
    try {
      const path = base + '/posts/' + entry.post_id
      const generation = entry.generation
      await api(
        user,
        path + (scheduled_at ? '/schedule' : '/cancel'),
        new AbortController().signal,
        scheduled_at ? 'PATCH' : 'POST',
        scheduled_at ? { generation, scheduled_at } : { generation },
      )
      move(scheduled_at ? new Date(scheduled_at) : start)
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 409
          ? 'Schedule changed or publishing already started. Review the latest schedule.'
          : 'Could not confirm the update. Refresh to check.',
      )
      setRefresh((n) => n + 1)
    } finally {
      setBusy(false)
    }
  }
  const days = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate()
  const onDay = (item: Entry) => new Date(item.scheduled_at).getDate()
  const shown = entries?.filter((e) => !day || onDay(e) === day)
  return (
    <section className="grid gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">Publishing calendar</h1>
        <Link className="button button-primary" to="/compose">
          Create post
        </Link>
      </header>
      <div className="card gap-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl! font-semibold">
            {start.toLocaleDateString(undefined, {
              month: 'long',
              year: 'numeric',
            })}
          </h2>
          <div className="flex gap-2">
            <button
              className="button button-outline"
              disabled={busy}
              aria-label="Previous month"
              onClick={() => move(first(-1))}
            >
              ←
            </button>
            <button
              className="button button-outline"
              disabled={busy}
              onClick={() => move(new Date())}
            >
              Today
            </button>
            <button
              className="button button-outline"
              disabled={busy}
              aria-label="Next month"
              onClick={() => move(first(1))}
            >
              →
            </button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-sm">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <span className="py-1 text-neutral-foreground" key={d}>
              {d}
            </span>
          ))}
          {Array.from({ length: days }, (_, i) => {
            const n = i + 1
            const count = entries?.filter((e) => onDay(e) === n).length
            return (
              <button
                key={n}
                style={
                  i === 0 ? { gridColumnStart: start.getDay() + 1 } : undefined
                }
                className={
                  'grid min-h-14 place-items-center rounded-lg border border-border py-1 hover:bg-background ' +
                  (day === n ? 'ring-2 ring-primary' : '')
                }
                aria-pressed={day === n}
                onClick={() => setDay(day === n ? undefined : n)}
              >
                {n}
                {!!count && <span className="badge badge-info">{count}</span>}
              </button>
            )
          })}
        </div>
        <small>Scheduled posts · {zone}</small>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl! font-semibold">
          {day
            ? new Date(
                start.getFullYear(),
                start.getMonth(),
                day,
              ).toLocaleDateString()
            : 'This month'}
        </h2>
        <button
          disabled={busy}
          className="button button-outline"
          onClick={() => {
            setError('')
            move(start)
          }}
        >
          Refresh month
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!entries && !error && <Loading label="Loading calendar…" />}
      {shown?.length === 0 && (
        <EmptyState icon={CalendarClock} title="No scheduled posts">
          Posts scheduled for these dates will appear here.
        </EmptyState>
      )}
      {shown?.map((entry) => (
        <article
          key={entry.post_id + entry.generation}
          className="card min-w-0 gap-3 p-5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <time dateTime={entry.scheduled_at}>
              {new Date(entry.scheduled_at).toLocaleString()}
            </time>
            {entry.mode === 'mock' && (
              <span className="badge badge-info">Demo</span>
            )}
          </div>
          <Link
            className="line-clamp-2 break-words font-semibold underline"
            to={'/posts/' + entry.post_id}
          >
            {describe(entry.draft)}
          </Link>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              void change(
                entry,
                String(new FormData(e.currentTarget).get('time')),
              )
            }}
          >
            <label className="grid min-w-0 gap-1 text-sm">
              New date and time
              <input
                className="input min-w-0 w-full"
                type="datetime-local"
                required
                name="time"
                defaultValue={localInput(new Date(entry.scheduled_at))}
              />
            </label>
            <button className="button button-outline" disabled={busy}>
              Reschedule
            </button>
            <button
              type="button"
              className="button button-ghost"
              disabled={busy}
              onClick={() => void change(entry)}
            >
              Cancel post
            </button>
          </form>
        </article>
      ))}
    </section>
  )
}

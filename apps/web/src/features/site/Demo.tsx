import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { CalendarDays, Check, RotateCcw, TrendingUp } from 'lucide-react'
import { examples, networks } from './content'
import { Network } from './Network'

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const initial = examples.map((entry, i) => ({ ...entry, day: [1, 2, 4, 6][i] }))
export function Demo() {
  const [posts, setPosts] = useState(initial)
  const [selected, setSelected] = useState(0)
  const [params] = useSearchParams()
  const [draft, setDraft] = useState(() => ({
    ...initial[0],
    channel:
      networks.find((n) => n === params.get('channel')) ?? initial[0].channel,
  }))
  const [notice, setNotice] = useState('')
  function choose(index: number) {
    setSelected(index)
    setDraft(posts[index])
    setNotice('')
  }
  function save() {
    setPosts(posts.map((post, i) => (i === selected ? draft : post)))
    setNotice(
      'Scheduled for ' +
        days[draft.day] +
        ' at ' +
        draft.time +
        ' in your demo calendar.',
    )
  }
  return (
    <div className="site-width py-12">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-2 text-sm font-semibold text-primary">
            Interactive demo
          </p>
          <h1 className="text-4xl!">Plan a week with Studio Nomad</h1>
          <p className="mt-3 text-neutral-foreground">
            Try a sample post. Nothing is published or saved after you leave.
          </p>
        </div>
        <Link to="/home#engineering" className="button button-outline">
          View architecture
        </Link>
      </div>
      <section className="card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg!">
            <CalendarDays size={20} />
            Content calendar
          </h2>
          <button
            className="button button-ghost"
            onClick={() => {
              setPosts(initial)
              setSelected(0)
              setDraft(initial[0])
              setNotice('Demo reset.')
            }}
          >
            <RotateCcw size={16} />
            Reset demo
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 sm:gap-3">
          {days.map((day, index) => (
            <div
              key={day}
              className="grid content-start gap-2 rounded-lg bg-background p-1 text-center text-xs font-medium sm:p-2"
            >
              {day}
              {posts.map(
                (post, i) =>
                  post.day === index && (
                    <button
                      key={post.photo}
                      aria-pressed={selected === i}
                      aria-label={'Edit ' + post.place}
                      onClick={() => choose(i)}
                      className="relative cursor-pointer overflow-hidden rounded-lg bg-card text-xs aria-pressed:ring-2 aria-pressed:ring-primary"
                    >
                      <img
                        src={post.photo}
                        className="aspect-square w-full object-cover sm:aspect-video"
                        alt={post.alt}
                      />
                      <span className="flex items-center justify-center gap-1 py-2">
                        <Network size={15} name={post.channel} />
                        <span className="hidden sm:inline">{post.time}</span>
                      </span>
                    </button>
                  ),
              )}
            </div>
          ))}
        </div>
      </section>
      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <form
          className="card gap-5 p-6"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <h2 className="text-xl!">Edit post</h2>
          <label className="grid gap-2 text-sm font-medium">
            Channel
            <select
              className="form-input"
              value={draft.channel}
              onChange={(e) => {
                setDraft({ ...draft, channel: e.target.value })
                setNotice('')
              }}
            >
              {networks.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-2 text-sm font-medium">
            Caption
            <textarea
              className="form-input min-h-24 resize-y"
              required
              maxLength={500}
              value={draft.caption}
              onChange={(e) => {
                setDraft({ ...draft, caption: e.target.value })
                setNotice('')
              }}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid min-w-0 gap-2 text-sm font-medium">
              Day
              <select
                className="form-input"
                value={draft.day}
                onChange={(e) => {
                  setDraft({ ...draft, day: Number(e.target.value) })
                  setNotice('')
                }}
              >
                {days.map((day, i) => (
                  <option key={day} value={i}>
                    {day}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid min-w-0 gap-2 text-sm font-medium">
              Time
              <input
                required
                type="time"
                className="form-input"
                value={draft.time}
                onChange={(e) => {
                  setDraft({ ...draft, time: e.target.value })
                  setNotice('')
                }}
              />
            </label>
          </div>
          <button
            className="button button-primary button-lg"
            disabled={!draft.caption.trim()}
          >
            Schedule demo post
          </button>
          {notice && (
            <p role="status" className="flex gap-2 text-sm">
              <Check size={18} />
              {notice}
            </p>
          )}
        </form>
        <article className="card gap-4 p-6">
          <h2 className="flex items-center gap-2 text-xl!">
            <Network name={draft.channel} />
            Post preview
          </h2>
          <img
            className="h-54 w-full rounded-xl object-cover"
            alt={draft.alt}
            src={draft.photo}
          />
          <p className="break-words whitespace-pre-wrap">{draft.caption}</p>
          <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <TrendingUp className="text-primary" />
            <span className="text-sm">Sample reach</span>
            <strong className="text-2xl">{draft.reach}</strong>
            <span className="text-sm text-emerald-600">+{draft.growth}</span>
          </div>
        </article>
      </div>
    </div>
  )
}

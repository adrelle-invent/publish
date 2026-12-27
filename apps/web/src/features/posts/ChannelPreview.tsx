import {
  Bookmark,
  Heart,
  MessageCircle,
  Send,
  ThumbsUp,
  Repeat2,
  ImageIcon,
  Play,
  Globe2,
  Share2,
} from 'lucide-react'
import { Network } from '../site/Network'
import { networks } from '../site/links'
import { ImagePreview } from './ImagePreview'
import { formats, type Channel } from './channelLimits'
import type { Context } from './types'

export function ChannelPreview({
  channel,
  change,
  text,
  link,
  count,
  image,
  page,
  user,
  workspaceId,
}: Context & {
  channel: Channel
  change: (network: Channel) => void
  text: string
  link: string
  count: number
  image?: string | File
  page?: string
}) {
  const { limit, label } = formats[channel]
  const over = count > limit
  const name =
    (channel === 'Facebook' && page) || user.displayName || 'Your profile'
  const video = channel === 'TikTok' || channel === 'YouTube'
  const pin = channel === 'Pinterest'
  const visual = pin || video || channel === 'Instagram'
  const likes =
    channel === 'Facebook' || channel === 'LinkedIn' || channel === 'YouTube'
  const note = video
    ? 'Video uploads aren’t supported yet. Preview the description here.'
    : visual && !image
      ? 'Add an image to see the layout.'
      : null
  const caption = (
    <div className="max-h-60 overflow-auto whitespace-pre-wrap break-words px-4 text-sm leading-6">
      {text || (
        <span className="text-neutral-foreground">
          Your {label.toLowerCase()} will appear here.
        </span>
      )}
      {link && <p className="break-all text-primary">{link}</p>}
    </div>
  )
  return (
    <aside
      className="min-w-0 space-y-4 lg:col-start-2 lg:row-span-2 lg:row-start-1"
      aria-label="Post preview"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-base! font-semibold">Live preview</h2>
        <span className="text-xs text-neutral-foreground">
          {channel === 'Facebook' ? label : 'Preview only'}
        </span>
      </div>
      <div
        role="group"
        aria-label="Preview platform"
        className="grid grid-cols-7 gap-1 rounded-xl border border-border bg-card p-1.5"
      >
        {networks.map((n) => (
          <button
            key={n}
            type="button"
            title={n}
            aria-label={n}
            aria-pressed={channel === n}
            onClick={() => change(n)}
            className="grid h-10 cursor-pointer place-items-center rounded-lg hover:bg-card-nested aria-pressed:bg-primary-tint aria-pressed:ring-1 aria-pressed:ring-primary"
          >
            <Network name={n} size={20} />
          </button>
        ))}
      </div>
      <article className="card gap-4 py-4">
        <header className="flex items-center gap-3 px-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-tint text-base font-bold uppercase text-primary">
            {name[0]}
          </span>
          <div className="min-w-0 flex-1">
            <strong className="block truncate text-sm">{name}</strong>
            <span className="flex items-center gap-1 text-xs text-neutral-foreground">
              {channel} {channel === 'Facebook' && <Globe2 size={12} />}
            </span>
          </div>
          <Network name={channel} size={20} />
        </header>
        {!visual && caption}
        {(image || visual) && (
          <div
            className={`relative grid place-items-center overflow-hidden bg-card-nested text-neutral-foreground ${channel === 'TikTok' ? 'aspect-[9/16] w-44 self-center rounded-xl' : pin ? 'aspect-[2/3] w-48 self-center rounded-2xl' : channel === 'YouTube' ? 'aspect-video' : channel === 'Instagram' ? 'aspect-square max-h-80' : 'min-h-24'}`}
          >
            {image && (
              <ImagePreview
                user={user}
                workspaceId={workspaceId}
                image={image}
                crop={visual}
              />
            )}
            {video ? (
              <span
                aria-hidden="true"
                className="absolute grid size-12 place-items-center rounded-full bg-black/60 text-white"
              >
                <Play size={22} />
              </span>
            ) : (
              !image && <ImageIcon size={32} />
            )}
          </div>
        )}
        {visual && caption}
        <div
          aria-hidden="true"
          className="mx-4 flex items-center gap-5 border-t border-border pt-3 text-neutral-foreground"
        >
          {pin ? (
            <span className="rounded-full bg-danger px-4 py-1.5 text-xs font-semibold text-white">
              Save
            </span>
          ) : likes ? (
            <ThumbsUp size={18} />
          ) : (
            <Heart size={18} />
          )}
          <MessageCircle size={18} />
          {channel === 'X' ? (
            <Repeat2 size={18} />
          ) : channel === 'Instagram' ? (
            <Send size={18} />
          ) : (
            <Share2 size={18} />
          )}
          <Bookmark size={18} className="ml-auto" />
        </div>
      </article>
      <div className="space-y-2 text-xs">
        <div className="flex flex-wrap justify-between gap-1 font-medium">
          <span>
            {channel} · {label}
          </span>
          <span className={over ? 'text-danger' : 'text-neutral-foreground'}>
            {channel === 'X' ? '≈ ' : ''}
            {count.toLocaleString('en-US')} / {limit.toLocaleString('en-US')}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-neutral-foreground/15">
          <div
            className={
              'h-full rounded-full ' + (over ? 'bg-danger' : 'bg-primary')
            }
            style={{ width: Math.min(100, (count / limit) * 100) + '%' }}
          />
        </div>
        {over && (
          <p role="status" className="font-medium text-danger">
            {count - limit} over the {channel} limit. Shorten your{' '}
            {label.toLowerCase()} for this format.
          </p>
        )}
        {note && <p className="text-neutral-foreground">{note}</p>}
        {channel === 'X' && (
          <p className="text-neutral-foreground">
            Estimated length for a standard post. Links count as 23 characters.
          </p>
        )}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-medium">
          Platform limits
        </summary>
        <dl className="mt-2 divide-y divide-border">
          {networks.map((n) => (
            <div
              key={n}
              className="flex flex-wrap justify-between gap-1 py-2 text-xs"
            >
              <dt className="flex items-center gap-2">
                <Network name={n} size={14} />
                {n} · {formats[n].label}
              </dt>
              <dd className="tabular-nums">
                {formats[n].limit.toLocaleString('en-US')}
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-xs leading-5 text-neutral-foreground">
          Character limits used for previews. Facebook uses the app’s draft
          limit. X uses an estimated count. Limits may vary by account and post
          type.
        </p>
      </details>
    </aside>
  )
}

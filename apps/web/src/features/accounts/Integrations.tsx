import { useRef, useState } from 'react'
import { ArrowUpRight, X } from 'lucide-react'
import { networks } from '../site/links'
import { Network } from '../site/Network'
import { examples } from '../site/content'
type Channel = (typeof networks)[number]
const formats: Record<Channel, string> = {
  Facebook: 'Pages',
  Instagram: 'Posts and reels',
  LinkedIn: 'Company pages',
  X: 'Posts and threads',
  TikTok: 'Short videos',
  Pinterest: 'Pins and boards',
  YouTube: 'Videos and Shorts',
}
export function Integrations({
  available,
  busy,
  connect,
}: {
  available: boolean
  busy: boolean
  connect: () => void
}) {
  const modal = useRef<HTMLDialogElement>(null)
  const [channel, setChannel] = useState<Channel>('Instagram')
  const sample = examples.find((e) => e.channel === channel) ?? examples[0]
  return (
    <section className="space-y-4">
      <h2 className="text-lg! font-semibold">Integrations</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {networks.map((name) => {
          const enabled = name === 'Facebook' && available
          return (
            <button
              key={name}
              disabled={enabled && busy}
              className="card group cursor-pointer gap-5 p-4 text-left transition-colors hover:border-primary focus-visible:outline-primary"
              onClick={() => {
                if (enabled) return connect()
                setChannel(name)
                modal.current?.showModal()
              }}
            >
              <span className="flex w-full items-center justify-between">
                <Network name={name} size={26} />
                <span
                  className={
                    enabled ? 'badge badge-info' : 'badge badge-neutral'
                  }
                >
                  {enabled
                    ? 'Connect Facebook'
                    : name === 'Facebook'
                      ? 'Unavailable'
                      : 'Preview'}
                </span>
              </span>
              <span className="flex w-full items-center justify-between">
                <span>
                  <strong className="block text-sm">{name}</strong>
                  <span className="text-xs text-neutral-foreground">
                    {formats[name]}
                  </span>
                </span>
                <ArrowUpRight
                  size={16}
                  className="text-neutral-foreground group-hover:text-primary"
                />
              </span>
            </button>
          )
        })}
      </div>
      <dialog
        ref={modal}
        aria-labelledby="channel-title"
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl bg-card p-5 text-foreground shadow-xl backdrop:bg-black/40"
      >
        <div className="flex items-center gap-3">
          <Network name={channel} />
          <h2 id="channel-title" className="text-lg! font-semibold">
            {channel} preview
          </h2>
          <button
            aria-label="Close preview"
            className="button button-ghost button-icon ml-auto"
            onClick={() => modal.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        <p className="my-4 text-sm text-neutral-foreground">
          {channel === 'Facebook'
            ? 'Facebook connections are currently unavailable.'
            : 'This integration is coming soon.'}{' '}
          This sample post stays in Publish.
        </p>
        <article className="card gap-3 pb-4">
          <img
            src={sample.photo}
            alt={sample.alt}
            className="aspect-video w-full object-cover"
          />
          <strong className="px-4 text-sm">Studio Nomad</strong>
          <p className="px-4 text-sm">{sample.caption}</p>
        </article>
      </dialog>
    </section>
  )
}

import { formats, type Channel } from './channelLimits'

export function CaptionEditor({
  channel,
  count,
  text,
  onChange,
  label,
}: {
  channel: Channel
  count: number
  text: string
  onChange: (value: string) => void
  label: string
}) {
  const { limit } = formats[channel]
  return (
    <div className="form-group">
      <label className="form-label" htmlFor="message">
        {label}
      </label>
      <textarea
        id="message"
        className="form-textarea min-h-48 resize-y text-base! leading-6!"
        aria-describedby="caption-count"
        aria-invalid={count > limit}
        placeholder="What would you like to share?"
        value={text}
        onChange={(e) => onChange(e.target.value)}
      />
      <small
        id="caption-count"
        className={
          count > limit
            ? 'text-right text-danger'
            : 'text-right text-neutral-foreground'
        }
      >
        {channel} · {channel === 'X' ? '≈ ' : ''}
        {count.toLocaleString('en-US')} / {limit.toLocaleString('en-US')}
      </small>
    </div>
  )
}

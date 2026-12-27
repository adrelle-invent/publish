import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { User } from 'firebase/auth'
import {
  PanelsTopLeft,
  Clock3,
  ArrowRight,
  UserRound,
  Cable,
  type LucideIcon,
} from 'lucide-react'
import { api } from '../../lib/api'
import { networks } from '../site/links'
import { Network } from '../site/Network'
import { Avatar } from './AccountMenu'

function Section({
  icon: Icon,
  title,
  description,
  tint = 'bg-primary-tint text-primary',
  children,
}: {
  icon: LucideIcon
  title: string
  description: string
  tint?: string
  children: ReactNode
}) {
  return (
    <section className="card shadow-sm">
      <div className="flex items-center gap-3 border-b border-border bg-card-nested px-5 py-4">
        <span className={'icon-box shrink-0 ' + tint}>
          <Icon size={18} />
        </span>
        <div className="space-y-1">
          <h2 className="card-title">{title}</h2>
          <p className="card-description">{description}</p>
        </div>
      </div>
      {children}
    </section>
  )
}

export type Workspace = { id: string; name: string }

export function Settings({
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
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-neutral-foreground">
          Manage your workspace, profile and publishing channels.
        </p>
      </header>
      <Section
        icon={PanelsTopLeft}
        title="Workspace"
        description="Choose the name shown in your sidebar."
      >
        <form
          className="grid gap-5 p-5"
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
          <div className="form-group max-w-lg">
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
              disabled={
                saving || !name.trim() || name.trim() === workspace.name
              }
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            <span role="status" className="text-sm">
              {message}
            </span>
          </div>
        </form>
      </Section>
      <Section
        icon={UserRound}
        title="Profile"
        description="Your sign-in details and local time."
        tint="icon-box-emerald"
      >
        <div className="flex flex-wrap items-center gap-3 p-5">
          <Avatar user={user} />
          <div className="min-w-0 flex-1">
            <p className="break-words text-sm font-semibold">
              {user.displayName || 'Personal account'}
            </p>
            <p className="break-all text-sm text-neutral-foreground">
              {user.email}
            </p>
          </div>
          {user.emailVerified && (
            <span className="badge badge-success">Verified</span>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-5 py-4 text-sm">
          <span className="inline-flex items-center gap-2">
            <Clock3 size={16} />
            Time zone
          </span>
          <span className="text-neutral-foreground">
            {Intl.DateTimeFormat()
              .resolvedOptions()
              .timeZone.replaceAll('_', ' ')}{' '}
            · Device
          </span>
        </div>
      </Section>
      <Section
        icon={Cable}
        title="Integrations"
        description="Manage connected Pages and preview other channels."
        tint="icon-box-amber"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex flex-wrap gap-3">
            {networks.map((name) => (
              <span title={name} key={name}>
                <Network name={name} size={20} />
                <span className="sr-only">{name}</span>
              </span>
            ))}
          </div>
          <Link className="button button-outline button-sm" to="/accounts">
            Manage accounts <ArrowRight size={15} />
          </Link>
        </div>
      </Section>
    </div>
  )
}

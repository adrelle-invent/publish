import { useId, useRef, useState } from 'react'
import {
  ChevronsUpDown,
  CircleHelp,
  Link2,
  LogOut,
  Settings2,
} from 'lucide-react'
import { Link } from 'react-router'
import { signOut, type User } from 'firebase/auth'
import { auth } from '../../lib/firebase'

function Avatar({ user }: { user: User }) {
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-tint text-sm font-semibold uppercase text-primary">
      {(user.displayName || user.email || 'A').slice(0, 1)}
    </span>
  )
}

export function AccountMenu({
  user,
  workspace,
  compact,
  close,
}: {
  user: User
  workspace?: string
  compact: boolean
  close?: () => void
}) {
  const id = useId()
  const popup = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const item =
    'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-card-nested focus-visible:bg-card-nested'
  return (
    <div className={`sidebar-footer ${compact ? 'px-2' : 'px-3'}`}>
      <button
        type="button"
        aria-label="Account menu"
        popoverTarget={id}
        title="Account menu"
        className="flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg text-left hover:bg-card-nested justify-center p-2"
      >
        <Avatar user={user} />
        {!compact && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">
                {user.displayName || user.email || 'Account'}
              </span>
              <span className="block truncate text-xs text-neutral-foreground">
                {workspace || 'My account'}
              </span>
            </span>
            <ChevronsUpDown size={16} className="text-neutral-foreground" />
          </>
        )}
      </button>
      <div
        id={id}
        popover="auto"
        ref={popup}
        className="fixed inset-auto bottom-20 left-3 m-0 max-h-[calc(100dvh-6rem)] w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-card text-foreground shadow-lg"
      >
        <div className="flex items-center gap-3 border-b border-border bg-card-nested p-4">
          <Avatar user={user} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">
              {user.displayName || 'My account'}
            </p>
            <p
              className="truncate text-xs text-neutral-foreground"
              title={user.email ?? undefined}
            >
              {user.email}
            </p>
          </div>
        </div>
        <nav aria-label="Account shortcuts" className="p-1.5">
          <button
            className={item + ' cursor-pointer disabled:opacity-50'}
            disabled={!workspace}
            onClick={() => {
              popup.current?.hidePopover()
              close?.()
              document
                .querySelector<HTMLDialogElement>('#rename-workspace')
                ?.showModal()
            }}
          >
            <Settings2 size={16} className="text-neutral-foreground" />
            Rename workspace
          </button>
          {(
            [
              ['/accounts', 'Integrations', Link2],
              ['/support', 'Help center', CircleHelp],
            ] as const
          ).map(([to, label, Icon]) => (
            <Link
              key={to}
              to={to}
              className={item}
              onClick={() => {
                popup.current?.hidePopover()
                close?.()
              }}
            >
              <Icon size={16} className="text-neutral-foreground" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-border p-1.5">
          <button
            className={item + ' cursor-pointer text-danger'}
            onClick={() => {
              if (auth) void signOut(auth).catch(() => setFailed(true))
            }}
          >
            <LogOut size={16} />
            Sign out
          </button>
          {failed && (
            <p role="alert" className="px-3 pb-2 text-xs">
              Could not sign out. Please try again.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

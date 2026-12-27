import { useEffect, useRef, useState } from 'react'
import type { User } from 'firebase/auth'
import { api } from '../../lib/api'
export type Workspace = { id: string; name: string }

export function RenameWorkspace({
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
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <dialog
      ref={dialog}
      aria-labelledby="rename-title"
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl bg-card text-foreground shadow-lg backdrop:bg-black/40"
      id="rename-workspace"
      onCancel={(e) => {
        if (saving) e.preventDefault()
      }}
      onClose={() => {
        setName(workspace.name)
        setMessage('')
      }}
    >
      <h2 className="px-5 pt-5 text-lg! font-semibold" id="rename-title">
        Rename workspace
      </h2>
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
            dialog.current?.close()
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
        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            className="button button-outline"
            disabled={saving}
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </button>
          <button
            className="button button-primary"
            disabled={saving || !name.trim() || name.trim() === workspace.name}
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
        <span role="status" className="text-sm text-danger empty:hidden">
          {message}
        </span>
      </form>
    </dialog>
  )
}

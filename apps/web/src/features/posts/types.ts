import type { User } from 'firebase/auth'

export interface Context {
  user: User
  workspaceId: string
}
export interface Draft {
  content: string
  account_ids: string[]
  link_url: string | null
  media_ids: string[]
}
export interface Post extends Draft {
  id: string
  revision: number
  status: string
  updated_at: string
  publication_ids: string[]
}
export interface Publication {
  scheduled_at?: string | null
  job_id?: string | null
  id: string
  post_id: string
  account_name: string
  mode: 'mock' | 'live'
  status: string
  external_post_id: string | null
  error_message: string | null
  content_snapshot: Draft
  updated_at: string
}
export interface ListResult<T> {
  items: T[]
  next_cursor: string | null
}
export interface Target {
  id: string
  name: string
  status: string
  capabilities: string[]
}
export interface AccountList {
  publishing_enabled?: boolean
  mode: 'mock' | 'live'
  accounts: Target[]
}
export const canPublish = (target: Target) =>
  target.status === 'connected' &&
  (target.id.startsWith('facebook_mock_') ||
    target.capabilities.includes('publish'))
export const describe = (draft: Draft) =>
  draft.content.trim() ||
  draft.link_url ||
  (draft.media_ids.length ? 'Photo post' : 'Untitled draft')

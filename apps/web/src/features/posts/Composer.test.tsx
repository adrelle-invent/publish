// @vitest-environment jsdom
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { it, expect, vi, afterEach } from 'vitest'
import type { User } from 'firebase/auth'
import { api } from '../../lib/api'
import { Composer } from './Composer'

vi.mock('../../lib/api', () => ({ api: vi.fn() }))
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})
it('requires a target and content, updates the preview and saves a draft', async () => {
  vi.mocked(api)
    .mockResolvedValueOnce({
      mode: 'mock',
      accounts: [
        {
          id: 'facebook_mock_1',
          name: 'Journal',
          status: 'connected',
          capabilities: [],
        },
      ],
    })
    .mockResolvedValueOnce({ id: 'draft' })
  const router = createMemoryRouter([
    { path: '/', element: <Composer user={{} as User} workspaceId="w" /> },
    { path: '/posts', element: <p>Saved</p> },
  ])
  render(<RouterProvider router={router} />)
  const publish = (await screen.findByText('Publish now')) as HTMLButtonElement
  expect(publish.disabled).toBe(true)
  fireEvent.click(screen.getByRole('checkbox', { name: /Journal/ }))
  fireEvent.change(screen.getByLabelText('Post content'), {
    target: { value: 'A new story' },
  })
  expect(screen.getByRole('article').textContent).toContain('A new story')
  expect(publish.disabled).toBe(false)
  fireEvent.click(screen.getByLabelText('Schedule for later'))
  fireEvent.click(screen.getByText('Schedule post'))
  expect(screen.getByRole('alert').textContent).toContain('future')
  expect(api).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByText('Save draft'))
  expect(await screen.findByText('Saved')).toBeTruthy()
  expect(vi.mocked(api).mock.calls[1][4]).toMatchObject({
    content: 'A new story',
    account_ids: ['facebook_mock_1'],
  })
})

it('keeps writing and saving available when Pages cannot load', async () => {
  vi.mocked(api)
    .mockRejectedValueOnce(new Error('Facebook disabled'))
    .mockResolvedValueOnce({ id: 'draft' })
  const router = createMemoryRouter([
    { path: '/', element: <Composer user={{} as User} workspaceId="w" /> },
    { path: '/posts', element: <p>Saved</p> },
  ])
  render(<RouterProvider router={router} />)
  fireEvent.change(screen.getByLabelText('Post content'), {
    target: { value: 'Offline draft' },
  })
  await screen.findByText(/Facebook Pages are unavailable/)
  expect(screen.getByRole('article').textContent).toContain('Offline draft')
  expect((screen.getByText('Publish now') as HTMLButtonElement).disabled).toBe(
    true,
  )
  fireEvent.click(screen.getByText('Save draft'))
  await screen.findByText('Saved')
  expect(vi.mocked(api).mock.calls[1][4]).toMatchObject({
    content: 'Offline draft',
    account_ids: [],
  })
})

it('retries Pages without resetting edits or losing saved selections', async () => {
  vi.mocked(api)
    .mockResolvedValueOnce({
      id: 'd',
      status: 'draft',
      content: 'Original',
      media_ids: [],
      account_ids: ['facebook_mock_1'],
    })
    .mockRejectedValueOnce(new Error('Unavailable'))
    .mockResolvedValueOnce({
      mode: 'mock',
      accounts: [
        {
          id: 'facebook_mock_1',
          name: 'Journal',
          status: 'connected',
          capabilities: [],
        },
      ],
    })
  const router = createMemoryRouter(
    [
      {
        path: '/:postId',
        element: <Composer user={{} as User} workspaceId="w" />,
      },
    ],
    { initialEntries: ['/d'] },
  )
  render(<RouterProvider router={router} />)
  await screen.findByText('Retry')
  fireEvent.change(screen.getByLabelText('Post content'), {
    target: { value: 'Edited' },
  })
  fireEvent.click(screen.getByText('Retry'))
  expect(
    (
      (await screen.findByRole('checkbox', {
        name: /Journal/,
      })) as HTMLInputElement
    ).checked,
  ).toBe(true)
  expect(screen.getByRole('article').textContent).toContain('Edited')
})

it('previews over-limit copy without changing Facebook targets or truncating the draft', async () => {
  vi.mocked(api)
    .mockResolvedValueOnce({
      mode: 'mock',
      accounts: [
        {
          id: 'facebook_mock_1',
          name: 'Journal',
          status: 'connected',
          capabilities: [],
        },
      ],
    })
    .mockResolvedValueOnce({ id: 'draft' })
  const router = createMemoryRouter([
    { path: '/', element: <Composer user={{} as User} workspaceId="w" /> },
    { path: '/posts', element: <p>Saved</p> },
  ])
  render(<RouterProvider router={router} />)
  fireEvent.click(await screen.findByLabelText('Journal'))
  const content = 'a'.repeat(281)
  fireEvent.change(screen.getByLabelText('Post content'), {
    target: { value: content },
  })
  fireEvent.click(screen.getByRole('button', { name: 'X' }))
  expect(screen.getByText(/1 over the X limit/)).toBeTruthy()
  expect(screen.getByText('Publish to Facebook')).toBeTruthy()
  fireEvent.click(screen.getByText('Save draft'))
  await screen.findByText('Saved')
  expect(vi.mocked(api).mock.calls[1][4]).toMatchObject({
    content,
    account_ids: ['facebook_mock_1'],
  })
})

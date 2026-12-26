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

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import * as messagesApi from '@/lib/api/messages'
import { MessagesScreen } from './MessagesScreen'

it('une panne ne passe pas pour une messagerie vide, et se réessaie', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  const load = vi.spyOn(messagesApi, 'conversations').mockRejectedValueOnce(new Error('réseau')).mockResolvedValue([])
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><MessagesScreen /></MemoryRouter>
    </QueryClientProvider>,
  )
  const retry = await screen.findByRole('button', { name: /Réessayer/ })
  expect(screen.queryByText(/Aucune conversation/)).toBeNull()
  await userEvent.click(retry)
  expect(await screen.findByText(/Aucune conversation/)).toBeTruthy()
  expect(load).toHaveBeenCalledTimes(2)
})

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import { api } from '@/lib/api/client'
import { useAuthStore } from '@/store/auth'
import { ClientApiKeysScreen } from './ClientApiKeysScreen'

vi.mock('@/lib/useMediaQuery', () => ({ useIsMobile: () => true }))

const item = {
  id: 'example',
  keyId: 'test-id',
  partnerName: 'Transport Test',
  active: true,
  scopes: ['parcel.read'],
  webhookUrl: 'https://example.test/notifications',
  createdAt: '2026-01-01T00:00:00Z',
}
function show(role: string) {
  useAuthStore.setState({ user: { id: 'account', role } as never })
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { keys: [item] } })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ClientApiKeysScreen />
    </QueryClientProvider>,
  )
  return get
}
afterEach(() => {
  cleanup()
  useAuthStore.setState({ user: null })
  vi.restoreAllMocks()
})

it.each(['support', 'support_technique', 'support_commercial'])(
  'réserve la consultation au rôle %s sans URL privée ni mutation',
  async (role) => {
    const get = show(role)
    expect(await screen.findByText(item.partnerName)).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('/super-admin/api-keys')
    expect(screen.queryByText(item.webhookUrl)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /Nouvelle clé|Modifier|Régénérer|Désactiver/ }),
    ).not.toBeInTheDocument()
  },
)
it('ne charge pas les clés partenaires pour un administrateur de garage', () => {
  expect(show('admin')).not.toHaveBeenCalled()
})
it.each([
  ['client', 'business-shipper'],
  ['super_admin', 'super-admin'],
])('sépare les clés du rôle %s et efface le secret au changement de compte', async (role, scope) => {
  const get = show(role)
  const generated = 'test-id.exemple-inutilisable'
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { key: { ...item, secretOnce: generated } } })
  await screen.findByText(item.partnerName)
  expect(get).toHaveBeenCalledWith('/' + scope + '/api-keys')
  fireEvent.click(screen.getByRole('button', { name: /Nouvelle clé/ }))
  fireEvent.change(screen.getByPlaceholderText('Ex : ERP commercial'), {
    target: { value: 'Nouveau partenaire' },
  })
  fireEvent.click(screen.getByRole('button', { name: /Créer la clé/ }))
  expect(await screen.findByText(generated)).toBeInTheDocument()
  expect(post).toHaveBeenCalledWith(
    '/' + scope + '/api-keys',
    expect.objectContaining({ partnerName: 'Nouveau partenaire' }),
  )
  act(() => useAuthStore.setState({ user: { id: 'other', role } as never }))
  expect(screen.queryByText(generated)).not.toBeInTheDocument()
  expect(screen.queryByText(item.partnerName)).not.toBeInTheDocument()
})

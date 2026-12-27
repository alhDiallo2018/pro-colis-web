import { Suspense } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, matchRoutes, RouterProvider } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { router } from './index'

const destinations = [
  '/a-propos', '/#how-it-works', '/installer', '/contact', '/mentions-legales',
  '/confidentialite', '/cgu', '/conditions-transport', '/paiement',
  '/remboursement', '/help', '/reclamations', '/colis-interdits',
]

// Le premier accès charge et transforme les modules différés avant le rendu.
const pageLoad = { timeout: 5000 }

function openPage(path: string, config: object = {}) {
  // Les composants restent chargés à la demande comme dans l'application.
  const routes = createMemoryRouter(router.routes, { initialEntries: [path] })
  const client = new QueryClient()
  client.setQueryData(['public', 'config'], config)
  render(
    <QueryClientProvider client={client}>
      <Suspense fallback={null}>
        <RouterProvider router={routes} />
      </Suspense>
    </QueryClientProvider>,
  )
  return routes
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('propose les treize liens du footer sans passer par la redirection des pages inconnues', async () => {
  vi.stubGlobal('scrollTo', vi.fn())
  const routes = openPage('/mentions-legales', {
    social: { linkedin: 'https://www.linkedin.com/company/exemple/' },
  })
  const footer = within(await screen.findByRole('contentinfo', {}, pageLoad))
  const urls = footer.getAllByRole('link').map(a => a.getAttribute('href'))
  for (const url of destinations) {
    expect(urls).toContain(url)
    const page = matchRoutes(routes.routes, url)?.at(-1)?.route.path
    expect(page).toBe(url.split('#')[0])
  }
  expect(footer.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('href', 'https://www.linkedin.com/company/exemple/')
  expect(document.querySelector('a[href="mailto:"],a[href="tel:"]')).toBeNull()
  routes.dispose()
})

it('propose le guide iOS dans les deux zones de téléchargement de l’accueil', async () => {
  vi.stubGlobal('scrollTo', vi.fn())
  const routes = openPage('/')
  try {
    const links = await screen.findAllByRole('link', { name: 'Installer sur iPhone ou iPad' }, pageLoad)
    expect(links).toHaveLength(2)
    for (const link of links) {
      expect(link).toHaveAttribute('href', '/installer')
      expect(link).not.toHaveTextContent(/bientôt/i)
    }
    await userEvent.click(links[0])
    expect(await screen.findByRole('heading', { name: /Vos colis.*portée de main/i }, pageLoad)).toBeVisible()
  } finally {
    routes.dispose()
  }
})

it('affiche WhatsApp et les réseaux ajoutés à la volée dans le pied de page', async () => {
  vi.stubGlobal('scrollTo', vi.fn())
  const routes = openPage('/contact', {
    social: { whatsapp: 'https://wa.me/221771234567' },
    customSocialLinks: [
      { name: 'Mastodon', url: 'https://social.example.org/@demo' },
      { name: 'Invalide', url: 'javascript:alert(1)' },
    ],
  })
  try {
    const footer = within(await screen.findByRole('contentinfo', {}, pageLoad))
    const whatsapp = footer.getByRole('link', { name: 'WhatsApp' })
    expect(whatsapp).toHaveAttribute('href', 'https://wa.me/221771234567')
    expect(whatsapp).toHaveAttribute('rel', 'noopener noreferrer')
    expect(footer.getByRole('link', { name: 'Mastodon' })).toHaveAttribute('href', 'https://social.example.org/@demo')
    expect(footer.queryByRole('link', { name: 'Invalide' })).toBeNull()
  } finally {
    routes.dispose()
  }
})

it('affiche la section depuis une autre page, puis remonte au début du document choisi', async () => {
  const scrollTo = vi.fn()
  vi.stubGlobal('scrollTo', scrollTo)
  // jsdom ne calcule pas de mise en page. On vérifie la cible du défilement.
  const scrollIntoView = vi.fn()
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView })
  const routes = openPage('/cgu')
  const user = userEvent.setup()
  try {
    const footer = () => within(screen.getByRole('contentinfo'))
    await screen.findByRole('contentinfo', {}, pageLoad)
    for (let i = 0; i < 2; i++) {
      scrollIntoView.mockClear()
      await user.click(footer().getByRole('link', { name: 'Comment ça marche' }))
      await waitFor(() => expect(scrollIntoView).toHaveBeenCalled(), pageLoad)
      const section = document.getElementById('how-it-works')
      expect(scrollIntoView.mock.contexts.at(-1)).toBe(section)
      expect(section).toHaveFocus()
    }
    scrollTo.mockClear()
    await user.click(footer().getByRole('link', { name: 'CGU' }))
    await screen.findByRole('heading', { level: 1, name: /conditions générales/i }, pageLoad)
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
    expect(screen.getByRole('main')).toHaveFocus()
  } finally {
    routes.dispose()
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
  }
})

it('applique les liens publiés, les chiffres et le total calculé sur la page d’accueil', async () => {
  vi.stubGlobal('scrollTo', vi.fn())
  const routes = openPage('/', {
    social: { youtube: 'https://www.youtube.com/@demo', instagram: 'javascript:alert(1)' },
    site: {
      heroTitle: 'Un envoi personnalisé',
      location: 'Saint-Louis',
      appStoreUrl: 'https://apps.apple.com/sn/app/exemple/id1234',
      stats: [{ value: '42', label: 'villes desservies', icon: 'public' }],
      simulation: [{ from: 'Thiès', to: 'Kaolack', price: 1234, trips: 3 }],
    },
  })
  try {
    const footer = within(await screen.findByRole('contentinfo', {}, pageLoad))
    expect(footer.getByRole('link', { name: 'YouTube' })).toHaveAttribute('href', 'https://www.youtube.com/@demo')
    expect(footer.queryByRole('link', { name: 'Instagram' })).toBeNull()
    expect(footer.queryByRole('link', { name: 'TikTok' })).toBeNull()
    expect(footer.getByRole('link', { name: 'Localisation' }).getAttribute('href')).toContain('query=Saint-Louis')
    expect(footer.getByRole('link', { name: 'Installer sur iPhone ou iPad' })).toHaveAttribute('href', 'https://apps.apple.com/sn/app/exemple/id1234')
    expect(screen.getByRole('heading', { name: /Un envoi personnalisé/ })).toBeVisible()
    expect(screen.getByText('villes desservies')).toBeVisible()
    expect(screen.getByText('3 702 FCFA')).toBeVisible()
  } finally {
    routes.dispose()
  }
})

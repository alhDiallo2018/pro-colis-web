import { Link, useRouteError } from 'react-router-dom'
import { Button, Card, Icon } from '@/ds'
import { ApiError } from '@/lib/api/client'

// Éviter d'afficher les piles JavaScript ou le contenu d'une réponse privée.
// Recharger la page réinitialise aussi les modules chargés avant une mise à jour.
export function RouteFailure() {
  const error = useRouteError()
  const offline = !navigator.onLine
  return (
    <section className="cm-detail-page" style={{ maxWidth: 580, margin: '10vh auto', padding: 18 }}>
      <Card padding="lg">
        <div role="alert">
          <Icon name={offline ? 'wifi_off' : 'error_outline'} size={30} />
          <h1>{offline ? 'Connexion interrompue' : 'Impossible d’afficher cette page'}</h1>
          <p>
            {offline
              ? 'Retrouvez votre connexion puis réessayez.'
              : error instanceof ApiError
                ? error.message
                : 'Rechargez la page. Si le problème persiste, contactez le support.'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
          <Button icon="refresh" onClick={() => window.location.reload()}>
            Réessayer
          </Button>
          <Link to="/app">Retour à l’accueil</Link>
        </div>
      </Card>
    </section>
  )
}

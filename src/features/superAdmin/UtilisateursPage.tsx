import { garageName, managesAccounts } from '../staff/access'
import { useAuthStore } from '@/store/auth'
import { usePagedSearch } from '@/lib/pageState'
import { RecipientSelectionActions, useRecipientSelection } from '@/components/RecipientSelection'
import { useState } from 'react'
import { Avatar, Badge, Button, Dialog, IconButton, Input, Toast } from '@/ds'
import { Panel } from '@/components/Panel'
import { QueryState } from '@/components/QueryState'
import { DetailList, DetailRow, DetailSection } from '@/components/DetailList'
import { UserFormDialog } from './UserFormDialog'
import { useAdminUsers, useDeleteUser, useResetUserPin, useUpdateUserStatus } from './hooks'
import { useIsMobile } from '@/lib/useMediaQuery'
import { formatDateTime, formatFcfa } from '@/lib/format'
import type { Role, User, UserStatus } from '@/lib/api/types'

const ROLE_LABEL: Record<Role, string> = {
  client: 'Client',
  driver: 'Chauffeur',
  admin: 'Admin zone',
  super_admin: 'Super admin',
  support: 'Support',
  support_technique: 'Support technique',
  support_commercial: 'Support commercial',
  shuttle_operator: 'Opérateur transport',
}

const STATUS_TONE: Record<UserStatus, 'green' | 'red' | 'neutral'> = {
  active: 'green',
  suspended: 'red',
  deleted: 'neutral',
}

const GRID = 'minmax(180px,1fr) 144px 100px 244px'
const cell: React.CSSProperties = { display: 'flex', alignItems: 'center', minWidth: 0 }

const statusLabel = (u: User) => (u.status === 'active' ? 'Actif' : u.status === 'suspended' ? 'Suspendu' : 'Supprimé')

export function UtilisateursPage() {
  const actor = useAuthStore(s => s.user)
  const isMobile = useIsMobile()
  const selection = useRecipientSelection()
  const { search, setSearch, term: debouncedSearch, page, setPage } = usePagedSearch()
  // Recherche sur toute la base, avant pagination : un filtre local ne verrait
  // que les vingt premiers comptes et masquerait les utilisateurs plus anciens.
  const query = useAdminUsers({ search: debouncedSearch, page, limit: 20 })
  const updateStatus = useUpdateUserStatus()
  const deleteMutation = useDeleteUser()
  const resetPin = useResetUserPin()
  const users = query.data?.users ?? []

  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState<User | null>(null)
  const [viewing, setViewing] = useState<User | null>(null)
  const [deleting, setDeleting] = useState<User | null>(null)
  const [resetting, setResetting] = useState<User | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const handleDelete = async () => {
    if (!deleting) return
    try {
      await deleteMutation.mutateAsync(deleting.id)
      setNotice(`Utilisateur « ${deleting.fullName} » supprimé.`)
      setDeleting(null)
    } catch {
      setNotice('Erreur lors de la suppression.')
      setDeleting(null)
    }
  }

  const handleResetPin = async () => {
    if (!resetting) return
    try {
      const pin = await resetPin.mutateAsync(resetting.id)
      setNotice(
        pin
          ? `PIN de ${resetting.fullName} réinitialisé : ${pin}`
          : `PIN de ${resetting.fullName} réinitialisé — communiqué par SMS.`,
      )
      setResetting(null)
    } catch {
      setNotice('Erreur lors de la réinitialisation du PIN.')
      setResetting(null)
    }
  }

  const queryStateProps = {
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    isEmpty: users.length === 0,
    emptyTitle: 'Aucun utilisateur',
    onRetry: () => query.refetch(),
  }

  const renderActions = (u: User) => {
    const suspended = u.status === 'suspended'
    if (!managesAccounts(actor?.role, u.role) || u.status === 'deleted') {
      return <IconButton icon="visibility" size="sm" title="Voir le détail" onClick={() => setViewing(u)} />
    }
    const protectedUser = u.role === 'super_admin' || actor?.id === u.id
    return (
      <>
        <IconButton icon="visibility" size="sm" title="Voir le détail" onClick={() => setViewing(u)} />
        <IconButton icon="edit" size="sm" title="Modifier" onClick={() => setEditing(u)} />
        <IconButton icon="lock_reset" size="sm" title="Réinitialiser le PIN" onClick={() => setResetting(u)} />
        {!protectedUser && (
          <>
            <IconButton
              icon={suspended ? 'check' : 'block'}
              size="sm"
              title={suspended ? 'Réactiver' : 'Suspendre'}
              disabled={updateStatus.isPending}
              onClick={() => updateStatus.mutate({ userId: u.id, status: suspended ? 'active' : 'suspended' })}
            />
            <IconButton icon="delete" size="sm" variant="danger" title="Supprimer" onClick={() => setDeleting(u)} />
          </>
        )}
      </>
    )
  }

  return (
    <div className="cm-detail-page" style={{ maxWidth: 1200 }}>
      <div className="cm-page-head">
        <div className="cm-page-head-body">
          <h1>Utilisateurs</h1>
          <p className="cm-page-head-sub">
            Comptes, rôles et statuts
            {query.data?.pagination && <> · <strong>{query.data.pagination.total}</strong> comptes</>}
          </p>
        </div>
      </div>
      {notice && <Toast tone="info" message={notice} onClose={() => setNotice(null)} />}

      {updateStatus.isError && <Toast tone="error" message={updateStatus.error.message} onClose={() => updateStatus.reset()} />}
      <Panel
        title="Annuaire"
        action={managesAccounts(actor?.role) &&
          <Button size="sm" variant="primary" icon="person_add" onClick={() => setCreateOpen(true)}>
            Nouvel utilisateur
          </Button>
        }
        flush
      >
        <div style={{ padding: '14px 18px' }}>
          <Input label="Rechercher un utilisateur" icon="search"
            placeholder="Nom, e-mail ou téléphone" value={search}
            onChange={(event) => setSearch(event.target.value)} />
        </div>
        <RecipientSelectionActions selected={selection.selected} onChange={selection.setSelected}
          pageUsers={users} disabled={query.isFetching || search.trim() !== debouncedSearch} />
        {isMobile ? (
          <QueryState {...queryStateProps}>
            {users.map((u) => (
              <div key={u.id} style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '13px 16px', borderBottom: '1px solid var(--slate-100)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                  {selection.checkbox(u, query.isFetching || search.trim() !== debouncedSearch)}
                  <Avatar name={u.fullName} src={u.profilePhoto ?? undefined} size="sm" />
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <span style={{ display: 'block', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13.5, color: 'var(--text-strong)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {u.fullName}
                    </span>
                    <span style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {u.email ?? u.phone}
                    </span>
                  </span>
                  <Badge tone={STATUS_TONE[u.status]}>{statusLabel(u)}</Badge>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <span>
                    <Badge tone="neutral">{ROLE_LABEL[u.role]}</Badge>
                    {u.garageName && <small style={{ display: 'block', marginTop: 4, overflowWrap: 'anywhere' }}>{u.garageName}</small>}
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{renderActions(u)}</span>
                </div>
              </div>
            ))}
          </QueryState>
        ) : (
        <div className="pc-table-scroll">
        <div style={{ minWidth: 720 }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: GRID,
            padding: '11px 18px',
            borderBottom: '1px solid var(--border-subtle)',
            fontFamily: 'var(--font-display)',
            fontWeight: 700,
            fontSize: 11,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            color: 'var(--text-faint)',
          }}
        >
          <span>Utilisateur</span>
          <span>Rôle</span>
          <span>Statut</span>
          <span style={{ textAlign: 'right', justifyContent: 'flex-end' }}>Actions</span>
        </div>

        <QueryState {...queryStateProps}>
          {users.map((u) => (
            <div key={u.id} style={{ display: 'grid', gridTemplateColumns: GRID, alignItems: 'center', padding: '12px 18px', borderBottom: '1px solid var(--slate-100)' }}>
              <span style={{ ...cell, gap: 11 }}>
                {selection.checkbox(u, query.isFetching || search.trim() !== debouncedSearch)}
                <Avatar name={u.fullName} src={u.profilePhoto ?? undefined} size="sm" />
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13.5, color: 'var(--text-strong)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {u.fullName}
                  </span>
                  <span style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>{u.email ?? u.phone}</span>
                </span>
              </span>
              <span style={cell}>
                <span>
                    <Badge tone="neutral">{ROLE_LABEL[u.role]}</Badge>
                    {u.garageName && <small style={{ display: 'block', marginTop: 4, overflowWrap: 'anywhere' }}>{u.garageName}</small>}
                  </span>
              </span>
              <span style={cell}>
                <Badge tone={STATUS_TONE[u.status]}>{statusLabel(u)}</Badge>
              </span>
              <span style={{ ...cell, justifyContent: 'flex-end', gap: 6 }}>{renderActions(u)}</span>
            </div>
          ))}
        </QueryState>
        </div>
        </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: '14px 18px' }}>
          <Button variant="secondary" size="sm" disabled={page <= 1 || query.isFetching}
            onClick={() => setPage((value) => value - 1)}>Précédent</Button>
          <span>Page {page} sur {Math.max(1, query.data?.pagination?.totalPages ?? 1)}</span>
          <Button variant="secondary" size="sm"
            disabled={page >= (query.data?.pagination?.totalPages ?? 1) || query.isFetching}
            onClick={() => setPage((value) => value + 1)}>Suivant</Button>
        </div>
      </Panel>

      {createOpen && managesAccounts(actor?.role) && <UserFormDialog open onClose={() => setCreateOpen(false)} />}
      {editing && managesAccounts(actor?.role, editing.role) &&
        <UserFormDialog open user={editing} onClose={() => setEditing(null)} />}

      <UserDetailDialog user={viewing} onClose={() => setViewing(null)} />

      <Dialog
        open={!!deleting && managesAccounts(actor?.role, deleting.role)}
        title="Supprimer l'utilisateur"
        icon="delete_forever"
        iconTone="danger"
        onClose={() => setDeleting(null)}
      >
        <p style={{ margin: 0 }}>
          Voulez-vous vraiment supprimer <strong>{deleting?.fullName}</strong> ({deleting?.email ?? deleting?.phone}) ?
          Le compte sera marqué comme supprimé. Son historique sera conservé.
        </p>
        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          <Button variant="secondary" onClick={() => setDeleting(null)} block>
            Annuler
          </Button>
          <Button variant="danger" onClick={handleDelete} loading={deleteMutation.isPending} disabled={deleteMutation.isPending} block>
            Supprimer
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={!!resetting && managesAccounts(actor?.role, resetting.role)}
        title="Réinitialiser le PIN"
        icon="lock_reset"
        iconTone="primary"
        onClose={() => setResetting(null)}
      >
        <p style={{ margin: 0 }}>
          Réinitialiser le code PIN de <strong>{resetting?.fullName}</strong> ? L'ancien PIN ne fonctionnera plus.
        </p>
        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          <Button variant="secondary" onClick={() => setResetting(null)} block>
            Annuler
          </Button>
          <Button variant="primary" onClick={handleResetPin} loading={resetPin.isPending} disabled={resetPin.isPending} block>
            Réinitialiser
          </Button>
        </div>
      </Dialog>
    </div>
  )
}

/** Fiche lecture seule d'un compte : toutes les informations d'identité,
 *  de vérification et d'activité que la ligne du tableau ne montre pas. */
function UserDetailDialog({ user, onClose }: { user: User | null; onClose: () => void }) {
  if (!user) return null
  const verified = user.isVerified || user.isEmailVerified || user.isPhoneVerified
  return (
    <Dialog open size="lg" title={user.fullName} onClose={onClose} actions={<Button variant="ghost" onClick={onClose}>Fermer</Button>}>
      <div className="pc-form" style={{ gap: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <Avatar name={user.fullName} src={user.profilePhoto ?? undefined} size="lg" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 17, color: 'var(--text-strong)' }}>{user.fullName}</div>
            <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
              <Badge tone="neutral">{ROLE_LABEL[user.role]}</Badge>
              <Badge tone={STATUS_TONE[user.status]}>{statusLabel(user)}</Badge>
              {verified && <Badge tone="green">Vérifié</Badge>}
            </div>
          </div>
        </div>

        <DetailSection title="Coordonnées">
          <DetailList>
            <DetailRow label="E-mail">{user.email}</DetailRow>
            <DetailRow label="Téléphone" mono>{user.phone}</DetailRow>
            <DetailRow label="Adresse">{user.address}</DetailRow>
            <DetailRow label="Ville">{user.city}</DetailRow>
            <DetailRow label="Région">{user.region}</DetailRow>
            <DetailRow label="Genre">{user.gender}</DetailRow>
            <DetailRow label="Garage">{garageName(user)}</DetailRow>
            <DetailRow label="Zone">{user.zoneName ?? user.primaryZoneName}</DetailRow>
          </DetailList>
        </DetailSection>

        <DetailSection title="Activité">
          <DetailList>
            <DetailRow label="Statut chauffeur">{user.driverStatus}</DetailRow>
            <DetailRow label="Note">{user.rating != null ? `${user.rating.toFixed(1)} / 5` : undefined}</DetailRow>
            <DetailRow label="Livraisons terminées">{user.completedDeliveries}</DetailRow>
            <DetailRow label="Total livraisons">{user.totalDeliveries}</DetailRow>
            <DetailRow label="Solde portefeuille" mono>{user.walletBalance != null ? formatFcfa(user.walletBalance) : undefined}</DetailRow>
            <DetailRow label="Véhicule">{user.vehicleModel ? `${user.vehicleModel}${user.vehiclePlate ? ` · ${user.vehiclePlate}` : ''}` : undefined}</DetailRow>
            <DetailRow label="Dernière connexion">{formatDateTime(user.lastLogin ?? user.lastActiveAt)}</DetailRow>
          </DetailList>
        </DetailSection>

        <DetailSection title="Compte">
          <DetailList>
            <DetailRow label="E-mail vérifié">{user.isEmailVerified ? 'Oui' : 'Non'}</DetailRow>
            <DetailRow label="Téléphone vérifié">{user.isPhoneVerified ? 'Oui' : 'Non'}</DetailRow>
            <DetailRow label="Profil complet">{user.isProfileComplete ? 'Oui' : 'Non'}</DetailRow>
            <DetailRow label="Créé le">{formatDateTime(user.createdAt)}</DetailRow>
            <DetailRow label="Mise à jour">{formatDateTime(user.updatedAt)}</DetailRow>
            <DetailRow label="Identifiant" mono>{user.id}</DetailRow>
          </DetailList>
        </DetailSection>
      </div>
    </Dialog>
  )
}

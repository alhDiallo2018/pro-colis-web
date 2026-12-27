import { useMutation, useQuery } from '@tanstack/react-query'
import * as roles from '@/lib/api/roles'
import * as parcelsApi from '@/lib/api/parcels'
import type { ListParams } from '@/lib/api/types'
import * as adminFinance from '@/lib/api/admin-finance'
import * as adminReputation from '@/lib/api/admin-reputation'
import * as zonesApi from '@/lib/api/zones'
import * as withdrawalsApi from '@/lib/api/withdrawals'
import * as assistancesApi from '@/lib/api/assistances'
import * as expensesApi from '@/lib/api/expenses'
import * as identityApi from '@/lib/api/identity'
import * as cashPaymentsApi from '@/lib/api/cash-payments'
import { useAuthStore } from '@/store/auth'
import { queryClient } from '@/lib/queryClient'

export function useAdminParcels(params: ListParams = {}, enabled = true) {
  return useQuery({ queryKey: ['admin', 'parcels', params], queryFn: () => roles.adminParcels(params), enabled })
}

/** Recherche transverse sur les colis (numéro de suivi, expéditeur, destinataire). */
export function useSearchParcels(term: string, status?: string, enabled = true) {
  return useQuery({
    queryKey: ['admin', 'parcels', 'search', term, status ?? ''],
    queryFn: () => parcelsApi.search({ q: term, status: status || undefined }),
    enabled: enabled && term.length >= 2,
    // La liste ne change pas d'un caractère à l'autre : on garde le résultat
    // précédent affiché pendant la frappe plutôt que de vider le tableau.
    placeholderData: (previous) => previous,
  })
}

export function useDeleteAdminParcel() {
  return useMutation({
    mutationFn: (parcelId: string) => roles.adminDeleteParcel(parcelId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'parcels'] }),
  })
}

// --- Zones ---

function invalidateZones() {
  queryClient.invalidateQueries({ queryKey: ['admin', 'zones'] })
  queryClient.invalidateQueries({ queryKey: ['zones', 'public'] })
}

export function useAdminZones(params?: {
  page?: number; limit?: number; country?: string; city?: string;
  type?: string; isActive?: boolean; search?: string;
  status?: 'approved' | 'pending' | 'rejected'; source?: string;
}) {
  return useQuery({
    queryKey: ['admin', 'zones', params],
    queryFn: () => zonesApi.listZones(params),
  })
}

export function useSetZoneStatus() {
  return useMutation({
    mutationFn: ({ zoneId, status }: { zoneId: string; status: 'approved' | 'rejected' | 'pending' }) =>
      zonesApi.setZoneStatus(zoneId, status),
    onSuccess: invalidateZones,
  })
}

export function useZone(zoneId: string | undefined) {
  return useQuery({
    queryKey: ['admin', 'zone', zoneId],
    queryFn: () => zonesApi.getZone(zoneId!),
    enabled: !!zoneId,
  })
}

export function useCreateZone() {
  return useMutation({
    mutationFn: (payload: zonesApi.ZonePayload) => zonesApi.createZone(payload),
    onSuccess: invalidateZones,
  })
}

export function useUpdateZone() {
  return useMutation({
    mutationFn: ({ zoneId, payload }: { zoneId: string; payload: Partial<zonesApi.ZonePayload> }) =>
      zonesApi.updateZone(zoneId, payload),
    onSuccess: invalidateZones,
  })
}

export function useDeleteZone() {
  return useMutation({
    mutationFn: (zoneId: string) => zonesApi.deleteZone(zoneId),
    onSuccess: invalidateZones,
  })
}

export function useZoneDrivers(zoneId: string | undefined) {
  return useQuery({
    queryKey: ['admin', 'zone', zoneId, 'drivers'],
    queryFn: () => zonesApi.getZoneDrivers(zoneId!),
    enabled: !!zoneId,
  })
}

export function useAssignDriverToZone() {
  return useMutation({
    mutationFn: ({ zoneId, driverId, isPrimary }: { zoneId: string; driverId: string; isPrimary?: boolean }) =>
      zonesApi.assignDriver(zoneId, driverId, isPrimary),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'zone'] })
    },
  })
}

export function useRemoveDriverFromZone() {
  return useMutation({
    mutationFn: ({ zoneId, driverId }: { zoneId: string; driverId: string }) =>
      zonesApi.removeDriver(zoneId, driverId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'zone'] })
    },
  })
}


export function useAdminDrivers() {
  return useQuery({ queryKey: ['admin', 'drivers'], queryFn: () => roles.searchDrivers() })
}

export function useAdminUsers(params: ListParams = {}) {
  return useQuery({ queryKey: ['admin', 'users', params], queryFn: () => roles.adminUsers(params) })
}

export function useUpdateUserStatus() {
  return useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: 'active' | 'suspended' }) =>
      roles.adminUpdateUserStatus(userId, status),
    onSuccess: invalidateUsers,
  })
}

const invalidateUsers = () => {
  void queryClient.invalidateQueries({ queryKey: ['admin', 'drivers'] })
  void queryClient.invalidateQueries({ queryKey: ['staff-directory'] })
  void queryClient.invalidateQueries({ queryKey: ['message-recipients'] })
  void queryClient.invalidateQueries({ queryKey: ['admin', 'global-stats'] })
  return queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
}

export function useCreateUser() {
  return useMutation({
    mutationFn: (payload: roles.AdminUserPayload) => roles.adminCreateUser(payload),
    onSuccess: invalidateUsers,
  })
}

export function useUpdateUser() {
  return useMutation({
    mutationFn: async ({
      userId,
      payload,
      previousRole,
    }: {
      userId: string
      payload: Partial<roles.AdminUserPayload>
      /** Rôle affiché avant édition, pour ne toucher au rôle que s'il change. */
      previousRole?: string
    }) => {
      const user = await roles.adminUpdateUser(userId, payload)
      // Le rôle n'est pas pris par `PUT /super-admin/users/:id` : sans ce
      // second appel, le changement fait dans le formulaire serait perdu.
      if (payload.role && previousRole && payload.role !== previousRole) {
        return roles.adminUpdateUserRole(userId, payload.role)
      }
      return user
    },
    onSuccess: invalidateUsers,
  })
}

export function useDeleteUser() {
  return useMutation({
    mutationFn: (userId: string) => roles.adminDeleteUser(userId),
    onSuccess: invalidateUsers,
  })
}

export function useResetUserPin() {
  return useMutation({ mutationFn: (userId: string) => roles.adminResetUserPin(userId) })
}

export function useAdminStats() {
  return useQuery({ queryKey: ['admin', 'stats'], queryFn: () => roles.adminStats() })
}

export function useAdminConfig() {
  return useQuery({ queryKey: ['admin', 'config'], queryFn: () => roles.adminGetConfig() })
}

export function useUpdateConfig() {
  return useMutation({
    mutationFn: (config: Record<string, unknown>) => roles.adminUpdateConfig(config),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'config'] })
      // La config publique (commission, support, identité légale…) est lue par
      // les pages client : on l'invalide pour que l'admin voie ses changements
      // sans attendre l'expiration du cache.
      queryClient.invalidateQueries({ queryKey: ['public', 'config'] })
    },
  })
}

// --- Finance ---

export function useFinanceDashboard() {
  return useQuery({ queryKey: ['admin', 'finance', 'dashboard'], queryFn: () => adminFinance.financeDashboard() })
}

export function useWallets(params: ListParams = {}) {
  return useQuery({ queryKey: ['admin', 'wallets', params], queryFn: () => adminFinance.listWallets(params) })
}

export function useWallet(userId: string | undefined) {
  return useQuery({
    queryKey: ['admin', 'wallet', userId],
    queryFn: () => adminFinance.getWallet(userId!),
    enabled: !!userId,
  })
}

export function useWalletTransactions(userId: string | undefined, params: ListParams = {}) {
  return useQuery({
    queryKey: ['admin', 'wallet', userId, 'transactions', params],
    queryFn: () => adminFinance.walletTransactions(userId!, params),
    enabled: !!userId,
  })
}

export function useRechargeWallet(userId: string) {
  return useMutation({
    mutationFn: (payload: { amount: number; type?: string; description?: string; origin?: string }) =>
      adminFinance.rechargeWallet(userId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'wallet', userId] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'wallets'] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'finance', 'dashboard'] })
    },
  })
}

export function useDebitWallet(userId: string) {
  return useMutation({
    mutationFn: (payload: { amount: number; type?: string; description?: string; origin?: string }) =>
      adminFinance.debitWallet(userId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'wallet', userId] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'wallets'] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'finance', 'dashboard'] })
    },
  })
}

export function useCommissionConfig() {
  return useQuery({ queryKey: ['admin', 'commissions', 'config'], queryFn: () => adminFinance.getCommissionConfig() })
}

export function useUpdateCommissionConfig() {
  return useMutation({
    mutationFn: (payload: { profile: string; percentage?: number; minAmount?: number; maxAmount?: number; isActive?: boolean }) =>
      adminFinance.updateCommissionConfig(payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'commissions', 'config'] }),
  })
}

export function useSimulateCommission() {
  return useMutation({ mutationFn: (amount: number) => adminFinance.simulateCommission(amount) })
}

export function useAdminPayments(params: ListParams = {}) {
  return useQuery({ queryKey: ['admin', 'payments', params], queryFn: () => adminFinance.listPayments(params) })
}

function invalidateCashDeclarations() {
  queryClient.invalidateQueries({ queryKey: ['staff-parcels'] })
  queryClient.invalidateQueries({ queryKey: ['admin', 'global-stats'] })
  queryClient.invalidateQueries({ queryKey: ['admin', 'parcels'] })
  queryClient.invalidateQueries({ queryKey: ['me', 'garage-stats'] })
  queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] })
}

export function useCashDeclarations(status: cashPaymentsApi.CashDeclarationStatus = 'processing', page = 1, parcelId?: string) {
  return useQuery({
    queryKey: ['admin', 'payments', 'cash', status, page, parcelId],
    queryFn: () => cashPaymentsApi.listCashDeclarations({ status, page, parcelId, limit: 20 }),
  })
}

export function useValidateCashDeclaration() {
  return useMutation({
    mutationFn: cashPaymentsApi.validateCashDeclaration,
    onSuccess: invalidateCashDeclarations,
  })
}

export function useRejectCashDeclaration() {
  return useMutation({
    mutationFn: ({ paymentId, reason }: { paymentId: string; reason: string }) =>
      cashPaymentsApi.rejectCashDeclaration(paymentId, reason),
    onSuccess: invalidateCashDeclarations,
  })
}

/** Live payment feed: latest payments first, polled every 15s (notifications page). */
export function usePaymentFeed(status = '', limit = 30) {
  const params: ListParams = { page: 1, limit, sortBy: 'createdAt', sortOrder: 'desc' }
  if (status) params.status = status
  return useQuery({
    queryKey: ['admin', 'payments', 'feed', status, limit],
    queryFn: () => adminFinance.listPayments(params),
    refetchInterval: 15_000,
  })
}

// --- Reputation ---

export function useReputationDashboard() {
  return useQuery({ queryKey: ['admin', 'reputation', 'dashboard'], queryFn: () => adminReputation.reputationDashboard() })
}

export function useScores(params: ListParams = {}) {
  return useQuery({ queryKey: ['admin', 'scores', params], queryFn: () => adminReputation.listScores(params) })
}

export function useScore(userId: string | undefined) {
  return useQuery({
    queryKey: ['admin', 'score', userId],
    queryFn: () => adminReputation.getScore(userId!),
    enabled: !!userId,
  })
}

export function useScoreHistory(userId: string | undefined, params: ListParams = {}) {
  return useQuery({
    queryKey: ['admin', 'score', userId, 'history', params],
    queryFn: () => adminReputation.scoreHistory(userId!, params),
    enabled: !!userId,
  })
}

export function useAddPoints(userId: string) {
  return useMutation({
    mutationFn: (payload: adminReputation.AddPointsPayload) => adminReputation.addPoints(userId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'score', userId] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'scores'] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'reputation', 'dashboard'] })
    },
  })
}

export function useRemovePoints(userId: string) {
  return useMutation({
    mutationFn: (payload: { amount: number; description: string }) => adminReputation.removePoints(userId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'score', userId] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'scores'] })
      queryClient.invalidateQueries({ queryKey: ['admin', 'reputation', 'dashboard'] })
    },
  })
}

export function useDriverRanking() {
  return useQuery({ queryKey: ['admin', 'ranking'], queryFn: () => adminReputation.driverRanking() })
}

export function useDriverDetail(userId: string | undefined) {
  return useQuery({
    queryKey: ['admin', 'driver', userId],
    queryFn: () => adminReputation.driverDetail(userId!),
    enabled: !!userId,
  })
}

// --- Withdrawals ---

export function useWithdrawals(params: ListParams = {}) {
  return useQuery({
    queryKey: ['admin', 'withdrawals', params],
    queryFn: () => withdrawalsApi.listWithdrawals(params),
  })
}

export function useApproveWithdrawal() {
  return useMutation({
    mutationFn: (id: string) => withdrawalsApi.approveWithdrawal(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'withdrawals'] }),
  })
}

export function useRejectWithdrawal() {
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => withdrawalsApi.rejectWithdrawal(id, reason),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'withdrawals'] }),
  })
}

export function useCompleteWithdrawal() {
  return useMutation({
    mutationFn: (id: string) => withdrawalsApi.completeWithdrawal(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'withdrawals'] }),
  })
}

// --- Assistances (journal des interactions support) ---

function invalidateAssistances() {
  queryClient.invalidateQueries({ queryKey: ['admin', 'assistances'] })
}

export function useAssistances(params: ListParams = {}) {
  return useQuery({
    queryKey: ['admin', 'assistances', params],
    queryFn: () => assistancesApi.listAssistances(params),
  })
}

/**
 * Recherche d'utilisateurs pour rattacher une assistance. `enabled` permet de
 * ne rien requêter tant que le sélecteur est fermé.
 */
export function useAssistanceUserSearch(search: string, enabled = true) {
  return useQuery({
    queryKey: ['admin', 'assistances', 'users', search],
    queryFn: () => assistancesApi.searchAssistanceUsers(search),
    enabled,
    staleTime: 30_000,
  })
}

export function useCreateAssistance() {
  return useMutation({
    mutationFn: (payload: assistancesApi.AssistancePayload) => assistancesApi.createAssistance(payload),
    onSuccess: invalidateAssistances,
  })
}

export function useUpdateAssistance() {
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<assistancesApi.AssistancePayload> }) =>
      assistancesApi.updateAssistance(id, payload),
    onSuccess: invalidateAssistances,
  })
}

export function useDeleteAssistance() {
  return useMutation({
    mutationFn: (id: string) => assistancesApi.deleteAssistance(id),
    onSuccess: invalidateAssistances,
  })
}

// --- Dépenses ---

function invalidateExpenses() {
  queryClient.invalidateQueries({ queryKey: ['admin', 'expenses'] })
}

export function useExpenses(params: ListParams = {}) {
  return useQuery({
    queryKey: ['admin', 'expenses', params],
    queryFn: () => expensesApi.listExpenses(params),
  })
}

export function useCreateExpense() {
  return useMutation({
    mutationFn: (payload: expensesApi.ExpensePayload) => expensesApi.createExpense(payload),
    onSuccess: invalidateExpenses,
  })
}

export function useUpdateExpense() {
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<expensesApi.ExpensePayload> }) =>
      expensesApi.updateExpense(id, payload),
    onSuccess: invalidateExpenses,
  })
}

export function useDeleteExpense() {
  return useMutation({
    mutationFn: (id: string) => expensesApi.deleteExpense(id),
    onSuccess: invalidateExpenses,
  })
}

// --- Vérifications d'identité (KYC chauffeur) ---

export function useIdentityVerifications(params: ListParams = {}) {
  const session = useAuthStore(s => s.sessionId)
  return useQuery({
    queryKey: ['admin', 'identity', session, params],
    gcTime: 0,
    retry: false,
    queryFn: () => identityApi.listVerifications(params),
    staleTime: 0,
    refetchOnWindowFocus: true,
  })
}

export function useReviewDocument() {
  return useMutation({
    mutationFn: identityApi.reviewDocument,
    // Une décision concurrente impose aussi de relire la file de traitement.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin', 'identity'] }),
  })
}

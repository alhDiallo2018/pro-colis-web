import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api/client'
import { useAuthStore } from '@/store/auth'

export interface Profile {
  userId: string
  companyName: string
  contactEmail: string
  address: string
  registrationNumber: string | null
  status: 'pending' | 'approved' | 'rejected'
  submittedAt: string
  reviewNote: string | null
}

export interface Plan {
  code: 'business' | 'driver'
  priceXof: number
  durationDays: number
  revision: number
  enabled: boolean
}

export interface Membership extends Plan {
  paid: boolean
  active: boolean
  expiresAt: string | null
}

export function hasProfessional(data?: ProfileResponse) {
  return data?.profile?.status === 'approved' && data.membership?.active === true
}

export function useDriverMembership() {
  const user = useAuthStore(s => s.user)
  return useQuery({
    queryKey: ['driver-membership', user?.id],
    queryFn: async () => (await api.get<{membership: Membership}>('/me/membership')).data.membership,
    enabled: user?.role === 'driver',
    refetchOnWindowFocus: 'always', refetchOnReconnect: 'always',
    staleTime: 10000, refetchInterval: 30000, retry: 1,
  })
}

export interface ProfileResponse {
  membership: Membership
  profile: Profile | null
  requireApproval: boolean
}

export function useBusinessProfile() {
  const user = useAuthStore(s => s.user)
  return useQuery({
    queryKey: ['business-profile', user?.id],
    queryFn: async () => (await api.get<ProfileResponse>('/business-shipper/profile')).data,
    enabled: user?.role === 'client',
    refetchOnWindowFocus: 'always', refetchOnReconnect: 'always',
    staleTime: 10000, refetchInterval: 30000, retry: 1,
  })
}

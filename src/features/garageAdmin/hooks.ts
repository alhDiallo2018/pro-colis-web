import { useMutation, useQuery } from '@tanstack/react-query'
import { useAuthStore } from '@/store/auth'
import { garageId } from '../staff/access'
import * as roles from '@/lib/api/roles'
import type { ListParams } from '@/lib/api/types'
import { queryClient } from '@/lib/queryClient'

export function useGarageParcels(params: ListParams = {}) {
  const actor = useAuthStore(s => s.user)
  const id = actor && garageId(actor)
  return useQuery({ queryKey: ['garage', 'parcels', actor?.id, id, params], enabled: !!id, queryFn: () => roles.garageParcels(params) })
}

export function useGarageDrivers() {
  const actor = useAuthStore(s => s.user)
  const id = actor && garageId(actor)
  return useQuery({ queryKey: ['garage', 'drivers', actor?.id, id], enabled: !!id, queryFn: () => roles.garageDrivers() })
}

export function useAssignDriver() {
  return useMutation({
    mutationFn: ({ parcelId, driverId }: { parcelId: string; driverId: string }) => roles.garageAssignDriver(parcelId, driverId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['garage', 'parcels'] }),
  })
}

export function useCancelGarageParcel() {
  return useMutation({
    mutationFn: ({ parcelId, reason }: { parcelId: string; reason: string }) => roles.garageCancelParcel(parcelId, reason),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['garage', 'parcels'] }),
  })
}

import { api } from './client'
import { incompleteResponse, requireLists } from './response'
import type { ListParams, Pagination } from './types'

export type IdentityStatus = 'pending' | 'approved' | 'rejected'
export type Side = 'front' | 'back'
export type Decision = 'approve' | 'reject' | 'request-info' | 'delete'
export interface DocumentType {
  code: string
  label: string
  isRequired: boolean
  appliesTo: 'driver' | 'vehicle'
}

export interface IdentityVerification {
  id: string
  status: IdentityStatus
  documentType: string | null
  label: string
  isRequired: boolean
  complete: boolean
  needsInfo: boolean
  canApprove: boolean
  documentFrontUrl: string | null
  documentBackUrl: string | null
  rejectionReason: string | null
  reviewer?: { fullName: string } | null
  reviewedAt: string | null
  createdAt: string
  updatedAt: string
  user?: { id: string; fullName: string; phone: string; isVerified: boolean }
}

export interface IdentityList {
  verifications: IdentityVerification[]
  summary: Record<IdentityStatus | 'total', number>
  pagination: Pagination
  canReview: boolean
  canDelete: boolean
}

export interface MyIdentityStatus {
  status: IdentityStatus
  isVerified: boolean
  approvedCount: number
  requiredCount: number
  documentTypes: DocumentType[]
  identity: IdentityVerification | null
  documents: IdentityVerification[]
}

const base = '/super-admin/identity-verifications'

export async function listVerifications(params: ListParams = {}): Promise<IdentityList> {
  const { data } = await api.get<IdentityList>(base, { params })
  requireLists(data, 'les vérifications', 'verifications')
  if (!data.summary || !Number.isInteger(data.pagination?.totalPages) ||
      !data.verifications.every(validDocument)) throw incompleteResponse('les vérifications')
  // Un droit absent dans une réponse ancienne ne vaut jamais autorisation.
  return { ...data, canReview: data.canReview === true, canDelete: data.canDelete === true }
}

export async function reviewDocument({
  row,
  action,
  message,
}: {
  row: IdentityVerification
  action: Decision
  message: string
}) {
  const path = base + '/' + row.id
  const updatedAt = row.updatedAt
  if (action === 'delete') return api.delete(path, { params: { updatedAt } })
  return api.post(path + '/' + action, {
    updatedAt,
    ...(action === 'reject' && { reason: message.trim() }),
    ...(action === 'request-info' && { message: message.trim() }),
  })
}

function validDocument(row: IdentityVerification) {
  return typeof row.id === 'string' && !!row.id && typeof row.updatedAt === 'string' &&
    !!row.updatedAt && typeof row.label === 'string'
}

export async function myIdentityStatus(): Promise<MyIdentityStatus> {
  const { data } = await api.get<MyIdentityStatus>('/identity/status')
  requireLists(data, 'vos documents', 'documentTypes', 'documents')
  if (!data.documentTypes.every(type => typeof type.code === 'string' && typeof type.label === 'string') ||
      !data.documents.every(validDocument) || typeof data.isVerified !== 'boolean' ||
      !Number.isInteger(data.requiredCount) || !Number.isInteger(data.approvedCount)) {
    throw incompleteResponse('vos documents')
  }
  return data
}

// Reconstituer une route interne évite d'envoyer le jeton à une ancienne URL publique.
export async function readImage(row: IdentityVerification, side: Side, signal: AbortSignal) {
  const path = '/identity/documents/' + encodeURIComponent(row.id) + '/' + side
  const { data } = await api.get<Blob>(path, {
    params: { updatedAt: row.updatedAt },
    responseType: 'blob',
    signal,
  })
  return data
}

export async function uploadDocument(documentType: string, side: Side, file: File, row?: IdentityVerification) {
  const body = new FormData()
  body.append('file', file)
  body.append('documentType', documentType)
  body.append('side', side)
  if (row) {
    body.append('identityId', row.id)
    body.append('updatedAt', row.updatedAt)
  }
  return api.post('/identity/upload', body)
}

export async function removeDocument(row: IdentityVerification) {
  return api.delete('/identity/documents/' + row.id, { params: { updatedAt: row.updatedAt } })
}

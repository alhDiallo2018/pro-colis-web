import { api } from "./client";
import type { CashCollectionPoint, PaymentChannel, ListParams, Pagination, Parcel, ParcelEvent } from "./types";

export interface ParcelList {
  parcels: Parcel[];
  pagination?: Pagination;
  sent?: Parcel[];
  received?: Parcel[];
  sentTotal?: number;
  receivedTotal?: number;
}

export interface CreateParcelPayload {
  paymentChannel?: PaymentChannel;
  cashCollectionPoint?: CashCollectionPoint | null;
  requestId?: string;
  sourceDraftId?: string;
  vehicleType?: string;
  senderName: string;
  senderPhone: string;
  senderEmail?: string | null;
  receiverName: string;
  receiverPhone: string;
  receiverEmail?: string | null;
  receiverAddress?: string | null;
  description?: string | null;
  weight?: number | null;
  type?: string | null;
  departureZoneId?: string | null;
  arrivalZoneId?: string | null;
  driverId?: string | null;
  price?: number | null;
  isUrgent?: boolean;
  isInsured?: boolean;
  isFreeForBidding?: boolean;
  proposedPrice?: number | null;
  notes?: string | null;
}

export async function listMine(params: ListParams = {}): Promise<ParcelList> {
  const { data } = await api.get("/client/parcels/my-parcels", { params });
  const parcels = data.parcels ?? [];
  const sent = data.sent;
  const received = data.received;

  // L'API renvoie soit une liste unique, soit deux groupes sur les anciennes versions.
  // Ne pas classer arbitrairement la liste unique comme « reçue ».
  return {
    parcels:
      sent || received ? [...(sent ?? []), ...(received ?? [])] : parcels,
    pagination: data.pagination,
    sent,
    received,
    sentTotal: data.sentTotal,
    receivedTotal: data.receivedTotal,
  };
}

export async function listSent(params: ListParams = {}): Promise<ParcelList> {
  const { data } = await api.get("/client/parcels/my-parcels", {
    params: { ...params, filter: "sent" },
  });
  return { parcels: data.parcels ?? [], pagination: data.pagination };
}

export async function listReceived(
  params: ListParams = {},
): Promise<ParcelList> {
  const { data } = await api.get("/client/parcels/my-parcels", {
    params: { ...params, filter: "received" },
  });
  return { parcels: data.parcels ?? [], pagination: data.pagination };
}

export async function getClientParcel(parcelId: string): Promise<Parcel> {
  const { data } = await api.get(`/client/parcels/${parcelId}`);
  return data.parcel;
}

/** Garage admin : détail d'un colis de la zone. */
export async function getParcel(parcelId: string): Promise<Parcel> {
  const { data } = await api.get(`/garage-admin/parcels/${parcelId}`);
  return data.parcel ?? data.data;
}

/** The recipient's delivery code (proof of receipt), visible to the sender. */
export async function deliveryCode(parcelId: string): Promise<string> {
  const { data } = await api.get(`/client/parcels/${parcelId}/delivery-code`);
  return data.code as string;
}

export async function create(payload: CreateParcelPayload): Promise<Parcel> {
  const { data } = await api.post("/client/parcels/create", payload);
  return data.parcel;
}

export interface BulkCreateRowResult {
  success: boolean;
  message?: string;
  parcelId?: string;
  trackingNumber?: string;
}

export interface BulkCreateResponse {
  results: BulkCreateRowResult[];
  createdCount: number;
  failedCount: number;
}

export interface BulkParcelPayload {
  receiverEmail?: string;
  requestId: string;
  departureZoneId: string;
  arrivalZoneId: string;
  isFreeForBidding: boolean;
  receiverName: string;
  receiverPhone: string;
  description: string;
  weight: number;
  receiverAddress?: string | null;
}

/** L’ordre des lignes est conservé pour identifier les erreurs de publication. */
export async function bulkCreate(parcels: BulkParcelPayload[]): Promise<BulkCreateResponse> {
  const { data } = await api.post("/client/parcels/bulk-create", { parcels });
  const results: BulkCreateRowResult[] = Array.isArray(data?.results)
    ? data.results.map((r: Record<string, unknown>) => ({
        success: r.success === true,
        message: typeof r.message === "string" ? r.message : undefined,
        parcelId: typeof r.parcelId === "string" ? r.parcelId : undefined,
        trackingNumber: typeof r.trackingNumber === "string" ? r.trackingNumber : undefined,
      }))
    : [];
  return {
    results,
    createdCount: typeof data?.createdCount === "number" ? data.createdCount : results.filter((r) => r.success).length,
    failedCount: typeof data?.failedCount === "number" ? data.failedCount : results.filter((r) => !r.success).length,
  };
}

/**
 * Champs qu'un client peut corriger tant que le colis n'est pas engagé.
 * Miroir de `PARCEL_EDITABLE_*_FIELDS` côté API : tout autre champ est ignoré
 * par le serveur.
 */
export interface UpdateParcelPayload {
  receiverName?: string;
  receiverPhone?: string;
  receiverEmail?: string | null;
  receiverAddress?: string | null;
  description?: string;
  notes?: string | null;
  weight?: number | null;
  type?: string | null;
  price?: number | null;
  proposedPrice?: number | null;
  isUrgent?: boolean;
  isInsured?: boolean;
  departureZoneId?: string | null;
  arrivalZoneId?: string | null;
  paymentMethod?: string | null;
  paymentChannel?: string | null;
  cashCollectionPoint?: string | null;
}

/**
 * Modifier un colis. L'API refuse (409) dès qu'un chauffeur est assigné, qu'une
 * offre est acceptée ou qu'un paiement est engagé : côté web, `isParcelEditable`
 * masque l'action en amont, mais l'erreur reste possible en cas de course.
 */
export async function update(
  parcelId: string,
  payload: UpdateParcelPayload,
): Promise<Parcel> {
  const { data } = await api.put(`/client/parcels/${parcelId}`, payload);
  return data.parcel ?? data.data;
}

// Ce point d’entrée reste disponible quand la course est déjà affectée.
export async function setPaymentChannel(
  parcelId: string,
  paymentChannel: PaymentChannel,
  cashCollectionPoint: CashCollectionPoint,
): Promise<Parcel> {
  const { data } = await api.patch(`/parcels/${parcelId}/payment-channel`, {
    paymentChannel,
    ...(paymentChannel === "cash" ? { cashCollectionPoint } : {}),
  });
  return data.parcel;
}

export async function cancel(
  parcelId: string,
  reason?: string,
): Promise<Parcel> {
  const { data } = await api.post(`/client/parcels/${parcelId}/cancel`, {
    reason,
  });
  return data.parcel;
}

export async function listFree(params: ListParams = {}): Promise<ParcelList> {
  const { data } = await api.get("/public/parcels/free", { params });
  return {
    parcels: data.parcels ?? data.data ?? [],
    pagination: data.pagination,
  };
}

export async function track(trackingNumber: string): Promise<Parcel> {
  const { data } = await api.get(`/public/parcels/track/${trackingNumber}`);

  // Le backend renvoie la position du chauffeur comme champ « frère » du colis
  // (`{ parcel, events, driverLocation }`), pas imbriqué dans `parcel`. On la
  // fusionne pour que l'écran de suivi puisse la lire via `parcel.driverLocation`
  // sans inventer de coordonnées : si l'API n'en fournit pas, elle reste absente.
  const parcel = (data.parcel ?? data.data?.parcel ?? data.data) as
    Parcel | undefined;
  if (!parcel) return parcel as unknown as Parcel;

  const driverLocation = data.driverLocation ?? data.data?.driverLocation;
  if (driverLocation != null && !parcel.driverLocation) {
    parcel.driverLocation = driverLocation;
  }
  return parcel;
}

/**
 * Recherche transverse (GET /search/parcels) sur le numéro de suivi, le nom de
 * l'expéditeur et celui du destinataire. Le périmètre est appliqué par l'API
 * selon le rôle : un client ne voit que ses envois, un chauffeur ses missions.
 */
export async function search(params: {
  q?: string;
  status?: string;
}): Promise<Parcel[]> {
  const { data } = await api.get("/search/parcels", { params });
  return (data.parcels ?? data.data ?? []) as Parcel[];
}

export async function timeline(parcelId: string): Promise<ParcelEvent[]> {
  const { data } = await api.get(`/parcels/${parcelId}/timeline`);
  return data.events ?? data.timeline ?? [];
}

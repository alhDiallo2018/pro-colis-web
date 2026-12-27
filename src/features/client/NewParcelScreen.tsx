import { dispatchApi, quickVehicle } from "@/lib/api/dispatch";
import {
  submissionStore,
  creationEvent,
  type PendingParcel,
  type PendingMedia,
} from "@/lib/parcelSubmission";
import type { CreateParcelPayload } from "@/lib/api/parcels";
import { getPrefill } from "@/features/experience/api";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PaymentChoice } from "./ParcelPayment";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Button,
  Card,
  Icon,
  Input,
  Select,
  Switch,
  Textarea,
  Toast,
} from "@/ds";
import {
  DriverDiscovery,
  type NearbyDriver,
} from "@/features/transport/DriverDiscovery";
import {
  useCreateParcel,
  useDrivers,
  usePublicDriver,
  useZones,
  useZoneDrivers,
} from "./hooks";
import { ApiError } from "@/lib/api/client";
import { createPaydunyaPayment } from "@/lib/api/paydunya";
import { getClientDebtBlock } from "@/lib/clientDebt";
import {
  uploadParcelAudio,
  uploadParcelPhoto,
  uploadParcelVideo,
} from "@/lib/api/uploads";
import { useAuthStore } from "@/store/auth";
import { formatFcfa, formatWeight } from "@/lib/format";
import type { User, Zone } from "@/lib/api/types";
import { GarageSearchSelect } from "@/components/GarageSearchSelect";
import { DraftRestoreBanner } from "@/components/DraftRestoreBanner";
import { useFormDraft } from "@/lib/useFormDraft";
import { useLimits, getLimits } from "@/lib/usePublicConfig";
import { LocationInput } from "@/components/LocationInput";
import { ParcelTemplatesDialog } from "@/components/ParcelTemplatesDialog";
import type { ParcelTemplate, ParcelTemplateData } from "@/lib/parcelTemplateStore";
import { consumeAiParcelDraft } from "@/features/shared/aiDraftStore";
import { ALL_COUNTRIES } from "@/components/CountryCodePicker";
import {
  CONTACT_PICKER_PROPERTIES,
  getContactsManager,
  inferDialCode,
  isContactPickerCancellation,
  toRecipientContact,
  type ContactPickerProperty,
} from "@/lib/contactPicker";

interface PhotoItem {
  id: string;
  dataUrl: string;
  name: string;
}

interface VoiceNote {
  dataUrl: string;
  durationMs: number;
}

interface VideoItem {
  id: string;
  dataUrl: string;
  name: string;
}

type Mode = "free" | "driver" | "tiak";

const schema = z.object({
  receiverName: z.string().min(2, "Nom requis"),
  receiverPhone: z.string().min(8, "Téléphone requis"),
  receiverEmail: z
    .string()
    .email("Email invalide")
    .optional()
    .or(z.literal("")),
  receiverAddress: z.string().optional(),
  departureZoneId: z.string().min(1, `Zone de départ requise`),
  arrivalZoneId: z.string().min(1, `Zone d'arrivée requise`),
  driverId: z.string().optional(),
  description: z.string().min(1, "Description requise"),
  type: z.string().optional(),
  weight: z.coerce.number().positive("Poids requis"),
  price: z.coerce.number().nonnegative("Prix invalide").optional(),
  paymentChannel: z.enum(["cash", "platform"]).default("cash"),
  cashCollectionPoint: z.enum(["receiver_delivery", "sender_pickup"]).default("receiver_delivery"),
  isUrgent: z.boolean().default(false),
  isInsured: z.boolean().default(false),
});

type FormInput = z.input<typeof schema>;
type FormOutput = z.output<typeof schema>;

/** Ce qu'on conserve d'une saisie interrompue — texte et progression, pas les médias. */
interface DraftPayload {
  values: FormInput;
  mode: Mode;
  step: number;
  maxStep: number;
  extraZones: Zone[];
}

// Must match the API's Prisma `ParcelType` enum, else create 500s.
const TYPES = [
  { value: "document", label: "Document" },
  { value: "package", label: "Colis standard" },
  { value: "fragile", label: "Fragile" },
  { value: "perishable", label: "Alimentaire / Périssable" },
  { value: "valuable", label: "Objet de valeur" },
];

const STEPS = ["Destinataire", "Livraison", "Colis", "Récap"];

const required = (label: string): ReactNode => (
  <>
    {label} <span style={{ color: "var(--color-danger)" }}>*</span>
  </>
);

export function NewParcelScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const limits = useLimits();
  const zones = useZones();
  const drivers = useDrivers();
  const createParcel = useCreateParcel();

  // Préselection depuis la fiche chauffeur (`/client/nouveau?driver=<id>`).
  const preselectedDriverId = searchParams.get("driver");
  const preselectedDriverQ = usePublicDriver(preselectedDriverId ?? undefined);

  const [nearbyDriver, setNearbyDriver] = useState<NearbyDriver | null>(null);
  const [vehicleType, setVehicleType] = useState("");
  const [step, setStep] = useState(0);
  const [maxStep, setMaxStep] = useState(0);
  const sourceId = searchParams.get("source");
  const sourceDraft = searchParams.get("draft");
  const recipientId = searchParams.get("recipient");
  const [prefill, setPrefill] = useState<Record<string, unknown> | null>(null);
  const [prefillError, setPrefillError] = useState("");
  const [prefillApplied, setPrefillApplied] = useState(false);
  useEffect(() => {
    let active = true;
    if (sourceId || sourceDraft || recipientId)
      getPrefill(
        sourceId ? "repeat" : sourceDraft ? "draft" : "recipient",
        (sourceId || sourceDraft || recipientId)!,
      )
        .then((data) => {
          if (active) setPrefill(data);
        })
        .catch((e) => {
          if (active) setPrefillError(e.message);
        });
    return () => {
      active = false;
    };
  }, [sourceId, sourceDraft, recipientId]);
  const [mode, setMode] = useState<Mode>(searchParams.get("mode") === "tiak" ? "tiak" : "free");
  const [driverError, setDriverError] = useState<string | null>(null);
  const [contactPickerAvailable, setContactPickerAvailable] = useState(false);
  const [contactPickerProperties, setContactPickerProperties] = useState<
    ContactPickerProperty[]
  >([...CONTACT_PICKER_PROPERTIES]);
  const [selectingContact, setSelectingContact] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [voice, setVoice] = useState<VoiceNote | null>(null);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [uploading, setUploading] = useState(false);
  // Once the parcel is created we keep its id so a second submit can never
  // create a duplicate — it just takes the user to the existing parcel.
  const [pendingSubmission, setPendingSubmission] =
    useState<PendingParcel | null>(null);
  const [pendingMedia, setPendingMedia] = useState<PendingMedia[] | null>(null);
  const [submissionReady, setSubmissionReady] = useState(false);
  const mediaLoaded = useRef(false);
  const [attemptId] = useState(() => crypto.randomUUID());
  const submissionBusy = useRef(false);
  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    submissionStore<PendingParcel>(`pending:${user.id}`, "get")
      .then((p) => {
        if (active) {
          if (p) {
            setPendingSubmission(p);
            setCreatedId(p.parcelId ?? null);
          }
          setSubmissionReady(true);
        }
      })
      .catch(() => {
        if (active)
          setMediaError(
            "La reprise locale est indisponible. Rechargez la page avant de publier.",
          );
      });
    submissionStore<{ items: PendingMedia[]; savedAt: number }>(
      `media:${user.id}`,
      "get",
    )
      .then((p) => {
        if (active) {
          if (p && Date.now() - p.savedAt < 7 * 86400000 && p.items.length)
            setPendingMedia(p.items);
          else mediaLoaded.current = true;
        }
      })
      .catch(() => {
        mediaLoaded.current = true;
      });
    return () => {
      active = false;
    };
  }, [user?.id]);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [debtPaymentLoading, setDebtPaymentLoading] = useState(false);
  const [debtPaymentError, setDebtPaymentError] = useState<string | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);

  const {
    register,
    setError: setFieldError,
    handleSubmit,
    trigger,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(schema),
    defaultValues: { paymentChannel: "cash", cashCollectionPoint: "receiver_delivery", isUrgent: false, isInsured: false },
  });

  // Choix par localité : on charge les chauffeurs desservant la zone de départ
  // (endpoint `/public/drivers/zone/:zoneId`) en plus du catalogue général.
  const departureZoneId = watch("departureZoneId");
  const zoneDriversQ = useZoneDrivers(departureZoneId);

  // Zones résolues à la volée depuis Google Places (créées en "pending" côté API),
  // ajoutées à la liste pour être immédiatement sélectionnables par le créateur.
  const [extraZones, setExtraZones] = useState<Zone[]>([]);
  const zoneList = [...(zones.data ?? []), ...extraZones];

  // Brouillon automatique : une sortie par inadvertance ne doit pas coûter
  // toute la saisie. Seul le texte est conservé — les pièces jointes vivent en
  // data-URL et satureraient le stockage local (voir `lib/formDraft.ts`).
  const formValues = watch();
  const draft = useFormDraft<DraftPayload>({
    slot: "colis",
    values: { values: formValues, mode, step, maxStep, extraZones },
    hasContent: Boolean(
      formValues.receiverName ||
      formValues.receiverPhone ||
      formValues.description ||
      formValues.departureZoneId ||
      formValues.arrivalZoneId,
    ),
    paused: Boolean(createdId),
  });

  useEffect(() => {
    if (
      !user?.id ||
      !mediaLoaded.current ||
      pendingMedia ||
      pendingSubmission ||
      createdId
    )
      return;
    const items: PendingMedia[] = [
      ...photos.map((p) => ({
        id: p.id,
        kind: "photo" as const,
        name: p.name,
        data: p.dataUrl,
      })),
      ...videos.map((v) => ({
        id: v.id,
        kind: "video" as const,
        name: v.name,
        data: v.dataUrl,
      })),
      ...(voice
        ? [
            {
              id: "voice",
              kind: "audio" as const,
              name: "note-vocale.webm",
              data: voice.dataUrl,
            },
          ]
        : []),
    ];
    const timer = setTimeout(() => {
      submissionStore(`media:${user.id}`, "put", {
        items,
        savedAt: Date.now(),
      }).catch(() =>
        setMediaError(
          "Les pièces jointes ne peuvent pas être conservées sur cet appareil.",
        ),
      );
    }, 400);
    return () => clearTimeout(timer);
  }, [
    photos,
    videos,
    voice,
    user?.id,
    pendingMedia,
    pendingSubmission,
    createdId,
  ]);

  const creationStarted = Boolean(
    formValues.receiverName || formValues.description,
  );
  useEffect(() => {
    if (creationStarted) creationEvent(attemptId, "creation_started");
  }, [creationStarted, attemptId]);

  const restoreDraft = () => {
    const saved = draft.restore();
    if (!saved) return;
    // `setValue` champ par champ : `reset` écraserait aussi les champs que le
    // brouillon ne porte pas (défauts du schéma).
    for (const [key, value] of Object.entries(saved.values)) {
      if (value === undefined) continue;
      setValue(key as keyof FormInput, value as never);
    }
    setExtraZones(saved.extraZones ?? []);
    setMode(saved.mode);
    setMaxStep(saved.maxStep);
    setStep(saved.step);
  };
  const zoneLabel = (id?: string) => {
    const z = zoneList.find((x) => x.id === id);
    return z ? (z.city ?? z.name) : "—";
  };

  const addResolvedZone = (z: Zone) =>
    setExtraZones((prev) => [...prev.filter((x) => x.id !== z.id), z]);

  // Union dédoublonnée des chauffeurs de la zone de départ, du catalogue général
  // et de l'éventuel chauffeur présélectionné depuis sa fiche.
  const allDrivers = useMemo(() => {
    const seen = new Set<string>();
    const list: User[] = [];
    const push = (d: User) => {
      if (!d || seen.has(d.id)) return;
      seen.add(d.id);
      list.push(d);
    };
    // Chauffeurs pertinents pour la zone de départ en premier.
    (zoneDriversQ.data ?? []).forEach(push);
    (drivers.data ?? []).forEach(push);
    if (preselectedDriverQ.data) push(preselectedDriverQ.data);
    return list;
  }, [zoneDriversQ.data, drivers.data, preselectedDriverQ.data]);

  const selectedDriver =
    nearbyDriver ?? allDrivers.find((d) => d.id === watch("driverId"));

  // Arrivée depuis une fiche chauffeur : on pré-sélectionne le chauffeur et on
  // place l'utilisateur sur l'étape du trajet.
  useEffect(() => {
    if (!preselectedDriverId) return;
    setMode("driver");
    setValue("driverId", preselectedDriverId);
    setStep(1);
    setMaxStep((m) => Math.max(m, 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedDriverId]);

  // Arrivée depuis l'Assistant IA : on consomme le brouillon stocké en
  // sessionStorage (usage unique) et on applique les champs disponibles.
  // Attend que les zones soient chargées pour résoudre senderCity/receiverCity.
  const aiApplied = useRef(false);
  useEffect(() => {
    if (aiApplied.current) return;
    if (searchParams.get("from") !== "ai") return;
    if (!zones.data) return;
    const draft = consumeAiParcelDraft();
    aiApplied.current = true;
    if (!draft) return;
    const matchZone = (city: string | null) => {
      if (!city) return null;
      const norm = city.trim().toLowerCase();
      return (
        zones.data!.find(
          (z) =>
            (z.city ?? "").toLowerCase() === norm ||
            z.name.toLowerCase() === norm,
        ) ?? null
      );
    };
    if (draft.receiverName) setValue("receiverName", draft.receiverName);
    if (draft.receiverPhone) setValue("receiverPhone", draft.receiverPhone);
    if (draft.weightKg != null && draft.weightKg > 0)
      setValue("weight", draft.weightKg);
    if (draft.type) setValue("type", draft.type);
    if (draft.isUrgent) setValue("isUrgent", true);
    if (draft.notes) setValue("description", draft.notes);
    const depZone = matchZone(draft.senderCity);
    if (depZone) setValue("departureZoneId", depZone.id);
    const arrZone = matchZone(draft.receiverCity);
    if (arrZone) setValue("arrivalZoneId", arrZone.id);
  }, [searchParams, zones.data, setValue]);

  const accountDialCode = inferDialCode(
    user?.phone,
    ALL_COUNTRIES.map((country) => country.dialCode),
  );

  useEffect(() => {
    const manager = getContactsManager();
    if (!manager) return;

    setContactPickerAvailable(true);
    if (!manager.getProperties) return;

    let active = true;
    // La vérification se fait avant le clic pour que select() conserve le geste
    // utilisateur exigé par les navigateurs mobiles.
    manager
      .getProperties()
      .then((properties) => {
        if (!active) return;
        const supported = CONTACT_PICKER_PROPERTIES.filter((property) =>
          properties.includes(property),
        );
        setContactPickerProperties(supported);
        setContactPickerAvailable(supported.includes("tel"));
      })
      .catch(() => {
        // Certains navigateurs exposent select() sans getProperties() fiable.
        // Les propriétés usuelles restent alors utilisées au moment du clic.
      });

    return () => {
      active = false;
    };
  }, []);

  const goTo = (s: number) => {
    setStep(s);
    setMaxStep((m) => Math.max(m, s));
  };

  function checkTiakPrice(price: number) {
    if (mode === "tiak" && !quickVehicle(Number(watch("weight")))) {
      setFieldError("weight", { message: "Pour la livraison rapide, indiquez un poids positif de 100 kg maximum." });
      return false;
    }
    if (mode !== "tiak" || (Number.isInteger(price) && price > 0 && price <= 100000000)) return true;
    setFieldError("price", { message: "Indiquez un prix de 1 à 100 000 000 FCFA." });
    return false;
  }

  const validateStep = async (s: number) => {
    if (s === 0)
      return trigger(["receiverName", "receiverPhone", "receiverEmail"]);
    if (s === 1) {
      const ok = await trigger(["departureZoneId", "arrivalZoneId"]);
      if (mode === "driver" && !watch("driverId")) {
        setDriverError("Choisissez un chauffeur ou publiez une annonce.");
        return false;
      }
      setDriverError(null);
      return ok;
    }
    if (s === 2) {
      const ok = await trigger(["description", "weight", "price"]);
      return checkTiakPrice(Number(watch("price"))) && ok;
    }
    return true;
  };

  const next = async () => {
    if (await validateStep(step)) goTo(Math.min(step + 1, STEPS.length - 1));
  };
  const back = () => setStep((s) => Math.max(s - 1, 0));

  const chooseMode = (m: Mode) => {
    setMode(m);
    setDriverError(null);
    if (m !== "driver") setValue("driverId", "");
  };

  // Snapshot du formulaire courant — utilisé pour « Enregistrer comme modèle »
  // dans la boîte de dialogue des templates. On ne capture que les champs
  // textuels (comme sur mobile) : les pièces jointes restent hors modèle.
  const templateDraft: ParcelTemplateData = {
    departureZoneId: formValues.departureZoneId ?? null,
    arrivalZoneId: formValues.arrivalZoneId ?? null,
    receiverName: formValues.receiverName ?? "",
    receiverPhone: formValues.receiverPhone ?? "",
    receiverEmail: formValues.receiverEmail ?? "",
    receiverAddress: formValues.receiverAddress ?? "",
    description: formValues.description ?? "",
    weight: formValues.weight != null ? String(formValues.weight) : "",
    type: formValues.type ?? "",
    insurance: Boolean(formValues.isInsured),
    paymentChannel: formValues.paymentChannel,
    cashCollectionPoint: formValues.cashCollectionPoint,
    urgent: Boolean(formValues.isUrgent),
    price: formValues.price != null ? String(formValues.price) : "",
    priceEdited: formValues.price != null,
    mode,
    driverId: formValues.driverId ?? null,
  };

  const applyTemplate = (template: ParcelTemplate) => {
    const data = template.data ?? {};
    const trySetString = (field: keyof FormInput, value: string | undefined) => {
      if (value == null) return;
      setValue(field, value as never);
    };
    trySetString("receiverName", data.receiverName);
    trySetString("receiverPhone", data.receiverPhone);
    trySetString("receiverEmail", data.receiverEmail);
    trySetString("receiverAddress", data.receiverAddress);
    trySetString("description", data.description);
    if (data.departureZoneId) setValue("departureZoneId", data.departureZoneId);
    if (data.arrivalZoneId) setValue("arrivalZoneId", data.arrivalZoneId);
    if (data.type) setValue("type", data.type);
    if (data.weight && Number.isFinite(Number(data.weight))) setValue("weight", data.weight as never);
    if (data.price && Number.isFinite(Number(data.price))) setValue("price", data.price as never);
    setValue("paymentChannel", data.paymentChannel === "platform" ? "platform" : "cash");
    setValue("cashCollectionPoint", data.cashCollectionPoint === "sender_pickup" ? "sender_pickup" : "receiver_delivery");
    setValue("isUrgent", Boolean(data.urgent) as never);
    setValue("isInsured", Boolean(data.insurance) as never);
    if (data.mode === "free" || data.mode === "driver" || data.mode === "tiak") {
      setMode(data.mode);
      if (data.mode === "driver" && data.driverId) setValue("driverId", data.driverId);
      else setValue("driverId", "");
    }
    setTemplatesOpen(false);
  };

  const chooseRecipientFromContacts = async () => {
    const manager = getContactsManager();
    if (!manager) {
      setContactError(
        "Le carnet de contacts n'est pas disponible sur ce navigateur.",
      );
      return;
    }

    setSelectingContact(true);
    setContactError(null);
    try {
      const contacts = await manager.select(contactPickerProperties, {
        multiple: false,
      });
      const selected = contacts[0];
      if (!selected) return;

      const recipient = toRecipientContact(selected, accountDialCode);
      if (recipient.name) {
        setValue("receiverName", recipient.name, {
          shouldDirty: true,
          shouldValidate: true,
        });
      }
      if (recipient.email) {
        setValue("receiverEmail", recipient.email, {
          shouldDirty: true,
          shouldValidate: true,
        });
      }
      if (recipient.phone) {
        setValue("receiverPhone", recipient.phone, {
          shouldDirty: true,
          shouldValidate: true,
        });
      } else {
        setContactError(
          "Le contact sélectionné ne contient aucun numéro de téléphone.",
        );
      }
    } catch (error) {
      if (!isContactPickerCancellation(error)) {
        setContactError(
          "Impossible d'ouvrir les contacts. Vérifiez l'autorisation du navigateur.",
        );
      }
    } finally {
      setSelectingContact(false);
    }
  };

  const resumeSubmission = async (pending: PendingParcel) => {
    if (!user?.id || !submissionReady || submissionBusy.current) return;
    submissionBusy.current = true;
    setUploading(true);
    setMediaError(null);
    const key = `pending:${user.id}`;
    const checkAccount = () => {
      if (useAuthStore.getState().user?.id !== user.id)
        throw new Error("La session a changé. Rouvrez votre espace.");
    };
    try {
      await submissionStore(key, "put", pending);
      setPendingSubmission({ ...pending });
      if (!pending.parcelId) {
        creationEvent(pending.requestId, "creation_submitted");
        const parcel = await createParcel.mutateAsync({
          ...pending.payload,
          requestId: pending.requestId,
        });
        checkAccount();
        pending.parcelId = parcel.id;
        setCreatedId(parcel.id);
        await submissionStore(key, "put", pending);
        creationEvent(pending.requestId, "creation_completed");
      }
      for (const item of pending.media) {
        checkAccount();
        if (item.sent) continue;
        const send =
          item.kind === "photo"
            ? uploadParcelPhoto
            : item.kind === "video"
              ? uploadParcelVideo
              : uploadParcelAudio;
        await send(item.data, item.name, pending.parcelId, item.id);
        checkAccount();
        item.sent = true;
        await submissionStore(key, "put", pending);
        setPendingSubmission({ ...pending, media: [...pending.media] });
      }
      // Proposer la course uniquement après envoi des pièces. Une coupure
      // doit laisser le client sur le colis existant, jamais le recréer.
      checkAccount();
      let retrySearch = false;
      if (pending.tiak) {
        try {
          const existing = await dispatchApi.read(pending.parcelId);
          if (!existing) await dispatchApi.start(pending.parcelId, Number(pending.payload.price), pending.payload.vehicleType);
        } catch {
          retrySearch = true;
        }
        checkAccount();
      }
      await submissionStore(key, "delete");
      await submissionStore(`media:${user.id}`, "delete");
      draft.clear();
      setPendingSubmission(null);
      navigate(`/client/colis/${pending.parcelId}${retrySearch ? "?recherche=verifier" : ""}`, { replace: true });
    } catch (error) {
      creationEvent(pending.requestId, "creation_failed");
      // Un refus explicite de validation autorise la correction du formulaire.
      // Une panne réseau garde intégralement la demande initiale et sa clé.
      if (
        !pending.parcelId &&
        error instanceof ApiError &&
        [400, 422].includes(error.status)
      ) {
        await submissionStore(key, "delete");
        setPendingSubmission(null);
      }
      setMediaError(
        pending.parcelId
          ? "Colis créé. Reprenez les pièces jointes restantes ; le colis ne sera pas republié."
          : (error as Error).message,
      );
    } finally {
      submissionBusy.current = false;
      setUploading(false);
    }
  };
  const doCreate = handleSubmit(async (values) => {
    if (!submissionReady) {
      setMediaError(
        "Vérification de la reprise en cours. Réessayez dans un instant.",
      );
      return;
    }
    if (pendingSubmission) {
      await resumeSubmission(pendingSubmission);
      return;
    }
    if (!checkTiakPrice(Number(values.price))) {
      goTo(2);
      return;
    }
    const payload: CreateParcelPayload = {
      ...values,
      senderName: user?.fullName ?? "",
      senderPhone: user?.phone ?? "",
      senderEmail: user?.email ?? null,
      receiverEmail: values.receiverEmail || null,
      driverId: mode === "driver" ? values.driverId || null : null,
      vehicleType: mode === "tiak" ? quickVehicle(values.weight)?.type : mode === "driver" ? vehicleType || undefined : undefined,
      isFreeForBidding: mode === "free",
      weight: values.weight ?? null,
      cashCollectionPoint: values.paymentChannel === "cash" ? values.cashCollectionPoint : null,
      price: values.price ?? null,
      proposedPrice: mode === "tiak" ? values.price : undefined,
      ...(sourceDraft && prefillApplied ? { sourceDraftId: sourceDraft } : {}),
    };
    const media: PendingMedia[] = [
      ...photos.map((p) => ({
        id: crypto.randomUUID(),
        kind: "photo" as const,
        name: p.name,
        data: p.dataUrl,
      })),
      ...videos.map((v) => ({
        id: crypto.randomUUID(),
        kind: "video" as const,
        name: v.name,
        data: v.dataUrl,
      })),
      ...(voice
        ? [
            {
              id: crypto.randomUUID(),
              kind: "audio" as const,
              name: "note-vocale.webm",
              data: voice.dataUrl,
            },
          ]
        : []),
    ];
    await resumeSubmission({
      requestId: attemptId,
      tiak: mode === "tiak",
      payload,
      media,
      savedAt: Date.now(),
    });
  });

  const onFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step < STEPS.length - 1) next();
    else void doCreate();
  };

  const debtBlock = getClientDebtBlock(createParcel.error);
  const payableDebt = debtBlock?.debts.find((debt) => debt.remaining > 0);
  const apiError =
    !debtBlock && createParcel.error instanceof ApiError
      ? createParcel.error.message
      : null;
  const submitting = createParcel.isPending || uploading;

  const payOldestPenalty = async () => {
    if (!payableDebt || debtPaymentLoading) return;
    setDebtPaymentLoading(true);
    setDebtPaymentError(null);
    try {
      // La dette est réglée directement par PayDunya : aucun wallet client
      // n'est impliqué et le brouillon reste disponible après le retour.
      const result = await createPaydunyaPayment("penalty_debt", {
        debtId: payableDebt.id,
        amount: payableDebt.remaining,
      });
      window.location.href = result.paymentUrl;
    } catch (error) {
      setDebtPaymentError(
        error instanceof ApiError
          ? error.message
          : "Impossible de démarrer le paiement de la pénalité.",
      );
      setDebtPaymentLoading(false);
    }
  };

  return (
    <div className="cm-newparcel-page">
      {/* Header — Citymapper hero compact */}
      <div className="cm-newparcel-head">
        <button
          type="button"
          className="cm-newparcel-head-back"
          aria-label="Retour"
          onClick={() => navigate(-1)}
        >
          <Icon name="arrow_back" size={22} />
        </button>
        <div className="cm-newparcel-head-body">
          <h1>Nouvelle annonce</h1>
          <p className="cm-newparcel-head-sub">
            Publiez votre colis en {STEPS.length} étapes · suivi étape {step + 1} sur {STEPS.length}
          </p>
        </div>
      </div>

      {pendingSubmission && (
        <Card>
          <p>
            {pendingSubmission.parcelId
              ? "Colis créé : pièces jointes à terminer."
              : "Une publication attend sa confirmation."}
          </p>
          <p>
            La reprise utilise la demande déjà enregistrée, sans nouvelle
            publication.
          </p>
          <Button
            loading={uploading}
            onClick={() => resumeSubmission(pendingSubmission)}
          >
            Reprendre l’envoi (
            {pendingSubmission.media.filter((m) => m.sent).length}/
            {pendingSubmission.media.length} pièces jointes)
          </Button>
        </Card>
      )}
      {pendingMedia && !pendingSubmission && (
        <Card>
          <p>Des pièces jointes ont été conservées sur cet appareil.</p>
          <Button
            onClick={() => {
              setPhotos(
                pendingMedia
                  .filter((m) => m.kind === "photo")
                  .map((m) => ({ id: m.id, name: m.name, dataUrl: m.data })),
              );
              setVideos(
                pendingMedia
                  .filter((m) => m.kind === "video")
                  .map((m) => ({ id: m.id, name: m.name, dataUrl: m.data })),
              );
              const audio = pendingMedia.find((m) => m.kind === "audio");
              if (audio) setVoice({ dataUrl: audio.data, durationMs: 0 });
              setPendingMedia(null);
              mediaLoaded.current = true;
            }}
          >
            Restaurer les pièces jointes
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setPendingMedia(null);
              mediaLoaded.current = true;
              if (user?.id) void submissionStore(`media:${user.id}`, "delete");
            }}
          >
            Ignorer
          </Button>
        </Card>
      )}
      {prefillError && <Toast tone="error" message={prefillError} />}
      {prefill && !prefillApplied && (
        <Card>
          <p>
            Reprendre les coordonnées et la description de cet envoi ? Vous
            pourrez tout modifier. Le chauffeur et le prix seront à choisir à
            nouveau.
          </p>
          <Button
            type="button"
            onClick={() => {
              for (const [key, value] of Object.entries(prefill))
                if (value !== null)
                  setValue(key as keyof FormInput, value as never);
              setMode("free");
              setValue("driverId", "");
              setValue("price", undefined);
              setStep(0);
              setMaxStep(0);
              setPrefillApplied(true);
            }}
          >
            Utiliser ces informations
          </Button>
        </Card>
      )}
      {prefillApplied && (
        <p role="status">
          Informations reprises. Vérifiez chaque étape avant de publier.
        </p>
      )}
      {draft.pending && (
        <DraftRestoreBanner
          savedAt={draft.pending.savedAt}
          onRestore={restoreDraft}
          onDiscard={draft.discard}
          note="Les pièces jointes conservées sur cet appareil se restaurent séparément."
        />
      )}

      <Stepper current={step} maxStep={maxStep} onJump={goTo} />

      {user?.id && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            icon="bookmarks"
            onClick={() => setTemplatesOpen(true)}
          >
            Mes modèles
          </Button>
        </div>
      )}

      {templatesOpen && user?.id && (
        <ParcelTemplatesDialog
          ownerId={user.id}
          currentDraft={templateDraft}
          onClose={() => setTemplatesOpen(false)}
          onApply={applyTemplate}
        />
      )}

      <form
        onSubmit={onFormSubmit}
        style={{ display: "flex", flexDirection: "column", gap: 18 }}
      >
        <Card>
          {/* STEP 0 — Destinataire */}
          {step === 0 && (
            <StepBody
              n={1}
              title="Qui reçoit le colis ?"
              hint="Les coordonnées du destinataire à l'arrivée."
            >
              {contactPickerAvailable && (
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 8 }}
                >
                  <Button
                    type="button"
                    block
                    variant="secondary"
                    icon="contact_phone"
                    loading={selectingContact}
                    onClick={chooseRecipientFromContacts}
                  >
                    Choisir dans mes contacts
                  </Button>
                  <p
                    style={{
                      margin: 0,
                      fontSize: "var(--fs-xs)",
                      color: "var(--text-muted)",
                      textAlign: "center",
                    }}
                  >
                    Vous choisissez les informations à partager avec
                    SendProcolis.
                  </p>
                </div>
              )}
              {contactError && (
                <Toast
                  tone="error"
                  message={contactError}
                  onClose={() => setContactError(null)}
                />
              )}
              <Input
                label={required("Nom du destinataire")}
                icon="person"
                placeholder="Ex : Awa Ndiaye"
                autoComplete="name"
                error={errors.receiverName?.message}
                {...register("receiverName")}
              />
              <Input
                label={required("Téléphone")}
                icon="call"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+221 77 000 00 00"
                error={errors.receiverPhone?.message}
                {...register("receiverPhone")}
              />
              <Input
                label="Email du destinataire"
                icon="mail"
                type="email"
                autoComplete="email"
                placeholder="exemple@email.com"
                error={errors.receiverEmail?.message}
                {...register("receiverEmail")}
              />
              <LocationInput
                label="Adresse de livraison"
                icon="home"
                placeholder="Quartier, repère… (optionnel)"
                value={watch("receiverAddress") ?? ""}
                onChange={(val) => setValue("receiverAddress", val)}
              />
            </StepBody>
          )}

          {/* STEP 1 — Livraison (trajet + mode) */}
          {step === 1 && (
            <StepBody
              n={2}
              title="Trajet & mode de livraison"
              hint="D'où part le colis, où il arrive, et comment il est pris en charge."
            >
              <GarageSearchSelect
                label={required("Zone de départ")}
                icon="garage"
                placeholder={
                  zones.isLoading ? "Chargement…" : "Rechercher une zone..."
                }
                zones={zoneList}
                value={watch("departureZoneId") ?? ""}
                onChange={(id) =>
                  setValue("departureZoneId", id, { shouldValidate: true })
                }
                onAddNew={(z) => {
                  addResolvedZone(z);
                  setValue("departureZoneId", z.id, { shouldValidate: true });
                }}
                error={errors.departureZoneId?.message}
              />
              <GarageSearchSelect
                label={required(`Zone d'arrivée`)}
                icon="pin_drop"
                placeholder={
                  zones.isLoading ? "Chargement…" : "Rechercher une zone..."
                }
                zones={zoneList}
                value={watch("arrivalZoneId") ?? ""}
                onChange={(id) =>
                  setValue("arrivalZoneId", id, { shouldValidate: true })
                }
                onAddNew={(z) => {
                  addResolvedZone(z);
                  setValue("arrivalZoneId", z.id, { shouldValidate: true });
                }}
                error={errors.arrivalZoneId?.message}
              />

              {watch("departureZoneId") && watch("arrivalZoneId") && (
                <RoutePill
                  from={zoneLabel(watch("departureZoneId"))}
                  to={zoneLabel(watch("arrivalZoneId"))}
                />
              )}

              <div style={{ marginTop: 4 }}>
                <FieldLabel>Mode de livraison</FieldLabel>
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 10 }}
                >
                  <ModeOption
                    selected={mode === "tiak"}
                    onClick={() => chooseMode("tiak")}
                    icon="two_wheeler"
                    title="Trouver un Tiak-Tiak"
                    desc="Moto, tricycle ou camion selon le poids. Le premier chauffeur qui accepte prend la course."
                  />
                  <ModeOption
                    selected={mode === "free"}
                    onClick={() => chooseMode("free")}
                    icon="campaign"
                    title="Publier une annonce"
                    desc="Les chauffeurs proposent un prix, vous choisissez la meilleure offre."
                  />
                  <ModeOption
                    selected={mode === "driver"}
                    onClick={() => chooseMode("driver")}
                    icon="local_shipping"
                    title="Confier à un chauffeur"
                    desc="Choisissez un chauffeur : il pourra accepter, refuser ou négocier votre prix."
                  />
                </div>
              </div>

              {mode === "driver" && (
                <div>
                  <FieldLabel>{required("Chauffeur")}</FieldLabel>
                  <DriverDiscovery
                    zone={zoneList.find((z) => z.id === departureZoneId)}
                    weight={Number(watch("weight")) || undefined}
                    onWeight={(weight) => setValue("weight", weight)}
                    value={watch("driverId") ?? ""}
                    vehicleType={vehicleType}
                    onType={setVehicleType}
                    onChange={(d) => {
                      setNearbyDriver(d);
                      setValue("driverId", d?.id ?? "");
                      setDriverError(null);
                    }}
                  />
                  {driverError && (
                    <p
                      style={{
                        margin: "8px 0 0",
                        fontSize: "var(--fs-sm)",
                        color: "var(--color-danger)",
                      }}
                    >
                      {driverError}
                    </p>
                  )}
                </div>
              )}
            </StepBody>
          )}

          {/* STEP 2 — Colis */}
          {step === 2 && (
            <StepBody
              n={3}
              title="Détails du colis"
              hint="Décrivez le contenu et ajoutez des pièces jointes."
            >
              {mode === "tiak" && <p aria-live="polite">
                {quickVehicle(Number(watch("weight")))?.label ?? "Moto jusqu’à 5 kg, tricycle jusqu’à 20 kg, camion jusqu’à 100 kg."}
              </p>}
              <Select
                label="Type de colis"
                icon="category"
                placeholder="Type de colis (optionnel)"
                options={TYPES}
                value={watch("type") ?? ""}
                onChange={(e) => setValue("type", e.target.value)}
              />
              <div className="pc-field-pair" style={{ gap: 12 }}>
                <Input
                  label={required("Poids (kg)")}
                  type="number"
                  inputMode="decimal"
                  mono
                  error={errors.weight?.message}
                  {...register("weight")}
                />
                <Input
                  label="Prix proposé (FCFA)"
                  type="number"
                  inputMode="numeric"
                  mono
                  help={
                    mode === "tiak" ? "Indiquez un prix pour solliciter les chauffeurs proches." :
                    mode === "driver"
                      ? "Le montant convenu avec le chauffeur."
                      : "Indicatif — les chauffeurs peuvent surenchérir."
                  }
                  error={errors.price?.message}
                  {...register("price")}
                />
              </div>
              <Textarea
                label={required("Description")}
                placeholder="Contenu du colis, instructions…"
                maxLength={limits.parcelDescriptionMaxChars}
                error={errors.description?.message}
                {...register("description")}
              />
              <PaymentChoice
                channel={watch("paymentChannel") ?? "cash"}
                point={watch("cashCollectionPoint") ?? "receiver_delivery"}
                onChange={(channel, point) => {
                  setValue("paymentChannel", channel);
                  setValue("cashCollectionPoint", point);
                }}
              />
              <Switch
                label="Express / urgent"
                description="Livraison prioritaire"
                checked={!!watch("isUrgent")}
                onChange={(v) => setValue("isUrgent", v)}
              />
              <Switch
                label="Assurer le colis"
                description="Protection en cas de perte"
                checked={!!watch("isInsured")}
                onChange={(v) => setValue("isInsured", v)}
              />

              <div
                style={{
                  height: 1,
                  background: "var(--border-subtle)",
                  margin: "4px 0",
                }}
              />
              <PhotoCapture photos={photos} onChange={setPhotos} />
              <VideoCapture videos={videos} onChange={setVideos} />
              <VoiceNoteRecorder voice={voice} onChange={setVoice} />
            </StepBody>
          )}

          {/* STEP 3 — Récap */}
          {step === 3 && (
            <StepBody
              n={4}
              title="Vérifiez et publiez"
              hint="Vérifiez les informations avant de confirmer."
            >
              <RecapSection
                icon="person"
                title="Destinataire"
                onEdit={() => goTo(0)}
              >
                <RecapRow label="Nom" value={watch("receiverName")} />
                <RecapRow
                  label="Téléphone"
                  value={watch("receiverPhone")}
                  mono
                />
                {watch("receiverAddress") && (
                  <RecapRow label="Adresse" value={watch("receiverAddress")} />
                )}
              </RecapSection>

              <RecapSection
                icon="local_shipping"
                title="Livraison"
                onEdit={() => goTo(1)}
              >
                <RecapRow
                  label="Trajet"
                  value={`${zoneLabel(watch("departureZoneId"))} → ${zoneLabel(watch("arrivalZoneId"))}`}
                />
                <RecapRow
                  label="Mode"
                  value={
                    mode === "driver"
                      ? `Chauffeur · ${selectedDriver?.fullName ?? "—"}`
                      : mode === "tiak" ? "Tiak-Tiak · " + quickVehicle(Number(watch("weight")))?.label : "Annonce (ouverte aux offres)"
                  }
                />
                {mode === "driver" && (
                  <RecapRow
                    label="Statut"
                    value="En attente de confirmation du chauffeur"
                  />
                )}
              </RecapSection>

              <RecapSection
                icon="inventory_2"
                title="Colis"
                onEdit={() => goTo(2)}
              >
                {watch("type") && (
                  <RecapRow
                    label="Type"
                    value={
                      TYPES.find((t) => t.value === watch("type"))?.label ??
                      watch("type")
                    }
                  />
                )}
                <RecapRow
                  label="Poids"
                  value={
                    watch("weight")
                      ? formatWeight(Number(watch("weight")))
                      : "—"
                  }
                />
                <RecapRow
                  label="Prix"
                  value={
                    watch("price")
                      ? formatFcfa(Number(watch("price")))
                      : "À définir"
                  }
                />
                <RecapRow
                  label="Paiement"
                  value={watch("paymentChannel") === "platform" ? "PayDunya"
                    : watch("cashCollectionPoint") === "sender_pickup" ? "Espèces au ramassage" : "Espèces à la livraison"}
                />
                <RecapRow label="Description" value={watch("description")} />
                {(watch("isUrgent") ||
                  watch("isInsured") ||
                  photos.length > 0 ||
                  voice) && (
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 6,
                      paddingTop: 8,
                    }}
                  >
                    {watch("isUrgent") && (
                      <Chip icon="bolt" tone="danger">
                        Express
                      </Chip>
                    )}
                    {watch("isInsured") && (
                      <Chip icon="verified_user" tone="teal">
                        Assuré
                      </Chip>
                    )}
                    {photos.length > 0 && (
                      <Chip icon="photo_camera">
                        {photos.length} photo{photos.length > 1 ? "s" : ""}
                      </Chip>
                    )}
                    {voice && <Chip icon="mic">Note vocale</Chip>}
                  </div>
                )}
              </RecapSection>

              {debtBlock && (
                <div
                  style={{
                    padding: 16,
                    border: "1px solid var(--amber-200)",
                    borderRadius: "var(--radius-md)",
                    background: "var(--amber-50)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      gap: 10,
                      alignItems: "flex-start",
                    }}
                  >
                    <Icon
                      name="account_balance"
                      size={22}
                      style={{ color: "var(--amber-700)" }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontFamily: "var(--font-display)",
                          fontWeight: 700,
                          color: "var(--text-strong)",
                        }}
                      >
                        Pénalité d'annulation à régler
                      </div>
                      <p
                        style={{
                          margin: "5px 0 0",
                          fontSize: 13,
                          lineHeight: 1.5,
                          color: "var(--amber-800)",
                        }}
                      >
                        Vos pénalités impayées atteignent{" "}
                        {formatFcfa(debtBlock.debtAmount)} pour un seuil de{" "}
                        {formatFcfa(debtBlock.debtLimit)}. Réglez une dette puis
                        publiez à nouveau ce colis.
                      </p>
                      {payableDebt && (
                        <Button
                          type="button"
                          variant="amber"
                          size="sm"
                          icon="payments"
                          loading={debtPaymentLoading}
                          disabled={debtPaymentLoading}
                          onClick={payOldestPenalty}
                          style={{ marginTop: 12 }}
                        >
                          Régler {formatFcfa(payableDebt.remaining)}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              )}
              {debtPaymentError && (
                <Toast tone="error" message={debtPaymentError} />
              )}
              {apiError && <Toast tone="error" message={apiError} />}
              {mediaError && <Toast tone="error" message={mediaError} />}
            </StepBody>
          )}
        </Card>

        {/* Footer nav */}
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          {step > 0 && !createdId && (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              icon="chevron_left"
              onClick={back}
            >
              Retour
            </Button>
          )}
          {/* Deux boutons distincts évitent que le navigateur transforme le
              clic sur Continuer en soumission lors du passage au récapitulatif. */}
          {createdId ? (
            <Button
              key="show-parcel"
              type="button"
              block
              size="lg"
              icon="arrow_forward"
              onClick={() =>
                navigate(`/client/colis/${createdId}`, { replace: true })
              }
            >
              Voir l’annonce
            </Button>
          ) : step < STEPS.length - 1 ? (
            <Button
              key="next-step"
              type="button"
              block
              size="lg"
              iconTrailing="chevron_right"
              onClick={next}
              style={{ marginLeft: "auto" }}
            >
              Continuer
            </Button>
          ) : (
            <Button
              key="confirm-parcel"
              type="submit"
              block
              size="lg"
              icon="campaign"
              loading={submitting}
              disabled={Boolean(debtBlock)}
              style={{ marginLeft: "auto" }}
            >
              {uploading ? "Envoi en cours…" : mode === "tiak" ? "Trouver un Tiak-Tiak" : "Publier l’annonce"}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}

/* ---------- Wizard chrome ---------- */

function Stepper({
  current,
  maxStep,
  onJump,
}: {
  current: number;
  maxStep: number;
  onJump: (s: number) => void;
}) {
  const fraction = STEPS.length > 1 ? current / (STEPS.length - 1) : 0;
  return (
    <div className="cm-newparcel-stepper">
      <div className="cm-newparcel-stepper-rail" />
      <div
        className="cm-newparcel-stepper-fill"
        style={{ width: `calc(${75 * fraction}%)` }}
      />
      <div className="cm-newparcel-stepper-steps">
        {STEPS.map((label, i) => {
          const done = i < current;
          const active = i === current;
          const reachable = i <= maxStep;
          const classes = ["cm-newparcel-step"];
          if (done || active) classes.push("cm-newparcel-step--reached");
          if (active) classes.push("cm-newparcel-step--active");
          return (
            <button
              key={label}
              type="button"
              disabled={!reachable}
              className={classes.join(" ")}
              onClick={() => reachable && onJump(i)}
            >
              <span className="cm-newparcel-step-dot">
                {done ? <Icon name="check" size={16} /> : i + 1}
              </span>
              <span className="cm-newparcel-step-label">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function StepBody({
  n,
  title,
  hint,
  children,
}: {
  n: number;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 8,
          marginBottom: 2,
        }}
      >
        <span
          style={{
            fontFamily: "var(--font-mono)",
            fontWeight: 600,
            fontSize: "var(--fs-sm)",
            color: "var(--teal-500)",
          }}
        >
          {String(n).padStart(2, "0")}
        </span>
        <h2
          style={{
            margin: 0,
            fontFamily: "var(--font-display)",
            fontWeight: 700,
            fontSize: "var(--fs-h3)",
            color: "var(--text-strong)",
          }}
        >
          {title}
        </h2>
      </div>
      <p
        style={{
          margin: "0 0 18px",
          fontSize: "var(--fs-sm)",
          color: "var(--text-muted)",
        }}
      >
        {hint}
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {children}
      </div>
    </div>
  );
}

function FieldLabel({ children }: { children: ReactNode }) {
  return (
    <label
      style={{
        display: "block",
        marginBottom: 8,
        fontFamily: "var(--font-display)",
        fontSize: 13,
        fontWeight: 600,
        color: "var(--text-body)",
      }}
    >
      {children}
    </label>
  );
}

function RoutePill({ from, to }: { from: string; to: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 12,
        padding: "12px 16px",
        background: "var(--teal-50)",
        border: "1px solid var(--teal-100)",
        borderRadius: "var(--radius-md)",
      }}
    >
      <span
        style={{
          fontFamily: "var(--font-display)",
          fontWeight: 700,
          color: "var(--teal-700)",
        }}
      >
        {from}
      </span>
      <span
        style={{
          flex: 1,
          height: 0,
          borderTop: "2px dashed var(--teal-300)",
          maxWidth: 80,
        }}
      />
      <Icon
        name="local_shipping"
        size={18}
        style={{ color: "var(--teal-500)" }}
      />
      <span
        style={{
          flex: 1,
          height: 0,
          borderTop: "2px dashed var(--teal-300)",
          maxWidth: 80,
        }}
      />
      <span
        style={{
          fontFamily: "var(--font-display)",
          fontWeight: 700,
          color: "var(--teal-700)",
        }}
      >
        {to}
      </span>
    </div>
  );
}

function ModeOption({
  selected,
  onClick,
  icon,
  title,
  desc,
}: {
  selected: boolean;
  onClick: () => void;
  icon: string;
  title: string;
  desc: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 12,
        textAlign: "left",
        width: "100%",
        padding: 14,
        borderRadius: "var(--radius-lg)",
        border: `2px solid ${selected ? "var(--teal-500)" : "var(--border-subtle)"}`,
        background: selected ? "var(--teal-50)" : "var(--surface-card)",
        cursor: "pointer",
        transition: "border-color 120ms, background 120ms",
      }}
    >
      <span
        style={{
          width: 40,
          height: 40,
          flex: "none",
          borderRadius: "var(--radius-md)",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          background: selected ? "var(--teal-500)" : "var(--surface-sunken)",
          color: selected ? "#fff" : "var(--text-muted)",
        }}
      >
        <Icon name={icon} size={22} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontFamily: "var(--font-display)",
            fontWeight: 700,
            color: "var(--text-strong)",
          }}
        >
          {title}
        </div>
        <div
          style={{
            fontSize: "var(--fs-sm)",
            color: "var(--text-muted)",
            marginTop: 2,
          }}
        >
          {desc}
        </div>
      </div>
      <span
        style={{
          width: 20,
          height: 20,
          flex: "none",
          borderRadius: "50%",
          marginTop: 2,
          border: `2px solid ${selected ? "var(--teal-500)" : "var(--border-default)"}`,
          background: selected ? "var(--teal-500)" : "transparent",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {selected && <Icon name="check" size={13} style={{ color: "#fff" }} />}
      </span>
    </button>
  );
}

/* ---------- Recap ---------- */

function RecapSection({
  icon,
  title,
  onEdit,
  children,
}: {
  icon: string;
  title: string;
  onEdit: () => void;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        border: "1px solid var(--border-subtle)",
        borderRadius: "var(--radius-md)",
        padding: "12px 14px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginBottom: 8,
        }}
      >
        <Icon name={icon} size={18} style={{ color: "var(--teal-500)" }} />
        <span
          style={{
            flex: 1,
            fontFamily: "var(--font-display)",
            fontWeight: 700,
            fontSize: "var(--fs-title)",
            color: "var(--text-strong)",
          }}
        >
          {title}
        </span>
        <button
          type="button"
          onClick={onEdit}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 3,
            border: "none",
            background: "transparent",
            color: "var(--text-link)",
            fontFamily: "var(--font-display)",
            fontWeight: 600,
            fontSize: "var(--fs-sm)",
            cursor: "pointer",
          }}
        >
          <Icon name="edit" size={15} /> Modifier
        </button>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {children}
      </div>
    </div>
  );
}

function RecapRow({
  label,
  value,
  mono,
}: {
  label: string;
  value?: ReactNode;
  mono?: boolean;
}) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
      <span
        style={{
          fontSize: "var(--fs-sm)",
          color: "var(--text-muted)",
          flex: "none",
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontSize: "var(--fs-sm)",
          fontWeight: 600,
          color: "var(--text-strong)",
          textAlign: "right",
          fontFamily: mono ? "var(--font-mono)" : undefined,
        }}
      >
        {value || "—"}
      </span>
    </div>
  );
}

function Chip({
  icon,
  tone = "neutral",
  children,
}: {
  icon: string;
  tone?: "neutral" | "teal" | "danger";
  children: ReactNode;
}) {
  const colors = {
    neutral: { bg: "var(--surface-sunken)", fg: "var(--text-body)" },
    teal: { bg: "var(--teal-50)", fg: "var(--teal-700)" },
    danger: { bg: "var(--color-danger-soft)", fg: "var(--color-danger)" },
  }[tone];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "4px 10px",
        borderRadius: "var(--radius-pill)",
        background: colors.bg,
        color: colors.fg,
        fontSize: "var(--fs-xs)",
        fontWeight: 700,
      }}
    >
      <Icon name={icon} size={14} />
      {children}
    </span>
  );
}

/* ---------- Media helpers ---------- */

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * Downscale + re-encode an image so the upload payload stays small (raw phone
 * photos are multi-MB and used to fail / bloat the request).
 */
async function compressImage(
  file: File,
  maxDim: number = getLimits().imageMaxDimension,
  quality: number = getLimits().imageJpegQuality,
): Promise<string> {
  const original = await readAsDataUrl(file);
  if (!file.type.startsWith("image/")) return original;
  try {
    const img = await loadImage(original);
    let { width, height } = img;
    const longest = Math.max(width, height);
    if (longest > maxDim) {
      const scale = maxDim / longest;
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return original;
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", quality);
  } catch {
    return original;
  }
}

function PhotoCapture({
  photos,
  onChange,
}: {
  photos: PhotoItem[];
  onChange: (next: PhotoItem[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const items = await Promise.all(
      Array.from(files).map(async (f) => ({
        id: crypto.randomUUID(),
        dataUrl: await compressImage(f),
        name: f.name.replace(/\.[^.]+$/, "") + ".jpg",
      })),
    );
    onChange([...photos, ...items]);
    if (inputRef.current) inputRef.current.value = "";
  };

  const remove = (id: string) => onChange(photos.filter((p) => p.id !== id));

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginBottom: 10,
        }}
      >
        <Icon
          name="photo_camera"
          size={18}
          style={{ color: "var(--text-muted)" }}
        />
        <span
          style={{
            fontSize: "var(--fs-sm)",
            fontWeight: 600,
            color: "var(--text-muted)",
          }}
        >
          Photos du colis
        </span>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => onFiles(e.target.files)}
        style={{ display: "none" }}
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {photos.map((p) => (
          <div
            key={p.id}
            style={{
              position: "relative",
              width: 84,
              height: 84,
              borderRadius: "var(--radius-md)",
              overflow: "hidden",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <img
              src={p.dataUrl}
              alt={p.name}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
            <button
              type="button"
              aria-label="Supprimer la photo"
              onClick={() => remove(p.id)}
              style={{
                position: "absolute",
                top: 4,
                right: 4,
                width: 22,
                height: 22,
                borderRadius: "50%",
                border: "none",
                background: "rgba(0,0,0,0.55)",
                color: "#fff",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
              }}
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          style={{
            width: 84,
            height: 84,
            borderRadius: "var(--radius-md)",
            border: "2px dashed var(--border-strong)",
            background: "var(--surface-sunken)",
            color: "var(--text-muted)",
            display: "inline-flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 2,
            cursor: "pointer",
          }}
        >
          <Icon name="add_a_photo" size={22} />
          <span style={{ fontSize: 11 }}>Ajouter</span>
        </button>
      </div>
    </div>
  );
}

function formatDuration(ms: number) {
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function VoiceNoteRecorder({
  voice,
  onChange,
}: {
  voice: VoiceNote | null;
  onChange: (next: VoiceNote | null) => void;
}) {
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const pausedAtRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  };

  useEffect(() => stopTimer, []);

  const start = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        const dataUrl = await readAsDataUrl(blob);
        onChange({
          dataUrl,
          durationMs: performance.now() - startedAtRef.current,
        });
      };
      recorderRef.current = recorder;
      startedAtRef.current = performance.now();
      recorder.start();
      setRecording(true);
      setPaused(false);
      setElapsed(0);
      timerRef.current = setInterval(
        () => setElapsed(performance.now() - startedAtRef.current),
        200,
      );
    } catch {
      setError("Micro indisponible — autorisez l'accès au microphone.");
    }
  };

  const stop = () => {
    stopTimer();
    setRecording(false);
    setPaused(false);
    recorderRef.current?.stop();
  };

  const pause = () => {
    stopTimer();
    pausedAtRef.current = performance.now();
    recorderRef.current?.pause();
    setPaused(true);
  };

  const resume = () => {
    startedAtRef.current += performance.now() - pausedAtRef.current;
    recorderRef.current?.resume();
    setPaused(false);
    setElapsed(performance.now() - startedAtRef.current);
    timerRef.current = setInterval(
      () => setElapsed(performance.now() - startedAtRef.current),
      200,
    );
  };

  const reset = () => {
    onChange(null);
    setElapsed(0);
  };

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginBottom: 10,
        }}
      >
        <Icon name="mic" size={18} style={{ color: "var(--text-muted)" }} />
        <span
          style={{
            fontSize: "var(--fs-sm)",
            fontWeight: 600,
            color: "var(--text-muted)",
          }}
        >
          Note vocale
        </span>
      </div>

      {voice && !recording ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <audio
            controls
            src={voice.dataUrl}
            style={{ height: 40, maxWidth: "100%" }}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            icon="delete"
            onClick={reset}
          >
            Supprimer
          </Button>
        </div>
      ) : recording ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              color: paused ? "var(--amber-500)" : "var(--color-danger)",
              fontWeight: 600,
            }}
          >
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                background: "currentColor",
                animation: paused
                  ? "pulse 2s ease-in-out infinite"
                  : "pulse 1s ease-in-out infinite",
              }}
            />
            {paused ? "En pause" : "Enregistrement"} {formatDuration(elapsed)}
          </span>
          {paused ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              icon="play_arrow"
              onClick={resume}
            >
              Reprendre
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon="pause"
              onClick={pause}
            >
              Pause
            </Button>
          )}
          <Button
            type="button"
            variant="danger"
            size="sm"
            icon="stop"
            onClick={stop}
          >
            Arrêter
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          icon="mic"
          onClick={start}
        >
          Enregistrer un message
        </Button>
      )}

      {error && (
        <p
          style={{
            margin: "8px 0 0",
            fontSize: "var(--fs-sm)",
            color: "var(--color-danger)",
          }}
        >
          {error}
        </p>
      )}
    </div>
  );
}

function VideoCapture({
  videos,
  onChange,
}: {
  videos: VideoItem[];
  onChange: (next: VideoItem[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const items = await Promise.all(
      Array.from(files).map(async (f) => ({
        id: crypto.randomUUID(),
        dataUrl: await readAsDataUrl(f),
        name: f.name,
      })),
    );
    onChange([...videos, ...items]);
    if (inputRef.current) inputRef.current.value = "";
  };

  const remove = (id: string) => onChange(videos.filter((v) => v.id !== id));

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginBottom: 10,
        }}
      >
        <Icon
          name="videocam"
          size={18}
          style={{ color: "var(--text-muted)" }}
        />
        <span
          style={{
            fontSize: "var(--fs-sm)",
            fontWeight: 600,
            color: "var(--text-muted)",
          }}
        >
          Videos du colis
        </span>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="video/*"
        multiple
        onChange={(e) => onFiles(e.target.files)}
        style={{ display: "none" }}
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {videos.map((v) => (
          <div
            key={v.id}
            style={{
              position: "relative",
              width: 84,
              height: 84,
              borderRadius: "var(--radius-md)",
              overflow: "hidden",
              border: "1px solid var(--border-subtle)",
              background: "#000",
            }}
          >
            <video
              src={v.dataUrl}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
            <button
              type="button"
              aria-label="Supprimer la video"
              onClick={() => remove(v.id)}
              style={{
                position: "absolute",
                top: 4,
                right: 4,
                width: 22,
                height: 22,
                borderRadius: "50%",
                border: "none",
                background: "rgba(0,0,0,0.55)",
                color: "#fff",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
              }}
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          style={{
            width: 84,
            height: 84,
            borderRadius: "var(--radius-md)",
            border: "2px dashed var(--border-strong)",
            background: "var(--surface-sunken)",
            color: "var(--text-muted)",
            display: "inline-flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 2,
            cursor: "pointer",
          }}
        >
          <Icon name="videocam" size={22} />
          <span style={{ fontSize: 11 }}>Ajouter</span>
        </button>
      </div>
    </div>
  );
}

import { DashboardLayout, type NavSection } from "@/layouts/DashboardLayout";
import { NotifButton, TrackParcelButton } from "@/components/actions";
import { BroadcastBanner } from "@/components/BroadcastBanner";
import { useAuthStore } from "@/store/auth";

const BASE_ITEMS = [
  {
    label: "Tableau de bord",
    icon: "dashboard",
    to: "/support-admin",
    end: true,
  },
  {
    label: "Support",
    icon: "support_agent",
    to: "/support-admin/conversations",
  },
  {
    label: "Envoyer un message",
    icon: "mail",
    to: "/support-admin/envoyer-message",
  },
  {
    label: "Assistances",
    icon: "contact_support",
    to: "/support-admin/assistances",
  },
  { label: "Colis", icon: "package_2", to: "/support-admin/colis" },
  {
    label: "Chauffeurs",
    icon: "local_shipping",
    to: "/support-admin/chauffeurs",
  },
  { label: "Clés API partenaires", icon: "vpn_key", to: "/support-admin/api-keys" },
  { label: "Documents chauffeurs", icon: "fact_check", to: "/support-admin/verifications" },
  { label: "Utilisateurs", icon: "group", to: "/support-admin/users" },
];

const MODERATION_ROLES = [
  "super_admin",
  "admin",
  "support_technique",
  "support_commercial",
];

// Journaux techniques, tickets et incidents relèvent du mandat technique :
// l'API les ferme au support commercial, la navigation ne doit donc pas les
// proposer.
const TECHNIQUE_SECTION: NavSection = {
  heading: "Supervision",
  items: [
    {
      label: "Qualité de service",
      icon: "monitoring",
      to: "/support-admin/qualite",
    },
    {
      label: "Tickets",
      icon: "confirmation_number",
      to: "/support-admin/tickets",
    },
    {
      label: "Journaux techniques",
      icon: "terminal",
      to: "/support-admin/logs",
    },
    { label: "Incidents", icon: "bolt", to: "/support-admin/incidents" },
    { label: "Journal d'audit", icon: "history", to: "/support-admin/audit" },
  ],
};

// Pipeline et couverture réseau : mandat commercial, fermé au support
// technique par le RBAC de `/support-commercial/*`.
const COMMERCIAL_SECTION: NavSection = {
  heading: "Développement",
  items: [
    { label: "Prospects", icon: "hub", to: "/support-admin/prospects" },
    {
      label: "Couverture réseau",
      icon: "map",
      to: "/support-admin/couverture",
    },
  ],
};

const AUDIT_ONLY_SECTION: NavSection = {
  heading: "Supervision",
  items: [
    { label: "Journal d'audit", icon: "history", to: "/support-admin/audit" },
  ],
};

const ACCOUNT_SECTION: NavSection = {
  heading: "Mon compte",
  items: [{ label: "Profil", icon: "person", to: "/support-admin/profil" }],
};

const STATS_ITEM = {
  label: "Mes statistiques",
  icon: "monitoring",
  to: "/support-admin/statistiques",
};

function navForRole(role: string | undefined): NavSection[] {
  const items = [...BASE_ITEMS];
  if (role === "support" || role === "super_admin") {
    items.push({ label: "Déclarations espèces", icon: "payments", to: "/support-admin/especes" });
  }
  const sections: NavSection[] = [{ items }];
  if (role && MODERATION_ROLES.includes(role)) {
    sections.push({
      heading: "Modération",
      items: [
        {
          label: "Modération",
          icon: "shield",
          to: "/support-admin/moderation",
        },
      ],
    });
  }
  if (role === "support_technique" || role === "super_admin")
    sections.push(TECHNIQUE_SECTION);
  else if (role === "support") sections.push(AUDIT_ONLY_SECTION);
  if (role === "support_commercial" || role === "super_admin")
    sections.push(COMMERCIAL_SECTION);
  if (role === "support_technique" || role === "support_commercial")
    sections.push({ ...ACCOUNT_SECTION, items: [STATS_ITEM, ...ACCOUNT_SECTION.items] });
  else sections.push(ACCOUNT_SECTION);
  return sections;
}

/**
 * Coquille de l'espace support. La barre latérale dépend du rôle connecté :
 * les trois comptes support partagent l'espace mais pas les mêmes droits.
 */
export function SupportShell() {
  const role = useAuthStore((state) => state.user?.role);
  return (
    <DashboardLayout
      nav={navForRole(role)}
      roleLabel="Support"
      greetOnIndex
      banner={<BroadcastBanner />}
      actions={
        <>
          <TrackParcelButton />
          <NotifButton />
        </>
      }
    />
  );
}

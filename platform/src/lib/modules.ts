// خريطة الوحدات في الواجهة. الصلاحية الفعلية تُفرض في قاعدة البيانات، وهذه الخريطة للعرض والتنقل فقط.
export type ModuleKey =
  | "dashboard" | "cases" | "executions" | "settlements" | "investigations" | "violations"
  | "attestations" | "wholesale" | "contracts" | "instruments" | "claims" | "parties"
  | "documents" | "tasks" | "calendar" | "reports" | "users" | "display" | "audit" | "trash" | "settings";

export type NavItem = { key: ModuleKey; href: string; table?: string; group: "main" | "records" | "contracts" | "work" | "admin"; icon: string };

export const NAV: NavItem[] = [
  { key: "dashboard", href: "/", group: "main", icon: "grid" },
  { key: "cases", href: "/m/cases", table: "cases", group: "records", icon: "scale" },
  { key: "executions", href: "/m/executions", table: "executions", group: "records", icon: "briefcase" },
  { key: "settlements", href: "/m/settlements", table: "settlements", group: "records", icon: "handshake" },
  { key: "investigations", href: "/m/investigations", table: "investigations", group: "records", icon: "search" },
  { key: "violations", href: "/m/violations", table: "violations", group: "records", icon: "alert" },
  { key: "contracts", href: "/m/contracts", table: "contracts", group: "contracts", icon: "file" },
  { key: "wholesale", href: "/m/wholesale", table: "wholesale_profiles", group: "contracts", icon: "building" },
  { key: "attestations", href: "/m/attestations", table: "attestations", group: "contracts", icon: "seal" },
  { key: "instruments", href: "/m/instruments", table: "instruments", group: "contracts", icon: "cheque" },
  { key: "claims", href: "/m/claims", table: "financial_claims", group: "contracts", icon: "coins" },
  { key: "parties", href: "/m/parties", table: "parties", group: "contracts", icon: "users" },
  { key: "documents", href: "/m/documents", table: "documents", group: "work", icon: "folder" },
  { key: "tasks", href: "/m/tasks", table: "tasks", group: "work", icon: "check" },
  { key: "users", href: "/admin/users", group: "admin", icon: "shield" },
  { key: "display", href: "/admin/display", group: "admin", icon: "tv" },
  { key: "audit", href: "/admin/audit", group: "admin", icon: "log" },
];

export const TABLE_BY_MODULE = Object.fromEntries(NAV.filter((n) => n.table).map((n) => [n.key, n.table!])) as Partial<Record<ModuleKey, string>>;

export const GROUP_LABEL = {
  ar: { main: "", records: "المعاملات", contracts: "العقود والعملاء والمال", work: "العمل", admin: "الإدارة" },
  en: { main: "", records: "Matters", contracts: "Contracts, clients & money", work: "Work", admin: "Administration" },
} as const;

export const STATUS_LABEL: Record<string, string> = {
  open: "مفتوح", draft: "مسودة", active: "ساري", expired: "منتهٍ", terminated: "مُنهى", renewed: "مُجدد",
  pending_judgment: "بانتظار الحكم", judged: "صدر حكم", appealed: "مستأنف", closed: "مغلق", archived: "مؤرشف",
  in_progress: "قيد العمل", partially_collected: "تحصيل جزئي", collected: "محصّل", suspended: "موقوف",
  scheduled: "مجدول", completed: "منتهٍ", converted: "محوّل", pending_decision: "بانتظار القرار",
  done: "منجز", cancelled: "ملغى",
};

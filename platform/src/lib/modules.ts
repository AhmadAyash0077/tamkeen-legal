// خريطة الوحدات في الواجهة. الصلاحية الفعلية تُفرض في قاعدة البيانات، وهذه الخريطة للعرض والتنقل فقط.
export type ModuleKey =
  | "dashboard" | "inbox" | "calendar" | "cases" | "executions" | "settlements" | "investigations" | "violations"
  | "attestations" | "wholesale" | "contracts" | "instruments" | "claims" | "parties" | "legal_expenses"
  | "documents" | "tasks" | "finance" | "reports" | "assistants" | "health" | "users" | "display" | "audit" | "trash" | "settings";

export type NavGroup = "day" | "files" | "money" | "team" | "admin";
export type NavItem = { key: ModuleKey; label: string; href: string; table?: string; group: NavGroup; icon: string; perm?: string };

// للمسؤول الواحد: يومه أولًا، ثم الملفات، ثم المال والتقارير، ثم فريقه الإلكتروني
export const NAV: NavItem[] = [
  { key: "dashboard", label: "اليوم", href: "/", group: "day", icon: "grid" },
  { key: "inbox", label: "الوارد", href: "/inbox", group: "day", icon: "inbox" },
  { key: "calendar", label: "التقويم", href: "/calendar", group: "day", icon: "calendar" },
  { key: "cases", label: "القضايا", href: "/m/cases", table: "cases", group: "files", icon: "scale" },
  { key: "executions", label: "طلبات التنفيذ", href: "/m/executions", table: "executions", group: "files", icon: "briefcase" },
  { key: "settlements", label: "التراضي والصلح", href: "/m/settlements", table: "settlements", group: "files", icon: "handshake" },
  { key: "violations", label: "المخالفات", href: "/m/violations", table: "violations", group: "files", icon: "alert" },
  { key: "investigations", label: "التحقيقات", href: "/m/investigations", table: "investigations", group: "files", icon: "search" },
  { key: "contracts", label: "العقود", href: "/m/contracts", table: "contracts", group: "files", icon: "file" },
  { key: "wholesale", label: "عملاء الجملة", href: "/m/wholesale", table: "wholesale_profiles", group: "files", icon: "building" },
  { key: "attestations", label: "التصديقات", href: "/m/attestations", table: "attestations", group: "files", icon: "seal" },
  { key: "instruments", label: "السندات والضمانات", href: "/m/instruments", table: "instruments", group: "files", icon: "cheque" },
  { key: "parties", label: "الأطراف", href: "/m/parties", table: "parties", group: "files", icon: "users" },
  { key: "documents", label: "المستندات", href: "/m/documents", table: "documents", group: "files", icon: "folder" },
  { key: "tasks", label: "المهام", href: "/m/tasks", table: "tasks", group: "files", icon: "check" },
  { key: "finance", label: "المالية", href: "/finance", group: "money", icon: "coins" },
  { key: "claims", label: "المطالبات", href: "/m/claims", table: "financial_claims", group: "money", icon: "coins" },
  { key: "legal_expenses", label: "الأتعاب والمصروفات", href: "/m/legal_expenses", table: "legal_expenses", group: "money", icon: "cheque" },
  { key: "reports", label: "التقارير", href: "/reports", group: "money", icon: "chart" },
  { key: "assistants", label: "الفريق الإلكتروني", href: "/assistants", group: "team", icon: "bot" },
  { key: "health", label: "سلامة النظام", href: "/health", group: "team", icon: "pulse" },
  { key: "users", label: "الحسابات والطوارئ", href: "/admin/users", group: "admin", icon: "shield" },
  { key: "display", label: "الشاشة التنفيذية", href: "/admin/display", group: "admin", icon: "tv" },
  { key: "audit", label: "سجل التدقيق", href: "/admin/audit", group: "admin", icon: "log" },
];

export const TABLE_BY_MODULE = Object.fromEntries(NAV.filter((n) => n.table).map((n) => [n.key, n.table!])) as Partial<Record<ModuleKey, string>>;
export const MODULE_BY_TABLE: Record<string, string> = { ...Object.fromEntries(NAV.filter((n) => n.table).map((n) => [n.table!, n.key])), intake_items: "inbox" };

export const GROUP_LABEL: Record<NavGroup, string> = { day: "", files: "الملفات", money: "المال والتقارير", team: "الفريق", admin: "الإعدادات" };

export const STATUS_LABEL: Record<string, string> = {
  open: "مفتوح", draft: "مسودة", active: "ساري", expired: "منتهٍ", terminated: "مُنهى", renewed: "مُجدد",
  pending_judgment: "بانتظار الحكم", judged: "صدر حكم", appealed: "مستأنف", closed: "مغلق", archived: "مؤرشف",
  in_progress: "قيد العمل", partially_collected: "تحصيل جزئي", collected: "محصّل", suspended: "موقوف",
  scheduled: "مجدول", completed: "منتهٍ", converted: "محوّل", pending_decision: "بانتظار القرار",
  done: "منجز", cancelled: "ملغى",
};

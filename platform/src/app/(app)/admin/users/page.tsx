import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { InviteForm } from "./InviteForm";
import { UserRow } from "./UserRow";

export const metadata = { title: "المستخدمون والصلاحيات" };

export default async function UsersPage() {
  const { sb, can, profile } = await requireSession();
  if (!can("users")) notFound();
  const [{ data: users }, { data: roles }, { data: branches }, { data: userRoles }, { data: invites }] = await Promise.all([
    sb.from("profiles").select("id, full_name, email, is_active, max_confidentiality, branch_id").order("full_name"),
    sb.from("roles").select("key, name_ar").order("name_ar"),
    sb.from("branches").select("id, name_ar").eq("is_active", true).order("name_ar"),
    sb.from("user_roles").select("user_id, role_key, branch_id"),
    sb.from("invitations").select("email, full_name, role_key, expires_at").is("accepted_at", null).is("revoked_at", null),
  ]);
  const roleOpts = (roles ?? []).map((r) => ({ value: r.key, label: r.name_ar }));
  const branchOpts = (branches ?? []).map((b) => ({ value: b.id, label: b.name_ar }));
  const branchName = (id: string | null) => branchOpts.find((b) => b.value === id)?.label ?? "كل الفروع";

  return (
    <div className="grid gap-4 max-w-[1180px]">
      <div>
        <h1 className="text-xl font-semibold">المستخدمون والصلاحيات</h1>
        <p className="text-[13px] text-muted">لكل موظف حساب مستقل بدعوة. المصادقة الثنائية إلزامية، ولا يستطيع أي مستخدم تعديل صلاحياته بنفسه.</p>
      </div>
      {can("users", "create") && <InviteForm roles={roleOpts} branches={branchOpts} />}
      <div className="card overflow-x-auto">
        <table className="w-full text-[13.5px] min-w-[720px]">
          <thead className="bg-surface-2 text-muted text-xs">
            <tr>{["المستخدم", "الدور", "الفرع", "درجة السرية", ""].map((h, i) => <th key={i} className="text-start font-semibold px-3 py-2.5">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {(users ?? []).map((u) => {
              const ur = (userRoles ?? []).find((r) => r.user_id === u.id);
              return <UserRow key={u.id} roles={roleOpts} u={{ id: u.id, full_name: u.full_name, email: u.email, is_active: u.is_active,
                role: ur?.role_key ?? null, branch: branchName(ur?.branch_id ?? null), conf: u.max_confidentiality, self: u.id === profile.id }} />;
            })}
          </tbody>
        </table>
      </div>
      {(invites ?? []).length > 0 && (
        <div className="card p-4">
          <h2 className="text-sm font-semibold mb-2">دعوات بانتظار القبول</h2>
          <ul className="text-[13px] text-muted grid gap-1">
            {invites!.map((i) => <li key={i.email}>{i.full_name} · <span dir="ltr">{i.email}</span> · تنتهي {new Date(i.expires_at).toLocaleDateString("ar-SA-u-ca-islamic-umalqura-nu-latn")}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

import type { Field } from "@/lib/fields";

/** حقل إدخال موحد حسب نوع الحقل. التاريخ يُدخل ميلاديًا ويظهر الهجري بجانبه في الملف. */
export function FieldInput({ field: f, name, value, id }: { field: Field; name: string; value?: string | null; id?: string }) {
  const common = { id: id ?? `f-${name}`, name, defaultValue: value ?? "", required: f.required, className: "field" };
  switch (f.type) {
    case "select":
      return (
        <select {...common}>
          {!f.required && <option value="">—</option>}
          {f.required && !value && <option value="" disabled>اختر</option>}
          {f.options?.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      );
    case "textarea":
      return <textarea {...common} rows={3} />;
    case "date":
      return <input {...common} type="date" dir="ltr" />;
    case "datetime":
      return <input {...common} type="datetime-local" dir="ltr" />;
    case "money":
    case "number":
      return <input {...common} inputMode="decimal" dir="ltr" placeholder="0.00" />;
    case "boolean":
      return (
        <select {...common} defaultValue={value === "true" || (value as unknown) === true ? "true" : "false"}>
          <option value="false">لا</option><option value="true">نعم</option>
        </select>
      );
    default:
      return <input {...common} dir={f.ltr ? "ltr" : undefined} />;
  }
}

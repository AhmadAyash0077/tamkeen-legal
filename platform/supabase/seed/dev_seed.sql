-- بيانات اصطناعية لبيئة التطوير والتجربة فقط. ممنوع تطبيقها على قاعدة الإنتاج.
-- الأسماء والأرقام مختلقة ولا تمثل أي شخص أو منشأة حقيقية.
do $$
begin
  if exists (select 1 from app.companies where name_ar <> 'شركة تجريبية اصطناعية') then
    raise exception 'refusing to seed: database already has non-synthetic companies';
  end if;
end $$;

insert into app.companies (id, name_ar, name_en) values
  ('00000000-0000-4000-8000-000000000001', 'شركة تجريبية اصطناعية', 'Synthetic Demo Co.')
on conflict (id) do nothing;

insert into app.branches (company_id, code, name_ar, city) values
  ('00000000-0000-4000-8000-000000000001', 'RUH', 'فرع الرياض (تجريبي)', 'الرياض'),
  ('00000000-0000-4000-8000-000000000001', 'JED', 'فرع جدة (تجريبي)', 'جدة'),
  ('00000000-0000-4000-8000-000000000001', 'DMM', 'فرع الدمام (تجريبي)', 'الدمام')
on conflict do nothing;

insert into app.lookups (list_key, value, label_ar) values
  ('case_type', 'commercial', 'تجارية'), ('case_type', 'labor', 'عمالية'), ('case_type', 'general', 'عامة'),
  ('case_type', 'administrative', 'إدارية'), ('court', 'riyadh_commercial', 'المحكمة التجارية بالرياض'),
  ('court', 'jeddah_commercial', 'المحكمة التجارية بجدة'), ('court', 'riyadh_labor', 'المحكمة العمالية بالرياض'),
  ('court', 'riyadh_enforcement', 'محكمة التنفيذ بالرياض'),
  ('violation_issuer', 'municipality', 'الأمانة / البلدية'), ('violation_issuer', 'mhrsd', 'وزارة الموارد البشرية'),
  ('violation_issuer', 'civil_defense', 'الدفاع المدني'), ('violation_issuer', 'zatca', 'هيئة الزكاة والضريبة والجمارك'),
  ('contract_type', 'supply', 'توريد'), ('contract_type', 'services', 'خدمات'), ('contract_type', 'maintenance', 'صيانة'),
  ('contract_type', 'lease', 'إيجار'), ('contract_type', 'partnership', 'شراكة'), ('contract_type', 'construction', 'مقاولات'),
  ('contract_type', 'agency', 'وكالة'), ('contract_type', 'nda', 'اتفاقية سرية'), ('contract_type', 'operation', 'تشغيل'),
  ('installation_type', 'kitchen', 'مطابخ'), ('installation_type', 'hvac', 'تكييف'), ('installation_type', 'electrical', 'كهرباء')
on conflict do nothing;

-- أول مدير نظام: دعوة فقط. بعد تطبيقها أرسل الدعوة من لوحة Supabase (Authentication → Invite user) للبريد نفسه.
-- غيّر البريد قبل التشغيل.
-- insert into app.invitations (email, full_name, role_key, max_confidentiality)
-- values ('admin@your-company.example', 'مدير النظام', 'system_admin', 1);

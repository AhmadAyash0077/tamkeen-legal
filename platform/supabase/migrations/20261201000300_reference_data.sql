-- بيانات مرجعية للنظام (ليست بيانات أعمال): الأدوار العشرة، الوحدات، مصفوفة الصلاحيات المبدئية

insert into app.roles (key, name_ar, name_en) values
  ('system_admin',      'مدير النظام',              'System administrator'),
  ('legal_manager',     'مدير الشؤون القانونية',     'Legal affairs manager'),
  ('legal_counsel',     'المستشار القانوني',          'Legal counsel'),
  ('cases_officer',     'موظف القضايا',              'Cases officer'),
  ('contracts_officer', 'موظف العقود',               'Contracts officer'),
  ('investigations_officer', 'موظف التحقيقات',       'Investigations officer'),
  ('collections_officer',    'موظف التنفيذ والتحصيل', 'Enforcement & collections officer'),
  ('auditor',           'المدقق',                    'Auditor'),
  ('executive',         'الإدارة التنفيذية',          'Executive management'),
  ('viewer',            'مستخدم للعرض فقط',          'View only')
on conflict (key) do nothing;

insert into app.modules (key, name_ar, name_en, is_core, sort) values
  ('dashboard',      'لوحة التحكم',            'Dashboard',        true, 1),
  ('parties',        'الأطراف والجهات',        'Parties',          true, 5),
  ('cases',          'القضايا',                'Cases',            true, 10),
  ('executions',     'طلبات التنفيذ',          'Enforcement',      true, 11),
  ('settlements',    'التراضي والصلح',         'Settlements',      true, 12),
  ('investigations', 'التحقيقات الإدارية',      'Investigations',   true, 13),
  ('violations',     'المخالفات',              'Violations',       true, 14),
  ('attestations',   'التصديقات',              'Attestations',     true, 15),
  ('wholesale',      'ملفات عملاء الجملة',     'Wholesale clients',true, 16),
  ('contracts',      'العقود',                 'Contracts',        true, 17),
  ('instruments',    'السندات والشيكات والضمانات','Instruments',    true, 18),
  ('claims',         'المطالبات المالية',       'Financial claims', true, 19),
  ('documents',      'المستندات والأرشيف',     'Documents',        true, 20),
  ('tasks',          'المهام',                 'Tasks',            true, 21),
  ('calendar',       'التقويم',                'Calendar',         true, 22),
  ('reports',        'التقارير',               'Reports',          true, 23),
  ('trash',          'سلة المحذوفات',          'Trash',            true, 90),
  ('audit',          'سجل التدقيق',            'Audit log',        true, 91),
  ('users',          'المستخدمون والصلاحيات',   'Users & roles',    true, 92),
  ('settings',       'الإعدادات',              'Settings',         true, 93),
  ('display',        'شاشة العرض التنفيذية',    'Executive display',true, 94),
  -- أقسام مساندة قابلة للتفعيل والإخفاء
  ('consultations',  'الاستشارات القانونية',    'Legal consultations', false, 40),
  ('notices',        'الإنذارات القانونية',     'Legal notices',    false, 41),
  ('powers',         'الوكالات والتفويضات',     'Powers of attorney', false, 42),
  ('licenses',       'التراخيص',               'Licenses',         false, 43),
  ('circulars',      'التعاميم والقرارات',      'Circulars',        false, 44),
  ('policies',       'السياسات واللوائح',       'Policies',         false, 45),
  ('compliance',     'الامتثال والحوكمة',       'Compliance',       false, 46),
  ('correspondence', 'المراسلات القانونية',     'Correspondence',   false, 47),
  ('external_counsel','المحامون الخارجيون',     'External counsel', false, 48),
  ('legal_expenses', 'الأتعاب والمصروفات',      'Fees & expenses',  false, 49),
  ('risks',          'المخاطر القانونية',       'Legal risks',      false, 50)
on conflict (key) do nothing;

-- مصفوفة الصلاحيات المبدئية: v=عرض c=إضافة e=تعديل d=حذف a=اعتماد x=تصدير، والنطاق all أو assigned
create or replace function app._grant(p_role text, p_modules text[], p_flags text, p_scope text default 'all') returns void
language sql set search_path = '' as $$
  insert into app.role_permissions (role_key, module, can_view, can_create, can_edit, can_delete, can_approve, can_export, scope)
  select p_role, m, position('v' in p_flags) > 0, position('c' in p_flags) > 0, position('e' in p_flags) > 0,
         position('d' in p_flags) > 0, position('a' in p_flags) > 0, position('x' in p_flags) > 0, p_scope
  from unnest(p_modules) m
  on conflict (role_key, module) do update set can_view = excluded.can_view, can_create = excluded.can_create,
    can_edit = excluded.can_edit, can_delete = excluded.can_delete, can_approve = excluded.can_approve,
    can_export = excluded.can_export, scope = excluded.scope
$$;

do $$
declare
  all_business text[] := array['dashboard','parties','cases','executions','settlements','investigations','violations',
    'attestations','wholesale','contracts','instruments','claims','documents','tasks','calendar','reports',
    'consultations','notices','powers','licenses','circulars','policies','compliance','correspondence',
    'external_counsel','legal_expenses','risks'];
begin
  -- مدير النظام: المستخدمون والإعدادات وسجل التدقيق، ولا يرى السجلات السرية إلا بدرجة سرية تُمنح له صراحة
  perform app._grant('system_admin', array['users','settings','display','audit','trash','dashboard'], 'vcedax');
  perform app._grant('legal_manager', all_business || array['trash','display','audit'], 'vcedax');
  perform app._grant('legal_counsel', all_business, 'vcex');
  perform app._grant('cases_officer', array['cases','executions','settlements','claims','parties','documents','tasks','calendar'], 'vce', 'assigned');
  perform app._grant('cases_officer', array['dashboard'], 'v');
  perform app._grant('contracts_officer', array['contracts','wholesale','attestations','instruments','parties','documents','tasks','calendar'], 'vce', 'assigned');
  perform app._grant('contracts_officer', array['dashboard'], 'v');
  perform app._grant('investigations_officer', array['investigations','documents','tasks','calendar'], 'vce', 'assigned');
  perform app._grant('investigations_officer', array['parties'], 'v');
  perform app._grant('collections_officer', array['executions','claims','instruments','documents','tasks','calendar'], 'vce', 'assigned');
  perform app._grant('collections_officer', array['parties','cases','wholesale','dashboard'], 'v');
  perform app._grant('auditor', all_business || array['audit','trash'], 'vx');
  perform app._grant('executive', array['dashboard','reports','display'], 'vax');
  perform app._grant('executive', array['cases','executions','contracts','claims','violations'], 'v');
  perform app._grant('viewer', array['dashboard'], 'v');
end $$;

revoke execute on function app._grant(text,text[],text,text) from public;

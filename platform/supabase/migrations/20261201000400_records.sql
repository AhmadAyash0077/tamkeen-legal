-- جداول الأعمال. الأعمدة الموحدة (المرجع، الفرع، السرية، المسند إليه، الحالة، التتبع، الحذف الناعم)
-- تضيفها app.register_record_table، وتفعّل معها سجل التدقيق وسياسات RLS.
-- الأرقام المرجعية الطويلة نصوص، والمبالغ numeric(15,2).

-- ───────── الأطراف (عملاء، جهات، محاكم، مكاتب محاماة، موظفون) ─────────
create table app.parties (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('company','individual','government','court','law_firm','employee')),
  name_ar text not null, name_en text,
  national_id_enc bytea,                     -- مشفر في خادم التطبيق (AES-256-GCM)
  national_id_hash text,                     -- HMAC للبحث والتحقق من التكرار دون فك التشفير
  national_id_last4 text check (national_id_last4 ~ '^[0-9]{4}$'),
  cr_number text check (cr_number ~ '^[0-9]{10}$'),
  vat_number text check (vat_number ~ '^3[0-9]{13}3$'),
  phone text, email text,
  national_address jsonb not null default '{}',
  notes text
);
select app.register_record_table('parties', 'PTY', 'parties');
create unique index parties_cr_uq on app.parties (cr_number) where cr_number is not null and deleted_at is null;
create unique index parties_nid_uq on app.parties (national_id_hash) where national_id_hash is not null and deleted_at is null;
create index parties_name_idx on app.parties using gin (to_tsvector('simple', name_ar));

-- ───────── المطالبات المالية: المصدر الوحيد للمبالغ، تمنع الاحتساب المزدوج ─────────
create table app.financial_claims (
  id uuid primary key default gen_random_uuid(),
  company_side text not null check (company_side in ('creditor','debtor')),
  creditor_party_id uuid references app.parties(id),
  debtor_party_id uuid references app.parties(id),
  description text,
  claimed_amount numeric(15,2) not null default 0 check (claimed_amount >= 0),
  awarded_amount numeric(15,2) check (awarded_amount >= 0),
  currency text not null default 'SAR' check (currency ~ '^[A-Z]{3}$')
);
select app.register_record_table('financial_claims', 'CLM', 'claims');

create table app.payments (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references app.financial_claims(id),
  amount numeric(15,2) not null check (amount > 0),
  paid_on date not null,
  method text, reference_no text,
  via_table text check (via_table in ('cases','executions','settlements','contracts')),
  via_id uuid,
  notes text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index payments_claim_idx on app.payments (claim_id);
select app.register_child_table('payments', 'claim_id', 'financial_claims');

-- ───────── العقود (عقود الشركات وعقود التركيب) ─────────
create table app.contracts (
  id uuid primary key default gen_random_uuid(),
  contract_kind text not null default 'corporate' check (contract_kind in ('corporate','installation')),
  contract_type text not null,            -- توريد، خدمات، صيانة، إيجار، شراكة، مقاولات، وكالة، سرية، تشغيل...
  contract_no text,
  title text not null,
  counterparty_id uuid references app.parties(id),
  value numeric(15,2) check (value >= 0),
  currency text not null default 'SAR',
  start_date date, end_date date,
  auto_renew boolean not null default false,
  renewal_terms text, termination_terms text, penalty_terms text, guarantees text,
  scope_of_work text, project text, site text, execution_status text,
  alert_days int[] not null default '{90,60,30,7}',
  parent_contract_id uuid references app.contracts(id),   -- الملاحق والتعديلات
  legal_notes text,
  check (end_date is null or start_date is null or end_date >= start_date)
);
select app.register_record_table('contracts', 'CON', 'contracts');
create index contracts_end_idx on app.contracts (end_date) where deleted_at is null;

create table app.contract_versions (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references app.contracts(id),
  version_no int not null,
  document_id uuid,
  change_summary text,
  approved_by uuid references app.profiles(id), approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (contract_id, version_no)
);
select app.register_child_table('contract_versions', 'contract_id', 'contracts');

create table app.contract_obligations (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references app.contracts(id),
  kind text not null default 'obligation' check (kind in ('obligation','payment','milestone','handover')),
  description text not null,
  due_date date,
  amount numeric(15,2) check (amount >= 0),
  responsible text,
  status text not null default 'pending' check (status in ('pending','done','late','waived')),
  completed_on date
);
create index contract_obligations_due_idx on app.contract_obligations (due_date);
select app.register_child_table('contract_obligations', 'contract_id', 'contracts');

-- ───────── السندات لأمر والشيكات والضمانات ─────────
create table app.instruments (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('promissory_note','cheque','bank_guarantee','other')),
  instrument_no text not null,
  party_id uuid references app.parties(id),
  guarantor_party_id uuid references app.parties(id),
  amount numeric(15,2) not null check (amount >= 0),
  issue_date date, due_date date, expiry_date date,
  bank text,
  contract_id uuid references app.contracts(id)
);
select app.register_record_table('instruments', 'INS', 'instruments');
create unique index instruments_uq on app.instruments (kind, instrument_no, coalesce(bank, ''))
  where deleted_at is null;

-- ───────── ملفات عملاء الجملة ─────────
create table app.wholesale_profiles (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references app.parties(id),
  client_no text,
  credit_limit numeric(15,2) check (credit_limit >= 0),
  signatories jsonb not null default '[]',
  risk_level text not null default 'low' check (risk_level in ('low','medium','high')),
  required_documents text[] not null default '{cr,vat,national_address,signatory_id,contract,promissory_note}',
  provided_documents text[] not null default '{}'
);
select app.register_record_table('wholesale_profiles', 'WHL', 'wholesale');
create unique index wholesale_party_uq on app.wholesale_profiles (party_id) where deleted_at is null;
create unique index wholesale_client_no_uq on app.wholesale_profiles (client_no) where client_no is not null and deleted_at is null;

-- نسبة اكتمال الملف
create or replace function app.wholesale_completeness(w app.wholesale_profiles) returns int
language sql stable set search_path = '' as $$
  select case when cardinality(w.required_documents) = 0 then 100
    else round(100.0 * cardinality(array(select unnest(w.required_documents) intersect select unnest(w.provided_documents)))
               / cardinality(w.required_documents))::int end
$$;
grant execute on function app.wholesale_completeness(app.wholesale_profiles) to authenticated;

-- ───────── التراضي والصلح ─────────
create table app.settlements (
  id uuid primary key default gen_random_uuid(),
  request_no text,
  platform text not null default 'taradi',
  subject text not null,
  claim_id uuid references app.financial_claims(id),
  first_party_id uuid references app.parties(id),
  second_party_id uuid references app.parties(id),
  session_at timestamptz,
  meeting_url text check (meeting_url is null or meeting_url ~ '^https://'),
  mediator text,
  outcome text check (outcome in ('pending','settled','partially_settled','failed','postponed')),
  minutes text,
  financial_obligations text
);
select app.register_record_table('settlements', 'STL', 'settlements');
create unique index settlements_req_uq on app.settlements (platform, request_no) where request_no is not null and deleted_at is null;

-- ───────── القضايا ─────────
create table app.cases (
  id uuid primary key default gen_random_uuid(),
  case_number text,
  court text, circuit text,
  case_type text, category text,
  filed_on date,
  company_role text not null check (company_role in ('plaintiff','defendant','intervener','other')),
  subject text not null,
  claim_id uuid references app.financial_claims(id),
  lawyer_name text,
  external_counsel_id uuid references app.parties(id),
  risk_level text not null default 'medium' check (risk_level in ('low','medium','high')),
  next_action text, next_action_due date,
  outcome text, closed_on date,
  source_settlement_id uuid references app.settlements(id)
);
select app.register_record_table('cases', 'CAS', 'cases');
create unique index cases_number_uq on app.cases (coalesce(court, ''), case_number)
  where case_number is not null and deleted_at is null;

create table app.case_parties (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references app.cases(id),
  party_id uuid not null references app.parties(id),
  role text not null check (role in ('plaintiff','defendant','intervener','witness','expert','other')),
  unique (case_id, party_id, role)
);
select app.register_child_table('case_parties', 'case_id', 'cases');

create table app.hearings (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references app.cases(id),
  starts_at timestamptz not null,
  location text,
  meeting_url text check (meeting_url is null or meeting_url ~ '^https://'),
  purpose text,
  minutes text,
  outcome text,
  created_at timestamptz not null default now()
);
create index hearings_starts_idx on app.hearings (starts_at);
select app.register_child_table('hearings', 'case_id', 'cases');

create table app.judgments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references app.cases(id),
  judgment_no text,
  judgment_date date not null,
  level text not null default 'first_instance' check (level in ('first_instance','appeal','supreme','final')),
  summary text,
  amount_awarded numeric(15,2) check (amount_awarded >= 0),
  objection_deadline date,
  appeal_status text check (appeal_status in ('none','filed','accepted','rejected','withdrawn')),
  is_final boolean not null default false,
  created_at timestamptz not null default now()
);
select app.register_child_table('judgments', 'case_id', 'cases');

-- الخط الزمني للقضية
create table app.case_events (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references app.cases(id),
  occurred_at timestamptz not null default now(),
  event_type text not null,
  title text not null,
  details text,
  source_table text, source_id uuid,
  created_by uuid default auth.uid()
);
create index case_events_case_idx on app.case_events (case_id, occurred_at);
select app.register_child_table('case_events', 'case_id', 'cases');

-- ───────── طلبات التنفيذ ─────────
create table app.executions (
  id uuid primary key default gen_random_uuid(),
  request_no text,
  submitted_on date,
  court text, circuit text,
  applicant_party_id uuid references app.parties(id),
  respondent_party_id uuid references app.parties(id),
  instrument_type text,
  instrument_no text,
  instrument_value numeric(15,2) check (instrument_value >= 0),
  claim_id uuid references app.financial_claims(id),
  case_id uuid references app.cases(id),
  contract_id uuid references app.contracts(id),
  instrument_id uuid references app.instruments(id),
  decisions text,
  next_action text, next_action_due date
);
select app.register_record_table('executions', 'EXE', 'executions');
create unique index executions_req_uq on app.executions (coalesce(court, ''), request_no)
  where request_no is not null and deleted_at is null;

-- ───────── التحقيقات الإدارية ─────────
create table app.investigations (
  id uuid primary key default gen_random_uuid(),
  employee_name text not null,
  employee_no text,
  employee_party_id uuid references app.parties(id),
  department text,
  violation_type text not null,
  incident_date date, investigation_date date,
  incident_details text,
  employee_statement text,
  minutes text,
  recommendation text,
  final_decision text,
  investigator_id uuid references app.profiles(id)
);
select app.register_record_table('investigations', 'INV', 'investigations', 3::smallint);

create table app.investigation_statements (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references app.investigations(id),
  witness_name text not null,
  statement text not null,
  given_at timestamptz not null default now()
);
select app.register_child_table('investigation_statements', 'investigation_id', 'investigations');

-- ───────── المخالفات ─────────
create table app.violations (
  id uuid primary key default gen_random_uuid(),
  violation_no text not null,
  issuer text not null,
  category text not null default 'government' check (category in ('government','administrative','internal')),
  facility text,
  violation_date date,
  violation_type text,
  description text,
  amount numeric(15,2) not null default 0 check (amount >= 0),
  objection_deadline date,
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','partially_paid','paid','cancelled')),
  paid_amount numeric(15,2) not null default 0 check (paid_amount >= 0),
  objection_status text not null default 'none' check (objection_status in ('none','submitted','accepted','partially_accepted','rejected')),
  objection_no text,
  objection_result text,
  amount_after_reduction numeric(15,2) check (amount_after_reduction >= 0)
);
select app.register_record_table('violations', 'VIO', 'violations');
create unique index violations_uq on app.violations (issuer, violation_no) where deleted_at is null;

-- ───────── التصديقات ─────────
create table app.attestations (
  id uuid primary key default gen_random_uuid(),
  request_no text,
  request_date date, attested_on date,
  authority text not null check (authority in ('chamber','mofa','other')),
  attestation_type text not null check (attestation_type in ('letter','cheque','contract','power_of_attorney','other')),
  account_label text,          -- اسم الحساب أو المنشأة المستخدمة فقط، دون كلمات مرور
  facility text,
  document_type text,
  fees numeric(15,2) check (fees >= 0)
);
select app.register_record_table('attestations', 'ATT', 'attestations');

-- ───────── المستندات (لا يُحذف الأصل، والإصدارات محفوظة) ─────────
create table app.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  folder text, category text,
  current_version int not null default 1
);
select app.register_record_table('documents', 'DOC', 'documents');

create table app.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references app.documents(id),
  version_no int not null,
  storage_path text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 52428800),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  note text,
  uploaded_by uuid default auth.uid(),
  uploaded_at timestamptz not null default now(),
  unique (document_id, version_no)
);
select app.register_child_table('document_versions', 'document_id', 'documents');
create trigger document_versions_append_only before update on app.document_versions
  for each row execute function app.tg_append_only();

-- ربط المستند بأكثر من معاملة
create table app.document_links (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references app.documents(id),
  entity_table text not null references app.record_tables(table_name),
  entity_id uuid not null,
  unique (document_id, entity_table, entity_id)
);
select app.register_child_table('document_links', 'document_id', 'documents');

-- ───────── المهام ─────────
create table app.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  due_at timestamptz,
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  entity_table text references app.record_tables(table_name),
  entity_id uuid,
  escalated_at timestamptz
);
select app.register_record_table('tasks', 'TSK', 'tasks');

-- الأعمدة الموحدة للحالة: قيم محددة لكل وحدة
alter table app.cases add constraint cases_status_chk check (status in ('open','pending_judgment','judged','appealed','closed','archived'));
alter table app.executions add constraint executions_status_chk check (status in ('open','in_progress','partially_collected','collected','suspended','closed'));
alter table app.settlements add constraint settlements_status_chk check (status in ('open','scheduled','completed','converted','closed'));
alter table app.investigations add constraint investigations_status_chk check (status in ('open','in_progress','pending_decision','closed'));
alter table app.violations add constraint violations_status_chk check (status in ('open','closed'));
alter table app.contracts add constraint contracts_status_chk check (status in ('open','draft','active','expired','terminated','renewed'));
alter table app.tasks add constraint tasks_status_chk check (status in ('open','in_progress','done','cancelled'));

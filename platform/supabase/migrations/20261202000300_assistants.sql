-- الفريق الإلكتروني: كل موظف محرك قواعد حقيقي يقرأ قاعدة البيانات ويكتب ملاحظات دون تكرار.
-- لا ذكاء اصطناعي في هذه المحركات: قواعد ثابتة قابلة للاختبار ومجانية.

insert into app.assistants (key, name_ar, description, engine) values
  ('office_manager', 'مدير المكتب', 'يرتب أولويات اليوم ويعد ملخص بداية اليوم ونهايته', 'rules'),
  ('cases',          'موظف القضايا', 'الجلسات دون نتيجة، مواعيد الاعتراض على الأحكام، القضايا دون إجراء قادم', 'rules'),
  ('collections',    'موظف التنفيذ والتحصيل', 'الأرصدة، الدفعات الزائدة، الأحكام غير المنفذة، طلبات التنفيذ دون مطالبة', 'rules'),
  ('violations',     'موظف المخالفات', 'الاعتراضات المعلقة، نتائج الاعتراض الناقصة، أخطاء السداد', 'rules'),
  ('investigations', 'موظف التحقيقات', 'التحقيقات الطويلة، التحقيقات دون أقوال', 'rules'),
  ('contracts',      'موظف العقود', 'العقود المنتهية بحالة سارية، التجديد التلقائي دون شروط', 'rules'),
  ('attestations',   'موظف التصديقات', 'طلبات التصديق المتأخرة', 'rules'),
  ('wholesale',      'موظف عملاء الجملة', 'الملفات الناقصة، الحد الائتماني دون ضمان', 'rules'),
  ('archivist',      'موظف الأرشفة', 'المستندات غير المرتبطة، الوارد المتأخر', 'rules'),
  ('auditor',        'المدقق الإلكتروني', 'التكرار، البيانات الناقصة، التعارضات المالية', 'rules'),
  ('counsel',        'المستشار القانوني', 'بحث في مكتبة الأنظمة المحلية مع رابط المصدر الرسمي، دون اختلاق مواد', 'retrieval'),
  ('tech',           'الموظف التقني', 'سلامة سجل التدقيق، النسخ الاحتياطية، أعطال المحركات', 'rules')
on conflict (key) do nothing;

create table app.briefings (
  id uuid primary key default gen_random_uuid(),
  for_date date not null,
  kind text not null check (kind in ('morning','evening')),
  content jsonb not null,
  created_at timestamptz not null default now(),
  unique (for_date, kind)
);
alter table app.briefings enable row level security;
create policy read_briefings on app.briefings for select to authenticated using (app.can('assistants', 'view'));
grant select on app.briefings to authenticated;

create or replace function app._finding(p_assistant text, p_code text, p_severity text, p_title text, p_detail text,
  p_suggestion text, p_table text, p_id uuid, p_ref text, p_module text, p_branch uuid, p_conf smallint,
  p_assigned uuid, p_creator uuid, p_extra_key text default '') returns void
language sql security definer set search_path = '' as $$
  insert into app.assistant_findings (assistant, code, fingerprint, severity, title, detail, suggestion, source_table,
    source_id, record_ref, module, branch_id, confidentiality, assigned_to, created_by, last_seen)
  values (p_assistant, p_code, p_assistant || ':' || p_code || ':' || coalesce(p_id::text, '') || ':' || p_extra_key,
    p_severity, p_title, p_detail, p_suggestion, p_table, p_id, p_ref, p_module, p_branch, coalesce(p_conf, 1), p_assigned, p_creator, clock_timestamp())
  -- clock_timestamp وليس now: التشغيل كله داخل معاملة واحدة، وnow ثابت عند بدايتها
  on conflict (fingerprint) do update set last_seen = clock_timestamp(), resolved_at = null, title = excluded.title,
    detail = excluded.detail, severity = excluded.severity, branch_id = excluded.branch_id,
    confidentiality = excluded.confidentiality, assigned_to = excluded.assigned_to
$$;

create or replace function app._run_one(p_key text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  case p_key
  when 'cases' then
    perform app._finding('cases', 'hearing_no_outcome', 'medium', 'جلسة سابقة دون نتيجة أو محضر',
      'جلسة ' || to_char(h.starts_at at time zone 'Asia/Riyadh', 'YYYY-MM-DD'), 'سجّل نتيجة الجلسة أو أرفق المحضر',
      'cases', c.id, c.ref, 'cases', c.branch_id, c.confidentiality, c.assigned_to, c.created_by, h.id::text)
    from app.hearings h join app.cases c on c.id = h.case_id
    where c.deleted_at is null and h.starts_at < now() - interval '1 day' and h.starts_at > now() - interval '120 days'
      and h.outcome is null and h.minutes is null;
    perform app._finding('cases', 'judgment_objection_soon', 'high', 'موعد اعتراض على حكم خلال 5 أيام',
      'آخر موعد ' || j.objection_deadline, 'قرّر الاعتراض أو القبول وسجّل القرار',
      'cases', c.id, c.ref, 'cases', c.branch_id, c.confidentiality, c.assigned_to, c.created_by, j.id::text)
    from app.judgments j join app.cases c on c.id = j.case_id
    where c.deleted_at is null and not j.is_final and j.appeal_status is null
      and j.objection_deadline between current_date and current_date + 5;
    perform app._finding('cases', 'no_next_action', 'low', 'قضية قائمة دون إجراء قادم', c.subject,
      'حدد الإجراء القادم وموعده', 'cases', c.id, c.ref, 'cases', c.branch_id, c.confidentiality, c.assigned_to, c.created_by)
    from app.cases c
    where c.deleted_at is null and c.status not in ('closed','archived') and c.next_action is null
      and c.created_at < now() - interval '3 days'
      and not exists (select 1 from app.hearings h where h.case_id = c.id and h.starts_at > now());

  when 'collections' then
    perform app._finding('collections', 'overpaid', 'high', 'التحصيل يتجاوز مبلغ المطالبة',
      'المحصّل ' || b.collected_amount || ' من ' || coalesce(c.awarded_amount, c.claimed_amount), 'راجع الدفعات المسجلة، فقد يكون فيها تكرار',
      'financial_claims', c.id, c.ref, 'claims', c.branch_id, c.confidentiality, c.assigned_to, c.created_by)
    from app.financial_claims c join app.claim_balances b on b.claim_id = c.id
    where b.collected_amount > coalesce(c.awarded_amount, c.claimed_amount) and coalesce(c.awarded_amount, c.claimed_amount) > 0;
    perform app._finding('collections', 'execution_no_claim', 'medium', 'طلب تنفيذ غير مربوط بمطالبة مالية',
      coalesce(x.request_no, x.ref), 'اربط الطلب بالمطالبة حتى يُحتسب التحصيل والمتبقي',
      'executions', x.id, x.ref, 'executions', x.branch_id, x.confidentiality, x.assigned_to, x.created_by)
    from app.executions x where x.deleted_at is null and x.claim_id is null;
    perform app._finding('collections', 'judged_not_executed', 'medium', 'حكم لصالح الشركة دون طلب تنفيذ منذ 30 يومًا',
      c.subject, 'حوّل القضية إلى طلب تنفيذ بضغطة واحدة من ملفها',
      'cases', c.id, c.ref, 'cases', c.branch_id, c.confidentiality, c.assigned_to, c.created_by)
    from app.cases c join app.financial_claims f on f.id = c.claim_id
    join app.claim_balances b on b.claim_id = f.id
    where c.deleted_at is null and f.company_side = 'creditor' and f.awarded_amount > 0 and b.remaining_amount > 0
      and not exists (select 1 from app.executions x where x.claim_id = f.id and x.deleted_at is null)
      and exists (select 1 from app.judgments j where j.case_id = c.id and j.judgment_date < current_date - 30);

  when 'violations' then
    perform app._finding('violations', 'objection_pending_long', 'medium', 'اعتراض دون نتيجة منذ أكثر من 60 يومًا',
      v.issuer || ' · ' || v.violation_no, 'تابع نتيجة الاعتراض مع الجهة',
      'violations', v.id, v.ref, 'violations', v.branch_id, v.confidentiality, v.assigned_to, v.created_by)
    from app.violations v where v.deleted_at is null and v.objection_status = 'submitted' and v.updated_at < now() - interval '60 days';
    perform app._finding('violations', 'accepted_no_amount', 'medium', 'اعتراض مقبول دون تسجيل المبلغ بعد التخفيض',
      v.issuer || ' · ' || v.violation_no, 'سجّل المبلغ بعد التخفيض (صفر إن أُلغيت) ليُحتسب التوفير',
      'violations', v.id, v.ref, 'violations', v.branch_id, v.confidentiality, v.assigned_to, v.created_by)
    from app.violations v where v.deleted_at is null and v.objection_status in ('accepted','partially_accepted') and v.amount_after_reduction is null;
    perform app._finding('violations', 'paid_exceeds', 'high', 'المسدد يتجاوز قيمة المخالفة',
      v.paid_amount || ' من ' || coalesce(v.amount_after_reduction, v.amount), 'راجع مبلغ السداد',
      'violations', v.id, v.ref, 'violations', v.branch_id, v.confidentiality, v.assigned_to, v.created_by)
    from app.violations v where v.deleted_at is null and v.paid_amount > coalesce(v.amount_after_reduction, v.amount);

  when 'investigations' then
    perform app._finding('investigations', 'open_long', 'medium', 'تحقيق مفتوح منذ أكثر من 30 يومًا',
      'منذ ' || (current_date - i.created_at::date) || ' يومًا', 'أكمل المحضر والتوصية أو أغلق التحقيق',
      'investigations', i.id, i.ref, 'investigations', i.branch_id, i.confidentiality, i.assigned_to, i.created_by)
    from app.investigations i where i.deleted_at is null and i.status <> 'closed' and i.created_at < now() - interval '30 days';
    perform app._finding('investigations', 'no_statement', 'low', 'تحقيق دون أقوال مسجلة',
      null, 'سجّل أقوال الموظف أو الشهود',
      'investigations', i.id, i.ref, 'investigations', i.branch_id, i.confidentiality, i.assigned_to, i.created_by)
    from app.investigations i where i.deleted_at is null and i.status <> 'closed' and i.employee_statement is null
      and i.created_at < now() - interval '7 days'
      and not exists (select 1 from app.investigation_statements s where s.investigation_id = i.id);

  when 'contracts' then
    perform app._finding('contracts', 'expired_still_active', 'medium', 'عقد انتهت مدته وحالته ما زالت سارية',
      c.title || ' · انتهى ' || c.end_date, 'جدد العقد أو غيّر حالته إلى منتهٍ',
      'contracts', c.id, c.ref, 'contracts', c.branch_id, c.confidentiality, c.assigned_to, c.created_by)
    from app.contracts c where c.deleted_at is null and c.status = 'active' and c.end_date < current_date;
    perform app._finding('contracts', 'auto_renew_no_terms', 'low', 'عقد بتجديد تلقائي دون شروط تجديد مسجلة',
      c.title, 'سجّل شروط التجديد ومدة الإشعار', 'contracts', c.id, c.ref, 'contracts', c.branch_id, c.confidentiality, c.assigned_to, c.created_by)
    from app.contracts c where c.deleted_at is null and c.status = 'active' and c.auto_renew and c.renewal_terms is null;

  when 'attestations' then
    perform app._finding('attestations', 'pending_long', 'low', 'طلب تصديق دون إنجاز منذ أكثر من 14 يومًا',
      coalesce(a.request_no, a.ref), 'تابع الطلب مع الجهة أو سجّل تاريخ التصديق',
      'attestations', a.id, a.ref, 'attestations', a.branch_id, a.confidentiality, a.assigned_to, a.created_by)
    from app.attestations a where a.deleted_at is null and a.attested_on is null and a.status = 'open'
      and coalesce(a.request_date, a.created_at::date) < current_date - 14;

  when 'wholesale' then
    perform app._finding('wholesale', 'incomplete', case when app.wholesale_completeness(w) < 50 then 'medium' else 'low' end,
      'ملف عميل جملة غير مكتمل (' || app.wholesale_completeness(w) || '%)', p.name_ar,
      'الناقص: ' || array_to_string(array(select unnest(w.required_documents) except select unnest(w.provided_documents)), '، '),
      'wholesale_profiles', w.id, w.ref, 'wholesale', w.branch_id, w.confidentiality, w.assigned_to, w.created_by)
    from app.wholesale_profiles w join app.parties p on p.id = w.party_id
    where w.deleted_at is null and app.wholesale_completeness(w) < 100;
    perform app._finding('wholesale', 'credit_no_guarantee', 'high', 'حد ائتماني دون سند لأمر أو ضمان', p.name_ar,
      'أضف سندًا لأمر أو ضمانًا بنكيًا للعميل', 'wholesale_profiles', w.id, w.ref, 'wholesale', w.branch_id, w.confidentiality, w.assigned_to, w.created_by)
    from app.wholesale_profiles w join app.parties p on p.id = w.party_id
    where w.deleted_at is null and coalesce(w.credit_limit, 0) > 0
      and not exists (select 1 from app.instruments i where i.party_id = w.party_id and i.deleted_at is null
                      and (i.expiry_date is null or i.expiry_date >= current_date));

  when 'archivist' then
    perform app._finding('archivist', 'unlinked_document', 'low', 'مستند غير مربوط بأي معاملة', d.title,
      'اربطه بالقضية أو العقد أو الملف المناسب', 'documents', d.id, d.ref, 'documents', d.branch_id, d.confidentiality, d.assigned_to, d.created_by)
    from app.documents d where d.deleted_at is null and d.created_at < now() - interval '1 day'
      and not exists (select 1 from app.document_links l where l.document_id = d.id);
    perform app._finding('archivist', 'inbox_stale', 'medium', 'وارد لم يُراجع منذ أكثر من 3 أيام',
      left(coalesce(i.file_name, i.raw_text, ''), 80), 'راجعه واعتمده أو ارفضه',
      'intake_items', i.id, i.ref, 'inbox', i.branch_id, i.confidentiality, i.assigned_to, i.created_by)
    from app.intake_items i where i.deleted_at is null and i.status in ('open','proposed','needs_info') and i.created_at < now() - interval '3 days';

  when 'auditor' then
    perform app._finding('auditor', 'duplicate_party', 'medium', 'طرفان بالاسم نفسه', p.name_ar,
      'تحقق من أنهما طرف واحد ودمج المعاملات إن لزم', 'parties', p.id, p.ref, 'parties', p.branch_id, p.confidentiality, p.assigned_to, p.created_by)
    from app.parties p where p.deleted_at is null and exists (
      select 1 from app.parties o where o.deleted_at is null and o.id <> p.id and app.norm_ar(o.name_ar) = app.norm_ar(p.name_ar));
    perform app._finding('auditor', 'case_missing_number', 'low', 'قضية دون رقم أو محكمة بعد 7 أيام', c.subject,
      'أكمل رقم القضية والمحكمة', 'cases', c.id, c.ref, 'cases', c.branch_id, c.confidentiality, c.assigned_to, c.created_by)
    from app.cases c where c.deleted_at is null and (c.case_number is null or c.court is null) and c.created_at < now() - interval '7 days';
    perform app._finding('auditor', 'awarded_exceeds_claimed', 'medium', 'المحكوم به أكبر من المطالب به',
      c.awarded_amount || ' مقابل ' || c.claimed_amount, 'تحقق من المبلغين', 'financial_claims', c.id, c.ref, 'claims',
      c.branch_id, c.confidentiality, c.assigned_to, c.created_by)
    from app.financial_claims c where c.deleted_at is null and c.awarded_amount > c.claimed_amount and c.claimed_amount > 0;
    perform app._finding('auditor', 'closed_with_balance', 'medium', 'قضية مغلقة ولها رصيد غير محصل',
      'المتبقي ' || b.remaining_amount, 'أنشئ طلب تنفيذ أو سجّل التسوية', 'cases', c.id, c.ref, 'cases',
      c.branch_id, c.confidentiality, c.assigned_to, c.created_by)
    from app.cases c join app.financial_claims f on f.id = c.claim_id join app.claim_balances b on b.claim_id = f.id
    where c.deleted_at is null and c.status in ('closed','archived') and f.company_side = 'creditor' and b.remaining_amount > 0
      and not exists (select 1 from app.executions x where x.claim_id = f.id and x.deleted_at is null and x.status not in ('closed'));

  when 'counsel' then
    if not exists (select 1 from app.law_articles limit 1) then
      raise exception 'law_library_empty';
    end if;

  when 'tech' then
    if not (select ok from app.verify_audit_chain()) then
      perform app._finding('tech', 'audit_chain_broken', 'high', 'سجل التدقيق غير سليم', null,
        'أوقف التعديلات وراجع سجل التدقيق فورًا', null, null, null, 'health', null, 1::smallint, null, null);
    end if;
    if not exists (select 1 from app.backup_runs where ok and kind = 'backup' and finished_at > now() - interval '7 days') then
      perform app._finding('tech', 'no_recent_backup', 'high', 'لا توجد نسخة احتياطية ناجحة خلال 7 أيام', null,
        'شغّل النسخ الاحتياطي وتحقق من وصوله إلى وجهته', null, null, null, 'health', null, 1::smallint, null, null);
    end if;
    perform app._finding('tech', 'assistant_failing', 'medium', 'تعطل محرك: ' || a.name_ar, a.last_error,
      'راجع الخطأ', null, null, null, 'health', null, 1::smallint, null, null, a.key)
    from app.assistants a where a.is_enabled and a.last_ok = false and a.key <> 'tech';

  when 'office_manager' then
    insert into app.briefings (for_date, kind, content)
    values ((now() at time zone 'Asia/Riyadh')::date,
            case when extract(hour from now() at time zone 'Asia/Riyadh') < 14 then 'morning' else 'evening' end,
            app.briefing_content())
    on conflict (for_date, kind) do update set content = excluded.content, created_at = now();
  else
    raise exception 'unknown_assistant: %', p_key;
  end case;
end $$;

-- يشغّل موظفًا واحدًا أو الجميع، ويسجل النجاح أو الخطأ لكل محرك، ويغلق الملاحظات التي زال سببها
create or replace function app.run_assistants(p_key text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a record; v_start timestamptz; v_res jsonb := '{}';
begin
  if auth.uid() is not null and not app.can('assistants', 'edit') then raise exception 'not_allowed' using errcode = '42501'; end if;
  for a in select * from app.assistants where is_enabled and (p_key is null or key = p_key) order by key = 'tech', key loop
    v_start := clock_timestamp();
    begin
      perform app._run_one(a.key);
      update app.assistant_findings set resolved_at = now()
       where assistant = a.key and resolved_at is null and last_seen < v_start;
      update app.assistants set last_run_at = now(), last_ok = true, last_error = null,
        last_duration_ms = (extract(epoch from clock_timestamp() - v_start) * 1000)::int,
        open_findings = (select count(*) from app.assistant_findings f where f.assistant = a.key and f.resolved_at is null and f.dismissed_at is null)
       where key = a.key;
      v_res := v_res || jsonb_build_object(a.key, 'ok');
    exception when others then
      update app.assistants set last_run_at = now(), last_ok = false, last_error = sqlerrm,
        last_duration_ms = (extract(epoch from clock_timestamp() - v_start) * 1000)::int where key = a.key;
      v_res := v_res || jsonb_build_object(a.key, sqlerrm);
    end;
  end loop;
  return v_res;
end $$;

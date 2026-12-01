-- تخزين المستندات: حاوية خاصة (غير عامة)، والوصول للملف يتبع صلاحية السجل المرتبط به.
-- يُطبَّق على Supabase فقط (مخطط storage غير موجود في قاعدة الاختبار المحلية).
do $$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'storage schema not present: skipping (local test database)';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('documents', 'documents', false, 52428800,
          array['application/pdf','image/png','image/jpeg','image/webp','image/heic','text/plain','message/rfc822',
                'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

  -- الرفع: لمن يملك إضافة المستندات أو الوارد
  execute $p$drop policy if exists tl_documents_insert on storage.objects$p$;
  execute $p$create policy tl_documents_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'documents' and (app.can('documents','create') or app.can('inbox','create')))$p$;

  -- القراءة: الملف المسجل في document_versions لمستند يراه المستخدم (RLS على documents)،
  -- أو ملف رفعه المستخدم نفسه ولم يُسجَّل بعد (أثناء الإدخال)
  execute $p$drop policy if exists tl_documents_select on storage.objects$p$;
  execute $p$create policy tl_documents_select on storage.objects for select to authenticated
    using (bucket_id = 'documents' and (
      exists (select 1 from app.document_versions v join app.documents d on d.id = v.document_id where v.storage_path = name)
      or owner_id = auth.uid()::text))$p$;
  -- لا تعديل ولا حذف للملفات الأصلية من التطبيق
end $$;

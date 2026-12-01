-- تقوية نهائية: لا تُستدعى أي دالة داخلية مباشرة. يُمنح التنفيذ لقائمة صريحة فقط.
-- (الدوال من نوع security definer مثل audit_write وcal_upsert لو تُركت متاحة لأمكن تزوير السجلات بها)
alter default privileges in schema app revoke execute on functions from public;
revoke execute on all functions in schema app from public, anon, authenticated;

grant execute on function
  app.can_on(text,text,uuid,smallint,uuid,uuid),
  app.can(text,text),
  app.my_permissions(),
  app.current_profile(),
  app.log_access(text,text,uuid,jsonb,text),
  app.verify_audit_chain(),
  app.wholesale_completeness(app.wholesale_profiles),
  app.convert_settlement_to_case(uuid,text,text),
  app.convert_case_to_execution(uuid,text,text),
  app.dashboard_stats(),
  app.create_display_token(text,boolean,int)
to authenticated;

grant execute on function app.display_stats(text) to anon, authenticated;

-- دوال تُستخدم داخل سياسات RLS أو قيود الجداول وتُقيَّم بصلاحية المستخدم: تحتاج إذن تنفيذ
grant execute on function app.action_allowed(app.role_permissions, text),
  app.override_allowed(app.user_permission_overrides, text),
  app.day_start(date) to authenticated;

-- لا وصول لجداول التشغيل الداخلية
revoke all on app.ref_counters from anon, authenticated;
revoke all on all tables in schema app from anon;
revoke all on all sequences in schema app from anon, authenticated;

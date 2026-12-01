-- تقوية بعد إضافات الإدارة بشخص واحد: لا تُستدعى إلا الدوال المدرجة صراحة.
revoke execute on all functions in schema app from public, anon, authenticated;

grant execute on function
  app.can_on(text,text,uuid,smallint,uuid,uuid), app.can(text,text), app.my_permissions(), app.current_profile(),
  app.log_access(text,text,uuid,jsonb,text), app.verify_audit_chain(),
  app.wholesale_completeness(app.wholesale_profiles),
  app.convert_settlement_to_case(uuid,text,text), app.convert_case_to_execution(uuid,text,text),
  app.dashboard_stats(), app.create_display_token(text,boolean,int),
  app.today(int), app.attention_items(), app.attention_act(text,text,timestamptz,timestamptz),
  app.finance_summary(date,date), app.search(text,int), app.undo_last_change(text,uuid),
  app.run_assistants(text), app.activate_emergency(text,int), app.end_emergency(uuid), app.revoke_sessions(uuid),
  app.law_search(text,int,boolean), app.system_health(), app.report_data(date,date)
to authenticated;
grant execute on function app.display_stats(text) to anon, authenticated;

-- دوال مساعدة تُقيَّم داخل سياسات أو دوال تعمل بصلاحية المستخدم
grant execute on function app.action_allowed(app.role_permissions, text), app.override_allowed(app.user_permission_overrides, text),
  app.day_start(date), app.urgency(timestamptz), app.risk_bonus(text), app.norm_ar(text) to authenticated;

-- FORCE RLS لا يضيف حماية للمستخدمين (يتصلون بدور authenticated)، لكنه يعطل الدوال الداخلية المملوكة للمالك
-- (التقويم والفريق الإلكتروني والتقارير المجدولة) على Supabase حيث المالك ليس superuser. لذلك يُلغى.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'app' loop
    execute format('alter table app.%I no force row level security', t);
  end loop;
end $$;

revoke all on app.ref_counters from anon, authenticated;
revoke all on all tables in schema app from anon;
revoke all on all sequences in schema app from anon, authenticated;

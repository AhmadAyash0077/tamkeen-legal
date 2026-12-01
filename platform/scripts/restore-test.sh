#!/usr/bin/env bash
# اختبار استعادة فعلي: يفك تشفير نسخة احتياطية، ويستعيدها في قاعدة فارغة مؤقتة، ويطابق عدد السجلات
# لكل جدول مع بيان النسخة، ويتحقق من سلسلة سجل التدقيق، ثم يسجل النتيجة في المصدر.
#
# الاستخدام:
#   BACKUP_FILE=.../legal-backup-XXXX.tar.enc  BACKUP_PASSPHRASE_FILE=...  RESTORE_ADMIN_URL=postgresql://.../postgres \
#   [SOURCE_DATABASE_URL=postgresql://...]  [RESTORE_PREPARE_SQL=supabase/tests/00_local_auth_stub.sql]  scripts/restore-test.sh
set -euo pipefail

: "${BACKUP_FILE:?BACKUP_FILE is required}"
: "${BACKUP_PASSPHRASE_FILE:?BACKUP_PASSPHRASE_FILE is required}"
: "${RESTORE_ADMIN_URL:?RESTORE_ADMIN_URL (a server where a temporary database can be created) is required}"

STARTED=$(date -u +%Y-%m-%dT%H:%M:%SZ)
WORK=$(mktemp -d)
DB="legal_restore_test_$(date +%s)"
TARGET=$(printf '%s' "$RESTORE_ADMIN_URL" | sed -E "s#/postgres(\?|$)#/$DB\1#")
[ "$TARGET" != "$RESTORE_ADMIN_URL" ] || { echo "RESTORE_ADMIN_URL must point to the 'postgres' database" >&2; exit 1; }
cleanup() { psql "$RESTORE_ADMIN_URL" -q -c "drop database if exists $DB with (force)" >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT

record() {
  [ -n "${SOURCE_DATABASE_URL:-}" ] || return 0
  psql "$SOURCE_DATABASE_URL" -q -c "insert into app.backup_runs (started_at, finished_at, ok, kind, destination, error)
    values ('$STARTED', now(), $1, 'restore_test', '$(basename "$BACKUP_FILE")', ${2:-null})" || true
}
fail() { record false "'$(echo "$1" | tr -d "'")'"; echo "RESTORE TEST FAILED: $1" >&2; exit 1; }

# التحقق من سلامة الملف قبل فك التشفير
if [ -f "$BACKUP_FILE.sha256" ]; then
  (cd "$(dirname "$BACKUP_FILE")" && (sha256sum -c "$(basename "$BACKUP_FILE").sha256" 2>/dev/null || shasum -a 256 -c "$(basename "$BACKUP_FILE").sha256")) >/dev/null || fail "checksum mismatch"
fi
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass "file:$BACKUP_PASSPHRASE_FILE" -in "$BACKUP_FILE" | tar -C "$WORK" -xf - || fail "decrypt (wrong passphrase or damaged file)"

psql "$RESTORE_ADMIN_URL" -v ON_ERROR_STOP=1 -q -c "create database $DB" || fail "create temp database"
if [ -n "${RESTORE_PREPARE_SQL:-}" ]; then psql "$TARGET" -v ON_ERROR_STOP=1 -q -f "$RESTORE_PREPARE_SQL" >/dev/null || fail "prepare"; fi

# الحسابات أولًا ثم مخطط التطبيق (ملفات الأعمال تشير إلى الحسابات)، مع تعطيل المشغلات أثناء الاستعادة
# أخطاء معروفة غير مؤثرة تُتجاهل وحدها: إعداد transaction_timeout الذي تكتبه أدوات PostgreSQL 17+ ولا تعرفه الإصدارات الأقدم،
# وتحذيرات الأدوار والملكية. أي خطأ آخر يُفشل الاختبار، ومطابقة الأعداد بعدها شرط إضافي.
IGNORABLE='unrecognized configuration parameter "transaction_timeout"|role .* does not exist|must be owner'
restore() { # $1 الملف، $2 اسمه، بقية الوسائط لـ pg_restore
  local file=$1 name=$2; shift 2
  pg_restore --dbname="$TARGET" --no-owner "$@" "$file" 2>"$WORK/$name.err" && return 0
  if grep -E "ERROR" "$WORK/$name.err" | grep -vqE "$IGNORABLE"; then cat "$WORK/$name.err" >&2; fail "restore $name"; fi
}
restore "$WORK/auth.dump" auth --data-only --disable-triggers
restore "$WORK/app.dump" app

# مطابقة الأعداد مع البيان
MISMATCH=$(psql "$TARGET" -At -v ON_ERROR_STOP=1 <<SQL
with m as (select key as t, value::bigint as n from json_each_text('$(cat "$WORK/manifest.json")'::json))
select string_agg(m.t || ' expected ' || m.n || ' got ' || coalesce(r.n, -1), '; ')
from m left join lateral (
  select (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from app.%I', m.t), false, true, '')))[1]::text::bigint as n
) r on true
where coalesce(r.n, -1) <> m.n;
SQL
) || fail "count query"
[ -z "$MISMATCH" ] || fail "row counts differ: $MISMATCH"

CHAIN=$(psql "$TARGET" -At -c "select ok from app.verify_audit_chain()") || fail "audit chain check"
[ "$CHAIN" = "t" ] || fail "audit chain broken after restore"

TABLES=$(psql "$TARGET" -At -c "select count(*) from pg_tables where schemaname = 'app'")
record true
echo "restore test ok: $TABLES tables restored, all row counts match, audit chain intact"

#!/usr/bin/env bash
# اختبار النسخ والاستعادة من البداية للنهاية على قاعدة اختبار محلية (بيانات اصطناعية).
# ADMIN_URL: رابط قاعدة postgres على خادم الاختبار.
set -euo pipefail
ADMIN_URL="${TEST_DATABASE_ADMIN_URL:-postgresql://postgres@localhost:54329/postgres?host=/tmp}"
SRC_DB="legal_backup_src"
SRC=$(printf '%s' "$ADMIN_URL" | sed -E "s#/postgres(\?|$)#/$SRC_DB\1#")
W=$(mktemp -d); trap 'rm -rf "$W"; psql "$ADMIN_URL" -q -c "drop database if exists $SRC_DB with (force)" >/dev/null 2>&1 || true' EXIT
cd "$(dirname "$0")/../.."

psql "$ADMIN_URL" -q -c "drop database if exists $SRC_DB with (force)" -c "create database $SRC_DB"
for f in supabase/tests/00_local_auth_stub.sql supabase/migrations/*.sql; do psql "$SRC" -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null; done
psql "$SRC" -q -v ON_ERROR_STOP=1 <<'SQL'
insert into app.cases (company_role, subject) select 'plaintiff', 'قضية اصطناعية ' || g from generate_series(1, 25) g;
insert into app.financial_claims (company_side, claimed_amount) values ('creditor', 1000.50);
SQL
openssl rand -base64 48 > "$W/pass"
DATABASE_URL="$SRC" BACKUP_DIR="$W/out" BACKUP_PASSPHRASE_FILE="$W/pass" scripts/backup.sh
BACKUP_FILE=$(ls "$W"/out/*.enc) BACKUP_PASSPHRASE_FILE="$W/pass" RESTORE_ADMIN_URL="$ADMIN_URL" SOURCE_DATABASE_URL="$SRC" \
  RESTORE_PREPARE_SQL=supabase/tests/00_local_auth_stub.sql scripts/restore-test.sh
# كلمة مرور خاطئة يجب أن تُرفض
openssl rand -base64 48 > "$W/wrong"
if BACKUP_FILE=$(ls "$W"/out/*.enc) BACKUP_PASSPHRASE_FILE="$W/wrong" RESTORE_ADMIN_URL="$ADMIN_URL" scripts/restore-test.sh >/dev/null 2>&1; then
  echo "FAIL: wrong passphrase was accepted" >&2; exit 1
fi
OK=$(psql "$SRC" -At -c "select count(*) from app.backup_runs where ok")
[ "$OK" = "2" ] || { echo "FAIL: expected 2 successful runs recorded, got $OK" >&2; exit 1; }
echo "backup/restore test: PASS"

#!/usr/bin/env bash
# نسخة احتياطية مشفرة لقاعدة البيانات (ومرفقات التخزين إن طُلب).
# لا تُرفع النسخ إلى GitHub أبدًا (المستودع عام). الوجهة مجلد محلي أو قرص خارجي أو مجلد مزامنة.
#
# الاستخدام:
#   DATABASE_URL=postgresql://...  BACKUP_DIR=/path/to/backups  BACKUP_PASSPHRASE_FILE=~/.legal-backup-pass  scripts/backup.sh
# اختياري لنسخ المرفقات: SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${BACKUP_DIR:?BACKUP_DIR is required}"
: "${BACKUP_PASSPHRASE_FILE:?BACKUP_PASSPHRASE_FILE is required (file with a long random passphrase, kept outside the server)}"
[ -s "$BACKUP_PASSPHRASE_FILE" ] || { echo "passphrase file is empty or missing" >&2; exit 1; }

STAMP=$(date -u +%Y%m%dT%H%M%SZ)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
STARTED=$(date -u +%Y-%m-%dT%H:%M:%SZ)
OUT="$BACKUP_DIR/legal-backup-$STAMP.tar.enc"
mkdir -p "$BACKUP_DIR"

record() { # تسجيل النتيجة في app.backup_runs ليظهر في «سلامة النظام»
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -c "insert into app.backup_runs (started_at, finished_at, ok, kind, size_bytes, sha256, destination, row_counts, error)
    values ('$STARTED', now(), $1, 'backup', ${2:-null}, ${3:-null}, $(printf "'%s'" "${4//\'/}"), ${5:-null}, ${6:-null})" || true
}
fail() { record false "" "" "$BACKUP_DIR" "" "'$(echo "$1" | tr -d "'")'"; echo "backup failed: $1" >&2; exit 1; }

# 1) قاعدة البيانات: مخطط app كاملًا + حسابات الدخول (لاستعادة الحسابات دون إعادة الدعوات)
pg_dump "$DATABASE_URL" --format=custom --schema=app --no-owner --file="$WORK/app.dump" || fail "pg_dump app"
pg_dump "$DATABASE_URL" --format=custom --data-only --table=auth.users --table=auth.identities --file="$WORK/auth.dump" 2>/dev/null \
  || pg_dump "$DATABASE_URL" --format=custom --data-only --table=auth.users --file="$WORK/auth.dump" || fail "pg_dump auth"

# 2) بيان بعدد السجلات لكل جدول، يُطابق عند اختبار الاستعادة
psql "$DATABASE_URL" -At -v ON_ERROR_STOP=1 -c "select json_object_agg(table_name, n) from (
  select c.relname as table_name, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from app.%I', c.relname), false, true, '')))[1]::text::bigint as n
  from pg_class c join pg_namespace s on s.oid = c.relnamespace where s.nspname = 'app' and c.relkind = 'r') t" > "$WORK/manifest.json" || fail "manifest"

# 3) المرفقات (اختياري)
if [ -n "${SUPABASE_URL:-}" ] && [ -n "${SUPABASE_SERVICE_ROLE_KEY:-}" ]; then
  node "$(dirname "$0")/backup-storage.mjs" "$WORK/storage" || fail "storage download"
fi

# 4) ضغط وتشفير (AES-256 مع اشتقاق مفتاح PBKDF2)
tar -C "$WORK" -cf - . | openssl enc -aes-256-cbc -salt -pbkdf2 -iter 600000 -pass "file:$BACKUP_PASSPHRASE_FILE" -out "$OUT" || fail "encrypt"
SIZE=$(wc -c < "$OUT" | tr -d ' ')
SHA=$(sha256sum "$OUT" 2>/dev/null | cut -d' ' -f1 || shasum -a 256 "$OUT" | cut -d' ' -f1)
echo "$SHA  $(basename "$OUT")" > "$OUT.sha256"

record true "$SIZE" "'$SHA'" "$OUT" "'$(cat "$WORK/manifest.json")'::jsonb" "null"
echo "backup ok: $OUT ($SIZE bytes)"

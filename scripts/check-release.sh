#!/usr/bin/env bash
set -euo pipefail

# Keep local Supabase credentials out of Actions logs.
pnpm db:start >/dev/null 2>&1 || { echo "Local Supabase startup failed. Check Docker and migrations." >&2; exit 1; }
pnpm db:migrate
pnpm typecheck
pnpm lint

report_dir=$(mktemp -d)
trap 'rm -f "$report_dir/results.json" && rmdir "$report_dir"' EXIT
pnpm test --reporter=default --reporter=json --outputFile.json="$report_dir/results.json"
node - "$report_dir/results.json" <<'JS'
const report = require(process.argv[2]);
if (report.numPassedTests !== report.numTotalTests || !(report.numPassedTests >= 316)) {
  console.error("Expected at least 316 tests with zero skips. Passed", report.numPassedTests, "of", report.numTotalTests);
  process.exit(1);
}
JS

# A clean runner has no web .env.local. Use only the disposable local API and public key.
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=$(pnpm exec supabase status -o json | node -e '
  const status = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
  if (!status.ANON_KEY || status.API_URL !== process.env.NEXT_PUBLIC_SUPABASE_URL) process.exit(1);
  process.stdout.write(status.ANON_KEY);
')
export NEXT_PUBLIC_SUPABASE_ANON_KEY
pnpm --filter web build

#!/usr/bin/env bash
# Daily health check for the legal RAG project.  Run from anywhere:  bash scripts/daily_check.sh
cd "$(dirname "$0")/.." || exit 1
failed=0

step() { printf '\n=== %s ===\n' "$1"; }

step "1. Loading settings from .env"
if [ ! -f .env ]; then echo "No .env file found. Do the one-time setup first."; exit 1; fi
set -a; source .env; set +a
[ -z "${VIRTUAL_ENV:-}" ] && source .venv/bin/activate
echo "ok ($(python --version 2>&1))"

step "2. Database"
command -v docker >/dev/null 2>&1 && docker compose up -d db >/dev/null 2>&1
up=0
for i in $(seq 1 30); do
  if python -c "import psycopg; psycopg.connect('postgresql://postgres@localhost:5432/postgres', connect_timeout=2).close()" 2>/dev/null; then
    up=1; break
  fi
  sleep 1
done
if [ "$up" -eq 1 ]; then echo "database is up"; else echo "DATABASE NOT REACHABLE: is Docker running?"; exit 1; fi

step "3. Test suite"
if python -m pytest tests -q; then echo "TESTS: PASS"; else echo "TESTS: FAIL"; failed=1; fi

step "4. Evaluation"
if python evaluation/run_eval.py > /tmp/eval_today.txt 2>&1; then
  echo "EVALUATION SECURITY: PASS"
else
  echo "EVALUATION: FAIL (open /tmp/eval_today.txt)"; failed=1
fi
grep -E "^(RESULT|exact|paraphrase|unanswerable)" /tmp/eval_today.txt
if [ -f evaluation/baseline_local_embedder.txt ]; then
  if diff -q evaluation/baseline_local_embedder.txt /tmp/eval_today.txt >/dev/null; then
    echo "quality numbers: identical to the saved baseline"
  else
    echo "quality numbers: DIFFER from the saved baseline. See: diff evaluation/baseline_local_embedder.txt /tmp/eval_today.txt"
  fi
fi

step "Summary"
if [ "$failed" -eq 0 ]; then echo "ALL GREEN"; else echo "SOMETHING FAILED, read the section above"; fi
exit $failed
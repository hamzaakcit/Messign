#!/usr/bin/env bash
# Decides what a CI run has to check, so that Actions minutes are not spent twice (.github/workflows/ci.yml, job "scope").
# Prints client=, server=, sdk= and any= (true/false) for $GITHUB_OUTPUT; the explanation goes to stderr.
#
#   pull_request  only the packages the pull request can affect (HEAD is GitHub's merge commit, HEAD^1 the base)
#   push (main)   nothing, when the merged pull request already passed CI with exactly this content; otherwise everything.
#                 No path filter here: a push cancels the run of the push before it, so its own diff is not the whole story.
#   other         everything
#
# Whenever something cannot be determined, everything runs.
# Env: EVENT_NAME, GITHUB_REPOSITORY, GH_TOKEN.
set -uo pipefail

emit() { # client server sdk any reason
  echo "scope: $5" >&2
  printf 'client=%s\nserver=%s\nsdk=%s\nany=%s\n' "$1" "$2" "$3" "$4"
  exit 0
}
everything() { emit true true true true "everything ($1)"; }

case "${EVENT_NAME:-}" in
  push)
    head=$(git rev-parse -q --verify 'HEAD^2') || everything 'not a merge commit'
    [ "$(git rev-parse 'HEAD^{tree}')" = "$(git rev-parse "$head^{tree}")" ] || everything 'main moved on after the pull request was tested'
    passed=$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/ci.yml/runs?event=pull_request&status=success&head_sha=$head" --jq .total_count) \
      || everything 'could not look up the pull request run'
    [ "${passed:-0}" -gt 0 ] 2>/dev/null || everything "no successful pull request run for $head"
    emit false false false false "nothing: the same content passed CI in the pull request ($head)"
    ;;
  pull_request)
    files=$(git diff --name-only --no-renames 'HEAD^1' HEAD) || everything 'no diff available'
    [ -n "$files" ] || everything 'empty diff'
    # Documentation that comes along with a change needs no check of its own, except the files tests read (same list as in ci.yml).
    read_by_tests='^docs/(onboarding/|engagement-platform/SDK\.md$|quality/(audit-accepted\.json|kill-switch-drill-wp33\.md)$|runbooks/pilot-runbook\.md$)'
    files=$(grep -vE '^docs/|\.md$' <<<"$files"; grep -E "$read_by_tests" <<<"$files")
    [ -n "$files" ] || everything 'only documentation'
    # The packages import each other's sources: client -> sdk and server/src/engage, sdk -> server/src/engage,
    # server -> sdk and client/scripts. A file outside the listed folders (lockfile, workflows, docs a test reads) runs everything.
    has() { if [ -n "$1" ]; then echo true; else echo false; fi; }
    outside_server=$(grep -vE '^server/' <<<"$files"; grep -E '^server/src/engage/' <<<"$files")
    outside_client=$(grep -vE '^client/(src|public)/' <<<"$files")
    client=$(has "$outside_server")
    server=$(has "$outside_client")
    sdk=$(has "$(grep -vE '^client/(src|public)/' <<<"$outside_server")")
    emit "$client" "$server" "$sdk" true "client=$client server=$server sdk=$sdk"
    ;;
  *) everything "event ${EVENT_NAME:-unknown}" ;;
esac

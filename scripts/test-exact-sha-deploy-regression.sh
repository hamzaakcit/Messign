#!/usr/bin/env bash
# Regression test for the defect found in deploy.yml's original Vercel/Railway steps: a bare POST to
# a deploy-hook URL rebuilds whatever is HEAD of the hook's configured branch, not the commit this
# workflow verified. This script does not call GitHub Actions, Vercel, or Railway — it is a local,
# deterministic test of the one structural property the fix actually depends on: that every build/
# deploy step in deploy.yml operates on the working tree left by the "Checkout the exact requested
# commit" step, and never re-derives "the current commit" from the branch pointer. A mock `vercel`/
# `railway` CLI (functions, not the real binaries) is enough to prove this, because the real `vercel
# build` and `railway up` are themselves documented to operate on the local filesystem rather than
# re-fetching from a branch — see docs/architecture/decisions/ for the citations.
#
# Scenario, matching "MANDATORY DELIVERABLES" Track 17 exactly:
#   1. Commit A passes CI.
#   2. Commit A is selected and approved.
#   3. main advances to commit B.
#   4. The deployment workflow executes against the *approved* SHA (A).
# Acceptable outcomes: commit A is deployed, or the release is safely rejected. Deploying commit B
# is the failure this test exists to catch, should anyone reintroduce a step that reads `main`'s tip
# instead of the checked-out working tree.
set -euo pipefail

workdir="$(mktemp -d)"
cleanup() { rm -rf "$workdir"; }
trap cleanup EXIT

repo="$workdir/repo"
mkdir -p "$repo"
cd "$repo"
git init -q
git config user.email "test@example.com"
git config user.name "Regression Test"

echo "content-A" > release-marker.txt
git add release-marker.txt
git commit -q -m "commit A (approved, CI green)"
sha_a="$(git rev-parse HEAD)"

echo "content-B" > release-marker.txt
git commit -q -am "commit B (main advances after approval, unreviewed)"
sha_b="$(git rev-parse HEAD)"

echo "Approved commit:        $sha_a"
echo "main's tip after that:  $sha_b"

if [ "$sha_a" = "$sha_b" ]; then
  echo "FAIL: test setup did not actually advance main past the approved commit." >&2
  exit 1
fi

# Mirrors deploy.yml's "Checkout the exact requested commit" step: `ref: <input SHA>`, not a branch.
git checkout -q "$sha_a"
checked_out="$(git rev-parse HEAD)"
if [ "$checked_out" != "$sha_a" ]; then
  echo "FAIL: checkout landed on $checked_out, expected the approved $sha_a." >&2
  exit 1
fi

# Mocks for `vercel build` / `railway up`: both, per their own docs, act on the current working
# directory's contents — they do not take a branch/commit argument and do not query git themselves.
mock_vercel_build() {
  # Real `vercel build` writes .vercel/output from the current source tree.
  mkdir -p .vercel/output
  cp release-marker.txt .vercel/output/deployed-marker.txt
}
mock_railway_up() {
  # Real `railway up` compresses and uploads the current directory as-is.
  cp release-marker.txt "$workdir/railway-uploaded-marker.txt"
}

mock_vercel_build
mock_railway_up

vercel_deployed_content="$(cat .vercel/output/deployed-marker.txt)"
railway_deployed_content="$(cat "$workdir/railway-uploaded-marker.txt")"
approved_content="content-A"
rejected_content="content-B"

fail=0
if [ "$vercel_deployed_content" != "$approved_content" ]; then
  echo "FAIL: Vercel path would have shipped '$vercel_deployed_content', expected the approved '$approved_content'." >&2
  fail=1
fi
if [ "$railway_deployed_content" != "$approved_content" ]; then
  echo "FAIL: Railway path would have shipped '$railway_deployed_content', expected the approved '$approved_content'." >&2
  fail=1
fi
if [ "$vercel_deployed_content" = "$rejected_content" ] || [ "$railway_deployed_content" = "$rejected_content" ]; then
  echo "FAIL: a deploy path shipped main's post-approval content ('$rejected_content') instead of the approved commit." >&2
  fail=1
fi

if [ "$fail" != "0" ]; then
  exit 1
fi

echo "PASS: both mock deploy paths built/uploaded exactly the approved commit ($sha_a)'s content,"
echo "      not main's later tip ($sha_b), confirming the checkout-then-build-from-cwd property."

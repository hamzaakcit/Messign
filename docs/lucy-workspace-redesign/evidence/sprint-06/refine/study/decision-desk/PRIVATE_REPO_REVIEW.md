# Private repository review workflow

**Status checked 2026-12-24:** `hamzaakcit/Messign` is private. The connected GitHub access can read PR #162, PR #163, the Sprint 06 source and the existing Actions capture run. Keep the repository private. This is an access/workflow note, not a change to the visual baseline or the Sprint 00–14 roadmap.

## Review the isolated prototype

Use an authenticated checkout on your own computer. From the existing Messign checkout, create a separate, detached worktree so an in-progress branch is untouched:

```bash
git fetch origin review/lucy-sprint06-continuity-20261220
git worktree add --detach ../messign-lucy-review FETCH_HEAD
python3 -m http.server 4179 --bind 127.0.0.1 --directory ../messign-lucy-review/docs/lucy-workspace-redesign/evidence/sprint-06/refine/study/decision-desk
```

Open `http://127.0.0.1:4179/index.html?mode=dossier&lang=en&state=home`. Change `lang=tr`, `state=edit` or `state=review` for the other prototype states; `plain=1` hides the wordmark and campaign art. The interactive transition from edit to review simulates local save. The direct `state=review` URL is only a visual fixture and does not prove persistence. Stop the local server with Ctrl-C. The review worktree can later be removed with `git worktree remove ../messign-lucy-review` if it contains no work to keep.

Do not use `htmlpreview.github.io`, a public raw-file URL, an anonymous static host, or a public paste service for private source or captures. Review original PNGs in the authenticated PR's [capture directory](./captures/) or locally in the worktree. GitHub file links now require repository access and are not anonymous share links.

## CI and integrations

GitHub Actions and existing artifacts are accessible with the connected repository permission in this session. The complete capture artifact from run 50871096280 has finite retention; representative original PNGs are committed. Future captures can use a local browser or a short-lived workflow on the same private branch, with no public upload.

On the **next** PR push, inspect the actual checks and deployment previews. GitHub's private-repository Code Scanning availability depends on the account's eligible security features; a historical CodeQL success before the visibility change does not establish continued availability. If CodeQL becomes unavailable, keep the dependency audit and other security checks; decide the appropriate private-repo scanning gate separately rather than silently waiving it. The existing red Security check on PR #162 is the inherited expired `xlsx` accepted-risk review, addressed in separate draft PR #163; the visibility change did not resolve it.

The Vercel and Railway GitHub installations were not inspected from this session. Do not infer that future preview or deployment permissions remain intact merely because old runs are visible. Verify them when the next preview is requested. No production release is authorized by this note.

GitHub's visibility change does not retroactively make detached public forks private. Check any pre-existing forks separately if repository history was previously public. No fork inventory or cache removal is claimed here.

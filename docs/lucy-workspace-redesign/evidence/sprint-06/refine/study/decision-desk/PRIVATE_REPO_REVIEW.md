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

On commit `ba08fe94` after the private switch, CodeQL analysis ran but its upload/status step failed with `Resource not accessible by integration` and the job concluded **configuration error**. A successful analysis before the visibility switch does not establish private-repository code-scanning availability. Confirm the account's private Code Security eligibility and the workflow token permissions before deciding how to restore a meaningful scanning gate. Do not silence the check or describe the failed upload as a clean CodeQL result.

The same commit's dependency audit reported **three unaccepted high advisories**: `domutils` GHSA-42h4-gpjh-8xhf and GHSA-67qx-9g9r-35qr, and `mammoth` GHSA-fp33-4hh4-xjj5. It also reported the two expired `xlsx` accepted-risk reviews, GHSA-4r6h-8v6p-xvw6 and GHSA-5pgg-2g8v-p4x9. This is a separate remediation track. Draft PR #163 addresses xlsx only and remains unmerged. The new advisories were observed after the privacy change but are not attributed to it.

The Vercel and Railway GitHub installations were not inspected from this session. Do not infer that future preview or deployment permissions remain intact merely because old runs are visible. Verify them when the next preview is requested. No production release is authorized by this note.

GitHub's visibility change does not retroactively make detached public forks private. Check any pre-existing forks separately if repository history was previously public. No fork inventory or cache removal is claimed here.

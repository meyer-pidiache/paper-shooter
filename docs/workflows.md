# Automation workflows

All automation lives in `.github/workflows`. Branch protection for `main` requires the check
contexts `check`, `container (app)`, `container (static)`, `container (development)` and
`SonarCloud analysis`. Renaming or removing one of those jobs also requires updating the repository
ruleset; the workflow files alone do not change protection.

| Workflow             | File           | Triggers                                 | Required check                                |
| -------------------- | -------------- | ---------------------------------------- | --------------------------------------------- |
| CI                   | `ci.yml`       | Push to `main`; PRs targeting `main`     | `check`; the three `container (...)` contexts |
| SonarCloud           | `sonar.yml`    | Push to `main`; PRs targeting `main`     | `SonarCloud analysis`                         |
| Publish GitHub Pages | `pages.yml`    | Successful CI on `main`; manual dispatch | None (deployment)                             |
| Security Scan        | `security.yml` | Manual dispatch only                     | None                                          |

## CI

The `check` job verifies architecture boundaries, the advisory structure report, types, lint,
formatting, coverage, production builds and Chromium gameplay smoke tests. It uploads `coverage/`,
`test-results/` and `reports/` as the `quality-reports` artifact for 7 days. The `containers` job
validates both Compose files and builds the `app`, `static` and `development` targets.

CI has read-only repository permissions. Concurrency cancels a superseded pull-request run for the
same ref. Each non-PR run gets its own group, so a newer `main` push cannot cancel a still-pending
run for an earlier merged commit. The job names and matrix labels are branch-protection contexts and
must stay stable.

## SonarCloud

The SonarCloud job regenerates LCOV before scanning and waits for the quality gate. It is separate
from CI because it needs `SONAR_TOKEN` and reports the gate as its own required check. Pull requests
from forks skip the secret-bearing analysis; same-repository pull requests require the repository
secret. The workflow cancels superseded runs for the same ref and has read-only repository
permissions.

## Publish GitHub Pages

The Pages workflow is a reusable workflow invoked from CI only after the `check` and all
`container (...)` jobs succeed on a push to `main`; it is also manually available through
`workflow_dispatch`. This avoids checking out pull-request code in a privileged `workflow_run`
workflow. The build checks out the caller's exact commit, builds only the Vite client with the Pages
base path, uploads `dist/` as the Pages artifact and deploys through the
`github-pages` environment. Build and deploy have separate least-privilege permissions, and the
`github-pages` concurrency group serialises deployments without cancelling an in-progress publish.
A failed or cancelled CI run does not trigger a publish. See
[deployment](deployment.md#github-pages) for repository setup.

## Security Scan

The security workflow is manual and supports a diff scan with an explicit base and a full-codebase
scan from the default branch. It runs with read-only repository permissions; the optional SARIF job
is the only job that receives `security-events: write`. Diff scans skip cleanly when nothing changed,
and the full scan runs without a diff base. See [security scanning](security-scanning.md) for inputs,
configuration, thresholds, failure states and artifacts.

## Workflow conventions

- Use least-privilege `permissions`, usually `contents: read` at workflow level.
- Pin third-party actions to a full commit SHA with a version comment.
- Keep secrets out of pull-request workflows from forks.
- Use focused job names and keep required check contexts stable.
- Add concurrency where a superseded run cannot produce a useful result.
- Give long-running jobs an explicit `timeout-minutes`; GitHub caps a job at 6 hours.
- Upload diagnostic artifacts with a short retention period.

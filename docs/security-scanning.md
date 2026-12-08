# Security scanning

The Security workflow runs only on manual dispatch and offers two scopes. A **diff** scan compares
an explicit base ref with `HEAD`; a **full** scan reviews the whole codebase without a diff base.
Strix sends its LLM requests to a deployed OpenAI-compatible OmniRoute endpoint through the
repository variables and secrets below. The workflow installs a pinned Strix release and verifies
its SHA-256 before running it. Moving to a new release means updating `STRIX_VERSION` and
`STRIX_SHA256` together.

Configure these under **Settings → Secrets and variables → Actions**:

| Name                 | Kind     | Required | Purpose                                                                                     |
| -------------------- | -------- | -------- | ------------------------------------------------------------------------------------------- |
| `OMNIROUTE_BASE_URL` | Variable | Yes      | HTTPS OpenAI-compatible base, normally ending in `/v1`, e.g. `https://router.example/v1`    |
| `OMNIROUTE_API_KEY`  | Secret   | Yes      | OmniRoute API key, sent only as a bearer token                                              |
| `STRIX_FAIL_ON`      | Variable | No       | Minimum severity that fails the check; one of `critical`, `high`, `medium`, `low` or `info` |
| `STRIX_MAX_BUDGET`   | Variable | No       | Estimated LLM spend threshold in USD per scan (default `10`). Actual charges can exceed it. |
| `STRIX_SARIF_UPLOAD` | Variable | No       | Set to `true` to upload SARIF findings to Code Scanning                                     |

## Scan scopes

Start the workflow from **Actions → Security Scan → Run workflow**:

- **diff** (default) requires `base`, for example `origin/main` or a commit SHA. The workflow compares
  the base with the checked-out `HEAD` after fetching full history, then runs Strix with
  `--scope-mode diff --diff-base <base>`. If the comparison has no analyzable changes (no added,
  copied, modified, renamed or type-changed files), it logs a notice, writes a step summary and
  skips the scan. Use a full scan to review the whole codebase instead.
- **full** reviews the whole default branch (normally `main`). Select `main` in the **Use workflow
  from** dropdown; the workflow fails with an explicit error if the full scan is started from another
  ref. It runs Strix with `--scope-mode full` and never passes `--diff-base`.

`workflow_dispatch` is registered from the default branch, so the workflow file must be present there
before GitHub can start a run. A new manual run cancels a previous security scan for the same ref to
avoid paying twice for the same work.

Free OmniRoute models retry heavily, so scans are slow: expect roughly ten minutes for a small diff
scan and much longer for a full scan. The job runs up to 6 hours (GitHub's maximum). Pre-scan setup
is capped at 10 minutes and the scan at 335, leaving at least 15 minutes for the report upload before
the job limit. A scan that hits its step limit has not completed; treat it as an incomplete run, not
a clean result.

## Configuration checks

Before scanning, the workflow checks `OMNIROUTE_BASE_URL` and `OMNIROUTE_API_KEY`, validates
`STRIX_FAIL_ON` and `STRIX_MAX_BUDGET`, and calls `GET <base>/models` with the API key. It fails with
an explicit error if the configuration is missing, the URL is not HTTPS, the key is rejected or the
endpoint cannot be reached.

## Results and failure states

Strix runs headless with `--fail-on "$STRIX_FAIL_ON"` (default `high`) and
`--max-budget "$STRIX_MAX_BUDGET"` (default `10` USD). Findings below the threshold are still written
to every report artifact; they do not fail the workflow by themselves. A finding with an
unrecognized severity always counts toward the threshold, so the gate never passes on a value Strix
cannot rank.

The workflow separates the possible outcomes:

| Outcome                                         | Step result | Job result | Meaning                                                                 |
| ----------------------------------------------- | ----------- | ---------- | ----------------------------------------------------------------------- |
| No finding at or above `STRIX_FAIL_ON`          | Exit `0`    | Pass       | The run completed and did not meet the threshold.                       |
| Finding at or above `STRIX_FAIL_ON`             | Exit `2`    | Fail       | Review the finding; lower-severity findings remain in the report.       |
| Setup, scanner, provider or configuration error | Exit `1`    | Fail       | Not a finding-threshold result; inspect the step summary and logs.      |
| Run status other than `completed`               | —           | Fail       | Incomplete run, including a budget stop. Treat it as a scanner failure. |

A passing check does not guarantee full coverage of the diff or establish the amount billed by the
provider. The reported cost depends on pricing and usage data, and requests already in flight can
exceed the configured threshold. A budget stop is reported as an incomplete run rather than a pass,
so a truncated scan cannot look clean.

When generated, the `strix_runs/` report is retained as the `strix-report` artifact for 14 days.
Only the separate Code Scanning upload job, enabled with `STRIX_SARIF_UPLOAD=true`, receives
`security-events: write`.

The workflow locates `*.sarif` and `*.sarif.json` files below `strix_runs/`. Upload runs only when
that report is present and `STRIX_SARIF_UPLOAD=true`; the workflow summary explains disabled uploads
and missing SARIF reports. An empty or unreadable report artifact is therefore not silently treated
as a successful Code Scanning upload.

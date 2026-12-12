# Contributing

Please read the [Code of Conduct](CODE_OF_CONDUCT.md) before contributing.

## Setup

Use Node 22.23.1 (`.nvmrc`), pnpm 12.18.0 (`packageManager`) and Git. Docker Compose is optional.
Python and copied library distributions are no longer required.

```bash
git clone https://github.com/meyer-pidiache/paper-shooter.git
cd paper-shooter
corepack enable
pnpm install --frozen-lockfile
git config core.hooksPath .githooks
git config pull.rebase true
pnpm check
pnpm dev
```

Open `http://127.0.0.1:5173`. See [development](docs/development.md) for commands, browser setup,
container development and dependency/license updates. Read [architecture](docs/architecture.md)
before moving responsibilities across modules and record technical changes in an ADR.
Follow the [engineering standard](docs/engineering-standard.md) for module/function size,
complexity, ownership and narrow contracts. Run `pnpm review:structure` when changing boundaries;
its reports are advisory and still require architectural review and justified exceptions.

Never commit `.env`, provider API tokens, signing secrets or permanent TURN credentials. Only public
frontend configuration receives the `VITE_` prefix. The optional server reads private values at
runtime. [Networking](docs/networking.md) explains signaling, direct connections and relay adapters.

## Issues

Use a short title that describes the problem or outcome, such as “Public lobbies disappear after
refresh.” The bug and feature forms add `bug` or `enhancement`. Use a blank issue for other work and
apply a relevant label such as `documentation`.

During triage, use `priority: high` for a regression or major blocker in a core flow and
`priority: low` for minor fixes or polish. Issues without a priority label have normal priority.
Use `status: in progress` while work is active and `status: blocked` when a dependency or decision
prevents progress. Apply at most one priority and one status label. Use the issue's open or closed
state and the linked PR to track closure and review.

### Take or hand off an issue

1. Check the assignees, recent comments, and linked PRs before starting. If someone is already
   working on the issue, coordinate with them before duplicating work.
2. If you can assign issues, assign yourself. Otherwise, comment so the maintainer and other
   contributors can see that you are taking it. For example: “I'd like to take this issue. I'll
   reproduce it and post an update here before opening a PR.” Link your PR when it is open.
3. If you need to step away, comment with what is done, what remains, and any branch or PR that
   may help. Unassign yourself if you can, or ask a maintainer to clear the assignment. If someone
   is taking over, agree on the handoff in the issue.

An assignee or claim comment tells people **who** is working on the issue; a status label tells
people **what state** the issue is in. Neither replaces the other.

## Trunk and rebase workflow

`main` is the deployable trunk. Use short-lived branches and focused Conventional Commits. Large
migrations can use an explicitly agreed integration branch with independently reviewable commits;
this architectural refactor uses that exception at the maintainer's request.

Use the same type prefixes as [commit subjects](#commits-and-hooks). Use
`<type>/<issue-number>` for one issue and join multiple issue numbers with hyphens. Use a short
slug when there is no issue. Examples include `fix/36`, `feat/21-33-39`, and `docs/update-controls`.

```bash
git switch main
git pull --ff-only origin main
git switch -c fix/36
```

### Resolve pull request conflicts

When GitHub reports that a pull request targeting `main` has conflicts, rebase the working branch
onto the latest `origin/main` and resolve the conflicts during that rebase. Do not merge `main` into
the working branch: the merge commit breaks the linear-history policy and hides the conflict from
review.

```bash
git fetch origin
git switch fix/36
git rebase origin/main
```

Edit each conflicted file, remove every conflict marker, stage the resolution with
`git add <file>` and continue with `git rebase --continue`. Repeat until the rebase completes. To
discard the attempt and return the branch to its state before the rebase, run `git rebase --abort`.
Do not commit or push a rebase that still contains conflict markers or a partially resolved file.

After the rebase completes, rerun the required checks before updating the pull request:

```bash
pnpm check
pnpm format:check
```

If a published feature branch was rebased, update it with `git push --force-with-lease`. Never
force-push `main`. Open a pull request against `main` and use GitHub's **Rebase and merge** to keep
history linear. Preserve original authorship when porting upstream work; do not push to upstream.

Give the PR a short title that describes the outcome and use the relevant issue labels, such as
`bug`, `enhancement`, or `documentation`, to classify the change. In the PR description, list
issues under **Related issues**. Give each issue its own line and use
`Closes #123` for work the merge completes or `Related to #123` for context or partial work.

## Commits and hooks

Use `feat`, `fix`, `docs`, `chore`, `ci`, `refactor`, `style`, `test`, `build`, `perf` or `revert`, with
an optional scope and an imperative summary. Explain non-obvious decisions in the commit body.

```text
refactor(maps): extract the shared construction kit
fix(net): reject forged host-control messages
test(player): preserve the recorded movement trace
```

The enabled hooks check staged whitespace and Conventional Commit subjects. The pre-commit hook
runs the unit suite only (`tests/unit/`, including nested domain directories) and blocks the commit
when a unit test fails; integration and browser tests do not run at commit time. The pre-push hook
runs the full `pnpm check` pipeline: import boundaries, types, lint, unit/integration tests and both
builds. Both hooks enable the CPU-aware Vitest worker policy described in
[development](docs/development.md#vitest-workers); set `VITEST_MAX_WORKERS` to override it. CI still
runs type, import-boundary, lint, formatting, unit/integration, build, Chromium and container checks.
The SonarCloud workflow generates LCOV before scanning. Same-repository PRs require the configured
`SONAR_TOKEN` repository secret. External fork PRs skip that secret-bearing analysis.

See [automation workflows](docs/workflows.md) for triggers, permissions and required checks, and
[security scanning](docs/security-scanning.md) for the manual Strix diff/full scans and their
failure states.

Protect `main` with pull requests, linear history and required checks. Repository protection rules
are GitHub settings; committing workflow files alone does not enable them. Do not bypass a failed
quality gate as part of routine merging. Explain an exception against a concrete reviewed change.

## Review expectations

[CODEOWNERS](.github/CODEOWNERS) covers the whole repository. GitHub requests a review from the
maintainer on eligible pull requests targeting `main`. For a draft pull request, GitHub waits
until it is marked ready for review. Requiring code-owner approval before merging is a separate
branch ruleset setting; the file itself does not make approval mandatory.

Preserve existing game behavior unless the change explicitly documents a feature or bug fix.
Keep gameplay balance and map redesign separate from structural refactors. Existing map fixtures
record geometry/colliders/spawns for both maps and both modes. Movement snapshots record behavior;
review the cause before changing an expected result. Never update fixtures just to hide a regression.

Use meaningful assertions and test failures, expiry, authority and cleanup as well as happy paths.
Coverage includes all product files. Read [quality](docs/quality.md) for coverage scope and the manual
browser/network checks that remain necessary. Include screenshots/recordings for visual work and
update controls, environment/deployment docs and ADRs when their contracts change.

## License and attribution

Review [NOTICE.md](NOTICE.md) and [LICENSE.md](LICENSE.md). The fork's PolyForm Noncommercial terms
cover original contributions in this fork and do not grant rights to inherited upstream material
or third-party dependencies. Preserve upstream authorship and dependency notices.

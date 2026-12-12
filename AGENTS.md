# Guidance for AI coding agents

This file is the shared entry point for AI coding agents working on Paper Shooter. Read it before
changing code, then follow the linked sources of truth.

## Where to look

- [Contributing](CONTRIBUTING.md): setup, issue handling, branches, commits, hooks and review.
- [Documentation index](docs/README.md): the complete map of engineering documentation.
- [Development](docs/development.md): commands, Vitest workers, containers and dependency updates.
- [Architecture](docs/architecture.md) and [ADRs](docs/adr/README.md): module ownership, boundaries
  and accepted decisions. Record structural or technical changes in a new ADR.
- [Engineering standard](docs/engineering-standard.md): module/function size, complexity, coupling
  and narrow contracts.
- [Testing and quality](docs/quality.md): coverage policy, behavior baselines and manual checks.
- [Automation workflows](docs/workflows.md) and [security scanning](docs/security-scanning.md):
  CI, required checks and the manual Strix scans.
- [Networking](docs/networking.md): signaling, ICE, relays and the optional credential service.
- [Deployment](docs/deployment.md): static hosting, VPS, Compose and Vercel.

## Project philosophy

Paper Shooter is a minimalist, accessible browser shooter for players with modest hardware and
unreliable or limited connections. Favor responsive gameplay, readable UI, low resource use and
graceful network fallbacks. Prefer simple solutions that fit the scope; do not add a dependency,
abstraction or feature the request does not need.

## Trust model and deployment goals

The game trusts players and has no dedicated anti-cheat engine. Keep it straightforward to deploy a
fork or play with friends in private lobbies. Do not weaken application security: validate network
input, bound and rate-limit inbound messages, protect credentials and never commit secrets. Public
frontend configuration uses the `VITE_` prefix; private values are read by the optional server at
runtime.

## How to work

1. Check issue assignees, comments and linked PRs before starting. Follow the claim/handoff process
   in [Contributing](CONTRIBUTING.md#take-or-hand-off-an-issue).
2. Use short-lived branches and Conventional Commits. Rebase onto `origin/main`; do not merge `main`
   into a feature branch.
3. Follow established architecture, module boundaries and patterns instead of inventing a parallel
   structure. Move responsibilities only with an ADR and an architecture review.
4. Value code quality and UI design. Preserve existing behavior unless the change explicitly
   documents a feature or bug fix, and never update fixtures or snapshots to hide a regression.
5. Verify with the project's documented checks: `pnpm check` before pushing and
   `pnpm format:check`. Report checks that could not run; do not describe compilation as behavior
   testing.
6. Use meaningful assertions and cover failure, expiry, authority and cleanup as well as happy
   paths. Place tests in the matching domain directory under `tests/`.
7. Keep secrets out of the repository and out of logs. Do not push, deploy, merge or change
   repository settings unless explicitly authorized.

The canonical development commands are in [development](docs/development.md#commands).

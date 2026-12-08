# Engineering documentation

- [Architecture](architecture.md): responsibilities, dependencies and extension points.
- [Development](development.md): reproducible setup, checks and container development.
- [Automation workflows](workflows.md): CI, SonarCloud, Pages and security scan triggers, permissions and required checks.
- [Security scanning](security-scanning.md): manual Strix diff/full scans, thresholds and failure states.
- [Networking](networking.md): signaling, ICE, providers and the optional credential service.
- [Deployment](deployment.md): static hosting, VPS, Compose and Vercel.
- [Testing and quality](quality.md): coverage scope, security review and verification results.
- [Engineering standard](engineering-standard.md): size, complexity, coupling and review policy.
- [Refactor review](reviews/2026-11-14-refactor.md): original findings, implementation evidence and historical inventory.
- [Construction checkpoint](reviews/2026-11-15-construction-checkpoint.md): current scope, retained size/complexity debt and deferred independent review.
- [Refactor work record](refactor.md): sequence and behavioral baseline.
- [Architecture decision records](adr/README.md): evaluated alternatives and tradeoffs.

Documentation describes supported behavior. Proposed changes belong in a new ADR before replacing
an accepted decision. Never put credentials or private deployment addresses in documentation.

# Deployment

Host the frontend and API together or on separate services. The API is optional for solo and
STUN-only multiplayer. Signaling, STUN and TURN can be hosted independently from the site.
Cloudflare Tunnel is optional ingress; Cloudflare TURN is a separate optional credential provider.

| Option                    | Artifact                                     | Runtime                                                   | Credential API             |
| ------------------------- | -------------------------------------------- | --------------------------------------------------------- | -------------------------- |
| Any static HTTPS host/CDN | `dist/`                                      | Static host only                                          | External endpoint, or none |
| GitHub Pages              | `dist/`                                      | GitHub Actions and Pages                                  | External endpoint, or none |
| Vercel frontend and API   | `dist/` and `api/*.ts` functions             | CDN and serverless Node functions                         | Same origin                |
| Vercel API only           | `api/*.ts` functions; placeholder `dist/`    | Serverless Node functions                                 | Separate from frontend     |
| VPS without containers    | `dist/`, optionally `dist-server/server.mjs` | Existing web server, optionally Node                      | Same origin or separate    |
| VPS Compose               | Docker `app` target                          | One nonroot Node container serving files and optional API | Same origin                |
| Static container          | Docker `static` target                       | Nonroot nginx, no Node                                    | External endpoint, or none |

## Static hosting

```bash
pnpm install --frozen-lockfile
pnpm build:client
```

Publish `dist/`, never the source repository or `.env`. Serve HTTPS for browser WebRTC/pointer
features. Solo and STUN-only multiplayer need no project function. Replace `ice-servers.json` with
your STUN configuration or set public build variables. For a separately hosted credential API,
configure `VITE_TURN_CREDENTIALS_URL=https://your-api.example/api/turn-credentials` and allow your
frontend origin on that API. Do not put a provider token in a build variable.

Hash-named assets can use immutable long caching. HTML and ICE configuration should revalidate;
credentials must never be cached by a CDN. `vite preview` is a local preview tool, not a production
server. An existing nginx/Caddy/static hosting service can serve this artifact with no new container.

## GitHub Pages

1. Fork this repository or copy it into a repository with GitHub Pages available. In **Settings →
   Pages → Build and deployment**, choose **GitHub Actions** as the source.
2. In **Actions**, enable workflows if GitHub prompts you to. The checked-in workflow publishes
   automatically after the `check` and all `container (...)` jobs pass for a push to `main`. It can also
   be redeployed manually with
   **Publish GitHub Pages → Run workflow**.
3. Open the Pages URL shown by the deployment job. The README button opens the upstream workflow;
   on a fork, open the workflow under that fork's **Actions** tab.

Use the checked-in `pages.yml`, not GitHub's example for uploading the entire repository. Paper
Shooter needs a Vite build; this workflow uploads only `dist/` and publishes the exact `main`
revision that passed the required CI jobs, or the selected revision for a manual dispatch.

The workflow reads the site's base path from Pages and passes it to Vite, so a project site such as
`https://owner.github.io/renamed-repo/` loads its bundles and `ice-servers.json` under
`/renamed-repo/`. A user site or custom domain at the root uses `/`. Configure a custom domain in
**Settings → Pages** before publishing to it.

Pages serves the static frontend and its STUN configuration. Multiplayer uses PeerServer Cloud for
signaling by default, and player traffic follows the WebRTC routes available on their networks.
The workflow derives the lobby namespace from the owner and repository name. Set
`VITE_LOBBY_NAMESPACE` as an Actions repository variable if you want to share lobbies deliberately
or keep the same namespace after renaming the repository.

For networks that need a relay, point Pages at an external HTTPS credential endpoint, such as
[a Vercel API project](#connect-pages-to-the-api). No API URL or provider credentials are needed
for the default STUN-only deployment.

See [custom Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

## Existing VPS / Compose workflow

```bash
cp .env.example .env
# Edit public configuration and, optionally, select/configure a TURN provider.
docker compose up --build -d --remove-orphans
```

The default site stays at `127.0.0.1:8901` (`PAPERSHOOT_PORT` overrides it). Point the existing HTTPS
ingress/tunnel at that loopback listener. The service serves frontend and API in one container;
the previous `turn-api` container is replaced, which is why upgrading uses `--remove-orphans`.
There are no persistent game databases or volumes. Private secrets are runtime environment values,
not build arguments. The origin must remain private when trusting a forwarded client IP header.

Compose uses `/api/ice-servers` and `/api/turn-credentials` by default. With `TURN_PROVIDER=none`,
credential requests return 503 and play uses available direct/STUN routes. An explicitly empty
`VITE_TURN_CREDENTIALS_URL` disables credential requests. Changing private/provider/STUN environment
values requires container recreation; changing browser `VITE_*` variables requires rebuilding.

Preserve the existing private `.env` values when upgrading. Lobby discovery is scoped to the
browser hostname by default. Set a public `VITE_LOBBY_NAMESPACE` before building if you want
several URLs to share the same lobbies. A change to the namespace takes effect after rebuilding
and reloading clients. See [networking](networking.md) for discovery and signaling boundaries.

The multi-stage build pins base image digests, installs the locked dependencies once, compiles the
frontend/server and copies only runtime artifacts. The `app` target runs as `node`, drops
capabilities, uses a read-only filesystem and has a health check. It contains no application
`node_modules`, build toolchain, repository metadata or provider `.env` file. The Node base still
includes its own package-manager tools. Debian slim retains glibc compatibility for Node. See
[ADR 0004](adr/0004-deployment.md) for the alternatives.

## Static container

```bash
docker build --target static -t papershooter-static .
docker run --rm --read-only --cap-drop=ALL --security-opt=no-new-privileges:true \
  --tmpfs /tmp -p 127.0.0.1:8901:8080 papershooter-static
```

This target uses the portable static ICE configuration and does not proxy to an API. Use an external
HTTPS credentials URL at build time if needed. It is smaller than the Node variant but cannot keep
a TURN signing secret by itself. The Alpine image is a static nginx runtime; the Node build/API
runtime uses Debian slim. Compare real image sizes on your target architecture instead of assuming
that one base distribution improves gameplay performance.

## Vercel

Use the matching [Vercel button in the README](../README.md#deploy) to clone this repository and
create a new project. Sign in, authorize Git access, and keep the prefilled environment variables.
Both profiles enable Corepack; only the API-only button also sets `PAPER_SHOOTER_VERCEL_API_ONLY=1`.
Neither profile requires a local build or TURN secrets. See
[Vercel's deploy button guide](https://vercel.com/docs/deploy-button).

### Manual Vercel setup

1. In Vercel, choose **Add New → Project** and import your existing Paper Shooter repository. If
   the repository is not listed, configure the Vercel GitHub App, choose **Only select
   repositories**, and grant it access to this repository.
2. Use the repository root and the **Vite** framework preset. Select a supported Node version
   at least as new as 22.23.1. Add `ENABLE_EXPERIMENTAL_COREPACK=1` in **Environment Variables**
   so Corepack uses the pinned pnpm version (12.18.0). Keep the install, build, and output
   settings from `vercel.json` rather than adding dashboard overrides.
3. Set the environment for the profile below before deploying.

### Vercel frontend and API

Follow the [manual setup](#manual-vercel-setup) and leave `PAPER_SHOOTER_VERCEL_API_ONLY` unset.
Vercel runs `corepack pnpm build:client` and serves `dist/` alongside the `/api` functions. Open
the production HTTPS site to play; the bundled STUN configuration works without TURN secrets.

For optional same-origin TURN, configure your provider and its private
[runtime variables](networking.md#private-runtime-configuration). Set the public build variable
`VITE_TURN_CREDENTIALS_URL=/api/turn-credentials` and redeploy. The function issues temporary
credentials; keep provider secrets out of `VITE_*` variables.

Each hostname gets its own lobby namespace by default. Use a stable production URL for invites.
To share lobbies between the custom domain and the Vercel URL, set the same unique public
`VITE_LOBBY_NAMESPACE` for their production build and redeploy. Leave previews in their own
namespace by scoping the override to Production.

### Vercel API only

Follow the [manual setup](#manual-vercel-setup) and set `PAPER_SHOOTER_VERCEL_API_ONLY=1` for each
Vercel environment that should serve only the API. On a clean Git deployment, the build copies a
small API-only placeholder page into `dist/` instead of building the client. Vercel requires a
nonempty output directory, and the placeholder keeps the site root from serving the game. Use a clean
checkout for this profile, without leftover frontend files in `dist/`.

`vercel.json` defines an ignored-build step for this profile. It compares the full Git change set
from `VERCEL_GIT_PREVIOUS_SHA` to `VERCEL_GIT_COMMIT_SHA`. Frontend-only or documentation-only
changes skip the build, while changes to `api/`, `server/`, `src/shared/`, `deploy/api-only/`,
`vercel.json`, Node/pnpm configuration, or dependency manifests and lockfiles build normally.
If the deployed revision or Git history cannot be identified, the build is not skipped. This rule
applies only with `PAPER_SHOOTER_VERCEL_API_ONLY=1`; frontend and API deployments continue to build
with the normal Vite profile.

Open `https://<your-project>.vercel.app/api/ice-servers` to verify an ICE configuration JSON
response. The site root does not host the game. Without a TURN provider,
`/api/turn-credentials` returns `503` by design.

### Connect Pages to the API

1. In Vercel **Settings → Environment Variables**, set `ALLOWED_ORIGINS` to the public origin of
   your Pages site, for example `https://owner.github.io` (no repository path or trailing slash).
   Configure a TURN provider and its private variables as described in
   [networking](networking.md#private-runtime-configuration), then redeploy Vercel.
2. In the GitHub repository's **Settings → Secrets and variables → Actions → Variables**, add the
   public variable `VITE_TURN_CREDENTIALS_URL` with the full production URL, for example
   `https://<your-project>.vercel.app/api/turn-credentials`. Never add provider secrets to Pages.
3. Run **Publish GitHub Pages** again to embed that URL in the frontend build. Verify the
   credential response from the published Pages site before relying on TURN.

PeerServer signaling runs separately. Apply an edge rate limit if the TURN route is enabled,
since each serverless instance has its own limiter.

## Verify a deployment

1. Open the published HTTPS URL, choose **Paper Mexico**, and start solo. Check that the map and
   first wave load.
2. On the published URL, open **Play Online** from two browser profiles, create a private lobby
   in one, then join by code from the other. Confirm both see the same roster. If the connection
   fails on the target networks, check signaling and relay configuration separately from hosting.
3. In the browser's Network tab, check that the client assets and ICE JSON load from the published
   base path. If TURN is enabled, also check the credential request returns a successful JSON
   response from the configured endpoint.

## Native Node option

```bash
pnpm build
pnpm start
```

The bundled service listens on `127.0.0.1:3000` and reads `.env` if present. Place it behind HTTPS
ingress and a process supervisor. Set `STATIC_DIR` to serve another build directory. Only the
compiled server file, static artifact and Node runtime are required to run it.

Inspect logs with `docker compose logs --tail=100 papershooter` and check `/healthz` through your
origin listener. Keep a previously built image tag for rollback. Review new dependency/base image
digests and run the checks before publishing replacements.

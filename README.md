# Paper Shooter

> **Project provenance:** Paper Shooter is an independent continuation based on source recovered
> from [iifor/doodleshooter](https://github.com/iifor/doodleshooter). The preserved history credits
> **Evan Milenko** as the original creator of Doodle Shooter. It is possible that the iifor
> repository preserves an earlier copy of Evan's project. See [Evan's original
> showcase](https://x.com/EvanMilenko/status/2097514352869884163).
> For a separate fanwork exploring the visual style, see [Doodle Games](https://doodle.ckgrafico.com/);

A first-person survival shooter drawn in blue ballpoint on lined notebook paper. Grapple across
rooftops and canyons, slice bullets back at the doodles that fired them, lob grenades, and see how
many waves you can survive. Play alone, survive with friends, or fight them.

Everything you see is generated in code with three.js. There are no models, textures or sound
files: the paper, the ink outlines, the hatching, the enemies and the music are all procedural, including the 8-bit themes, one per map (toggle them in settings or with M).

## Running it

Use Node 22.23.1 (see `.nvmrc`) and the pinned pnpm version:

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Open http://127.0.0.1:5173. Development reloads game code and styles through Vite.
`pnpm build:client` produces `dist/` for any static HTTPS host. Solo and STUN-only multiplayer
need no project API; temporary TURN credentials can use the optional Node/Vercel adapter.

## Deploy

Host the frontend and API together or separately. Solo and STUN-only multiplayer do not need
an API or TURN secrets.

### GitHub Pages — frontend

[![Open the GitHub Pages deploy workflow](https://img.shields.io/badge/GitHub%20Pages-Deploy%20frontend-24292f?logo=github)](https://github.com/meyer-pidiache/paper-shooter/actions/workflows/pages.yml)

[Set up GitHub Pages in your repository](docs/deployment.md#github-pages).

### Vercel — frontend + API

[![Deploy the frontend and API with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fmeyer-pidiache%2Fpaper-shooter&env=ENABLE_EXPERIMENTAL_COREPACK&envDefaults=%7B%22ENABLE_EXPERIMENTAL_COREPACK%22%3A%221%22%7D)

[Import a repository for the default Vercel setup](docs/deployment.md#vercel-frontend-and-api).

### Vercel — API only

[![Deploy only the API with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fmeyer-pidiache%2Fpaper-shooter&env=ENABLE_EXPERIMENTAL_COREPACK%2CPAPER_SHOOTER_VERCEL_API_ONLY&envDefaults=%7B%22ENABLE_EXPERIMENTAL_COREPACK%22%3A%221%22%2C%22PAPER_SHOOTER_VERCEL_API_ONLY%22%3A%221%22%7D)

[Import a repository and opt into the API-only profile](docs/deployment.md#vercel-api-only).

For other static hosts, VPS/Compose, or native Node, see the [deployment guide](docs/deployment.md).

## Modes

- **Solo**: survive the waves. Bosses every fifth wave, checkpoints unlock at wave 5, 10, 15...
- **Free for all**: up to ten players, first to 20 kills, with a five-minute cap by default that starts once a second player is in. Anyone in the lobby can start. After the match, vote for the next map. After the death cam a press of any button brings you back with a two second shield; two and a half minutes without input gets you kicked, with a one-click rejoin. Health
  regenerates after a few seconds out of combat (not while sprinting), so only ammo drops in.

Multiplayer uses PeerJS for signaling and WebRTC for player connections. Players connect directly
when their networks allow it; the optional credential service can issue short-lived TURN credentials
so restrictive networks can relay traffic. Under PLAY ONLINE you can Quick Play (joins an open
public lobby, or opens one for you), create a public or private lobby, or join a friend's lobby with
their five letter code. People can join a match already in progress. The host's browser keeps score;
each player runs their own body.

### Networking configuration

STUN URLs, TURN credential endpoints and PeerServer signaling are configurable. The browser
connects to STUN/TURN directly; the optional credential service keeps private provider keys out of
browser code. It supports Cloudflare and coturn-compatible temporary credentials, or you can point
the frontend at another HTTPS provider adapter. See [networking](docs/networking.md) and
[.env.example](.env.example) for the public/private variables and deployment defaults.

## Controls

These are the default keyboard and controller bindings. Keyboard and mouse bindings can be changed
in-game under **Settings & Controls**; the in-game guide follows the active configuration.

| Action                                                 | Mouse + keyboard             | PS5 controller                                |
| ------------------------------------------------------ | ---------------------------- | --------------------------------------------- |
| Move / look / sprint                                   | WASD or arrows, mouse, Shift | L stick, R stick, L3                          |
| Fire / slash                                           | LMB                          | R2                                            |
| Aim / block (katana)                                   | RMB                          | L2                                            |
| Jump, wall jump, double jump                           | Space                        | ✕                                             |
| Crouch / slide                                         | Ctrl / C                     | ○                                             |
| Air dash                                               | X / Alt or Ctrl / C          | ○                                             |
| Grapple (hold to reel)                                 | Q / MMB / Mouse 4            | L1                                            |
| Default emote (press again to stop, wheel in Settings) | E                            | —                                             |
| Quick katana slash                                     | F / V / Mouse 5              | R1                                            |
| Reload                                                 | R                            | □                                             |
| Grenade (hold to throw further)                        | G                            | R3 / D-pad Up                                 |
| Charged katana dash (solo only, when the gauge is lit) | RMB + LMB or X / Alt         | L2 + R2                                       |
| Rifle / Shotgun / Sniper                               | 1 / 2 / 3                    | Cycle weapons                                 |
| Katana                                                 | 4                            | D-pad Down                                    |
| Equip a collected shield (online)                      | 5                            | Cycle weapons                                 |
| Cycle weapons                                          | Mouse wheel                  | △ / D-pad Right (next), D-pad Left (previous) |
| Scoreboard (online)                                    | Tab                          | Create                                        |
| Pause / menu                                           | Esc / P                      | Options                                       |

On-screen hints follow whichever device you touched last.

If your browser treats Ctrl+W as Close Tab, use C to crouch. The pause menu can toggle fullscreen
to capture Ctrl+W during play in supported browsers. Otherwise, the browser may ask you to confirm
when leaving an active match.

### Playing on a phone or tablet

Use a recent version of **Safari on iOS** or **Chrome on Android**. Menus work in portrait or
landscape; **landscape** is recommended for play so you have more room to look and reach the buttons.
Tap **Start** for solo, or open **Play Online** to create a lobby, browse public games, or enter a
friend’s code under **Join with Code**. Tap **Join** or use your on-screen keyboard’s **Go** key.

- **Move and look:** Put a thumb down anywhere in the left 40% of the play area, clear of buttons,
  to place a movement stick there. Drag to move and lift to dismiss it. Push the stick almost all
  the way forward or diagonally forward to sprint automatically when not aiming or crouching.
  Drag in the open center or right side to look while moving.
- **Aim and fire:** Tap **Aim** to toggle it on or off. Hold **Fire** to shoot, and drag on **Fire**
  to steer while shooting. You can also drag on **Aim** to look without toggling it.
- **Direct controls:** Crouch/slide is at the lower left. Aim and fire are on the right, with jump
  and the shortcut below. Tap the top-center pause button to open the menu. In online matches,
  hold the top-right scoreboard icon to show scores and release to hide them.
- **Shortcut:** **Grapple** is the default; hold it to reel in. With the default shortcut, **Grenade**
  is in the action fan. In **Settings & Controls → Preferences → Touch shortcut**, you can also choose
  **Melee** (quick katana slash) or **Grenade**. Your saved choice takes effect when you enter or
  resume play.
- **More actions:** Press and hold the fan-shaped button, then slide upward toward an icon without
  lifting. Release on an icon to dash, reload, cycle to the next weapon, or slash with the katana.
  Grenade and Grapple start when you drag all the way to their icons: keep your finger down to charge
  or reel, then lift to release. The shortcut action is omitted from the fan. To back out before
  committing, slide back to the center and lift.

## Weapons and gear

Rifle, shotgun, sniper (with scope) and a katana. Holding block with the katana parries
some incoming bullets and returns a share of them. Katana kills charge a gauge; when it is lit you
can dash to a marked enemy and execute it (solo only). Grenades bounce, then go off in a thick orange blast that scorches the paper; holding the
button winds up a longer throw and shows the arc. The grapple runs on breath: hanging drains it,
landing refills it, and a slash through someone's rope cuts it. Against other players a raised katana parries
slashes and turns some bullets aside, and the guns use their own damage table; the sniper still erases in one shot.

## Maps

- **Paper District**: streets, rooftops and fire escapes, with grapple rings on the high spots. Solo
  plays the tight original block. A match opens it up: a ring of empty street, walls, a ribbed dome
  that cannot be hooked, an open field in the middle crossed by a ruler bridge, a few pads hung from
  the dome, and slow paper planes you can hook and ride (the solo planes too).
- **Paper Mexico**: a sun-baked pueblo. A plaza with a fountain and a giant sombrero floating over it,
  a bandstand where three mariachis never stop playing, a church with a bell tower you can climb and
  a domed second tower, adobe houses with roof stairs, papel picado strung across the square, a
  market of striped stalls and hanging piñatas, a taco cart, cacti and mesas all around. Pots, crates,
  barrels, cacti and piñatas all break under bullets, blades and blasts; piñatas drop tacos, which are
  the health pickups here. The map plays its own mariachi waltz.

Pick the map on the main menu for solo; the host picks it in the lobby for a match, and everyone
starts in a different spot.

## Enemies

Grunts, rushers, bombers, snipers with dodgeable lasers, flyers, heavies and shield bearers. Bosses
rotate: The Doodler, The Eraser and The Inkblot, each with its own moves.

## How the look works

The scene renders to a buffer holding shade, an ink id and view-space normals plus a float depth.
A post pass draws outlines from an inverse-depth Laplacian, adds surface-following hatching, paper
grain, ruled lines and the red margin. Wobble is static so nothing flickers.

## Engineering and contributing

The application separates game rules, controllers, map construction, rendering, browser adapters
and network transports. Physics/math, actor/weapon systems, combat/session/screen policy and settings
have strict TypeScript contracts and implementations. Several map/effect/browser modules and
runtime composition remain JavaScript during the documented incremental migration.

- [Architecture and reusable map/model kits](docs/architecture.md)
- [Technical decisions and evaluated alternatives](docs/adr/README.md)
- [Tests, coverage and remaining verification limits](docs/quality.md)
- [Contributing, Git hooks and the trunk/rebase workflow](CONTRIBUTING.md)

Run `pnpm check` for architecture, types, lint, tests and builds; `pnpm test:coverage` writes LCOV for
SonarCloud. CI also checks formatting, Chromium gameplay smoke tests and all container targets.
[Automation workflows](docs/workflows.md) lists each workflow's triggers, permissions and required
checks; [security scanning](docs/security-scanning.md) documents the manual Strix scans.

## License and attribution

This fork is based on [iifor/doodleshooter](https://github.com/iifor/doodleshooter). The PolyForm
Noncommercial terms in [LICENSE.md](LICENSE.md) apply only to original contributions by Meyer
Pidiache in this fork. They do not grant rights to inherited upstream code or third-party dependencies;
see [NOTICE.md](NOTICE.md).

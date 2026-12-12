# Tests and quality

The baseline at `c74df47` had syntax/Compose checks and no automated gameplay coverage report. Its
Sonar report contained 388 open issues: 7 vulnerabilities, 8 bugs and 373 code smells. This branch
adds behavior baselines, typed boundaries, import checks, unit/integration tests and browser smoke
tests. Sonar receives a generated LCOV report before each scan; its quality gate remains enabled.

## Test layout

Tests follow the same domain boundaries as `src/`:

- `tests/unit/<domain>/` mirrors the module under test. Domains are `core`, `networking`,
  `presentation`, and `gameplay/` with `combat`, `enemies`, `focus`, `maps` and `player`.
- `tests/integration/<domain>/` holds cross-module flows in `application`, `networking`,
  `presentation`, and `gameplay/` with `combat`, `enemies`, `focus`, `maps`, `player` and `world`.
- `tests/e2e/` keeps the Chromium smoke tests, and `tests/fixtures/` plus `tests/support/` remain the
  shared fixture and helper directories. Snapshots stay in an `__snapshots__` directory beside their
  test file.

Vitest and Playwright discover nested test directories automatically. Add a new test to the closest
matching domain instead of the suite root, and keep shared helpers in `tests/support/` rather than
duplicating them per domain.

## Coverage policy

`pnpm test:coverage` uses V8 and includes **all** `src/**/*.{js,ts}`, `server/**/*.ts` and `api/**/*.ts`,
including untested files. Only type declarations are excluded. Fixtures, test doubles, generated
builds and dependencies do not enter the product denominator. HTML and LCOV reports are generated
under `coverage/`; CI publishes them as artifacts.

The enforced whole-product floors are 80% statements, 80% lines, 80% functions and 70% branches.
Branch coverage is reported separately and still has room to improve in combat, AI and session
failure paths. Do not describe line coverage as branch coverage or lower Sonar's gate to hide a
missing report. Sonar's own new-code/condition calculations can differ from the local total.

Local whole-product measurement at `c0b863d` on 2026-11-15 with the scoped integration deadline
below (later CI/generated reports supersede these snapshot values):

| Metric                      | Result                                                           |
| --------------------------- | ---------------------------------------------------------------- |
| Unit/integration tests      | 436 passing across 102 files, including architecture regressions |
| Statements                  | 95.43%                                                           |
| Lines                       | 96.61%                                                           |
| Functions                   | 94.20%                                                           |
| Branches                    | 89.26%                                                           |
| Production dependency audit | 0 known advisories in the 2026-11-15 production audit            |

The generated report and latest CI run are authoritative. Test seeds are fixed so procedural
variation does not randomly change assertions/coverage. Dependency advisories are time-sensitive;
rerun `pnpm audit --prod` when updating dependencies or preparing a release.

## What is tested

- Seeded vertex/matrix/collider/bounds/spawn output for District and Mexico, in solo and arena.
  Expected collider counts remain 517, 429, 321 and 321 respectively.
- A recorded movement trace covering walking, sprint, jump, double jump, dash and crouch, plus
  collision resolution, raycasts, step-up and navigation around obstacles.
- Waves, bosses, checkpoints, rewards, death/respawn, FFA scores and two-/three-client host recovery,
  including score transfer, bounded retries, stale completion/progress and cancelled session timers.
- Real application controllers with replaceable renderer/transport boundaries: map switches,
  pickups, destructibles, damage, network snapshots, lobby browsing and match results.
- Pre-extraction weapon geometry/action-cycle, camera, grenade and grapple traces; ammunition
  conservation, reload interruption, melee windows and remote model state.
- Pre-extraction remote/combat/pickup references: interpolation, target/guard selection, parries,
  rope cuts, prop/blast authority, wire reports, both maps' pickup geometry/animation and resources.
  Match/wave policy regressions cover spawn fallbacks, scoring/escaping, winning-host death,
  fresh-input respawn, checkpoints, boss scaling, focus/reward ordering and loot thresholds.
- A pre-extraction nine-state focus reference preserves release/arming, two executions, movement,
  camera/katana output, feedback, resources and random draws. Focus collision tests cover step-up,
  rollback, cancellation velocity and the existing blocked airborne slash lunge. Marker tests
  cover live viewport resizing, behind-camera clearing and target-position immutability.
- Settings edits synchronize sensitivity/inversion across mouse/gamepad, music across checkbox and
  keyboard, and normalized names across saves/player/transport. DOM tests preserve menu-event
  isolation; the settings owner and preference loading/writing port are checked independently of
  concrete browser storage.
- An eleven-state pre-extraction screen reference preserves menus/progress, browse states,
  host/follower lobby, solo/online pause, new/existing best and input prompts. Command tests retain
  checkpoints, nested map selection, normalized Enter joins, rejoin/Back and host authority. A Node
  test runs screen navigation/browsing/records against ports without a browser/game runtime;
  isolated browse tests cover coalescing, fresh names, active sessions, retry and retirement.
  Two reproduced disposal regressions prevent late lookup success/error from publishing to the UI.
- Frame characterization preserves the 50 ms cap, phase capture, real/scaled deltas, simulation/
  network/presentation order, online death/menu updates, mouse/controller scoreboard behavior,
  strict result-return delays and background steps without a second animation chain. Scheduling
  cancellation and scoped frame composition are checked alongside existing composed traces.
- Multiplayer characterization preserves idle warning/rejoin/kick behavior, three-tick snapshots,
  shot flushing, host/follower clock authority, silent-peer removal, exact late-join reports and
  roster/score transfer order. Silent-host recovery captures election identity before endpoint retirement. Node policy tests run without a browser/map/runtime. Incoming combat
  tests preserve damage guards/attribution, remote death/credit/tally order, tracer geometry and
  feedback. Reproduced regressions reject buffered data from retired/superseded channels and use
  safe numeric/null fallbacks for prototype-named unknown weapon/kill-source labels.
- Strict TypeScript now checks actual runtime/application construction against the consumed
  adapter and controller capabilities, including tuple grenade reports, map identities and
  gun/blade HUD discrimination. The map kit and pure wall intervals are checked without changing
  recipe content. Effects retain same-frame emission/compaction and pooled buffer output.
  A failing-before-fix clock test prevents a recovering host from publishing results before it has
  an identity; existing end/report/timer ordering remains covered.
- Ten pre-extraction enemy archetype traces: geometry, AI/animation/projectiles, random draw order
  and death/resource retirement; isolated target queries, route/formation steering, projectile
  authority/deflection, sniper/burst cycles and presentation lifetime checks. A historical client
  replica trace also preserves tuple projection/interpolation and mirrored retirement. Actor/system
  composition, host/client frames, population, damage and ordered death now have checked owners.
- Recorded complete procedural-audio schedules and composed particle/decal/fragment output,
  including shared resource retirement and automatic-reload cancellation.
- Keyboard/mouse/gamepad input, audio envelopes/theme scheduling, resource/listener/context cleanup.
- Provider-independent ICE validation, caching/coalescing/expiry, Cloudflare failures, coturn HMAC,
  bounded rate limiting, method/error/CORS handling and credential redaction.
- Host-control authority, canonical host ids behind aliases, sender impersonation, stale connection
  closes, cancelled lobby setup, malformed scores and HTML injection regressions.

Recording adapters replace WebGL/audio hardware and external signaling in unit tests; they validate
real pass/uniform/envelope/controller behavior. They do not prove shader appearance, audio quality,
GPU performance or NAT traversal. Chromium smoke tests run against `dist/` and exercise the actual
browser renderer/menu/game code. Browser tests are not silently added to the unit coverage total.

The composed map/snapshot/damage multiplayer scenario, silent-host timeout recovery and three-client host recovery have local
10-second test deadlines: they build two/three complete applications, with repeated real map
rebuilds in the first case. Instrumented CI execution of the first scenario exceeded Vitest's
default 5 seconds. Fake clocks/message flushing remain bounded; other tests retain their default
deadline. This is a test execution budget, not a coverage change
or a claim about real-browser frame performance.

## Transform baseline precision

Transform snapshots copy each matrix at capture time; Three.js mutates its matrix arrays in place.
Keeping the array reference would make earlier samples accidentally show the final transform.
Weapon/effect transform matrices are normalized to 10 decimal places before hashing. Geometry and
instance-buffer bytes, ammo, visibility and other discrete state retain their exact comparisons.

The [x64 diagnostic run](https://github.com/meyer-pidiache/papershooter/actions/runs/43620170805)
and the local ARM trace differed only in shotgun flash matrix values, by at most
`2.7755575615628914e-16`; all other sampled state and geometry matched. The `1e-10` absolute matrix
resolution remains much finer than unit-scale Float32 rendering or the world's `1e-4` collision
precision. It removes platform trigonometric noise while retaining meaningful transform changes.

After improving capture/normalization, references were recorded against the **pre-extraction**
weapon/effect implementations (`d992691` / `a528048`) and then checked against the extracted owners.
They were not regenerated from changed gameplay to accept a failing result. Preserve that process
when the measurement itself changes. On mismatch, weapon traces are saved under `reports/` and
included in the existing CI artifact for investigation.

## Security changes for the baseline findings

| Finding                                  | Source change                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------- |
| Mutable action dependency                | Actions are pinned to full commit SHAs                                    |
| Root nginx image                         | Production targets explicitly run as `node` or uid 101                    |
| Recursive repository copy                | Explicit build inputs, artifact-only runtime copies and secret exclusions |
| Internal cleartext proxy / synthetic URL | Same-origin Node composition and direct request-path handling             |
| Legacy Python server finding             | Replaced by the declared Vite development environment                     |
| Kill-feed/scoreboard DOM injection       | Text nodes, escaped templates and validated network score/counter fields  |

The [Sonar rerun](https://github.com/meyer-pidiache/papershooter/actions/runs/43590008110) at `871d851`
passed the unchanged gate: 80.6% new-code coverage, 0.2% duplication, no open bugs/vulnerabilities
and no pending security hotspots. That analysis reported 148 code smells. Five asynchronous-failure
findings from the initial scan were corrected and covered by regressions; they were not dismissed.
HMAC-SHA1 in the coturn adapter is protocol compatibility, with a private
signing secret and expiring credentials; it is not used to store passwords. Keep original upstream
attribution and the scoped license notice intact.

The [manual refactor review](reviews/2026-11-14-refactor.md) records the original findings and their
implementation evidence. The [construction checkpoint](reviews/2026-11-15-construction-checkpoint.md)
records retained size/complexity scopes and JavaScript migration debt. Construction, adapter
capabilities, effects and the reusable map kit are now checked alongside scoped controllers.
Those checks do not replace the deferred independent final review or manual release acceptance. `pnpm review:structure` publishes advisory size/complexity findings alongside coverage;
see the [engineering standard](engineering-standard.md) for its policy and limits.

## Browser and deployment limits

The local ARM host is not an officially supported Playwright OS. Chromium software rendering
completed game start, Mexico selection, weapon switching and pause/resume, but repeated page reloads
intermittently failed to create a WebGL context. The same failure was reproduced against archived
`c74df47`; it is not evidence of a map regression. CI uses an Ubuntu runner for the full three-test
Chromium suite. All three browser tests and all three container builds passed in the
[PR CI run](https://github.com/meyer-pidiache/papershooter/actions/runs/43590008126).

The subsequent `58304ad` checkpoint passed all three Chromium tests and all three container builds
in [CI](https://github.com/meyer-pidiache/papershooter/actions/runs/43734932836), and passed the
unchanged [Sonar gate](https://github.com/meyer-pidiache/papershooter/actions/runs/43734932860).
Later workflow runs remain authoritative for subsequent commits.

All Docker targets are built as review images. The Node review container was run with a read-only
filesystem/dropped capabilities and returned 200 for the site, health and synthetic coturn
credentials, `no-store` for credentials and 404 for `.env`. The static target also ran read-only with
dropped capabilities as uid 101: site, health, ICE configuration and notices returned 200, while
`.env` and the absent credential API returned 404. The existing deployment is not restarted by these
checks. Vercel adapters/configuration are supplied but not deployed into an account here.

Before releasing visual/network changes, also inspect both maps, graphics/audio, mouse/controller
feel, restrictive NAT/TURN paths, reconnects and real provider billing/rate-limit behavior. Local
in-memory transport tests cannot prove reachability between two real networks. Existing procedural
JavaScript is deliberately documented as not fully statically checked; type migration remains
incremental rather than using blanket `any` or `ts-nocheck` annotations.

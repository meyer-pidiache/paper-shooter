# 0032 — Adapt the original Paper Jungle map

Status: Accepted. Date: 2026-12-08.

## Context

Issue #75 requested a playable Jungle map (`jungle`) exposed through the existing map selection
flow. The first implementation used an original layout, but did not match the Jungle map expected
by the issue. The user confirmed authorization to inspect and reproduce the map layout from
`https://doodleshooter.vercel.app/game.7LCERBLR.js`.

The upstream bundle has no published source map. The existing `NOTICE.md` attribution remains in
place. The adaptation uses the authorized map layout as a reference without copying upstream
JavaScript or assets.

## Decision

- Implement `jungle` (`PAPER JUNGLE`) as a `MapKit` / `MapBuilder` adaptation of the referenced
  layout in `src/maps/jungle.ts` and its Jungle-specific modules. Reproduce its terrain, river,
  temple, sanctuary, forest canopy, props, points of interest, and field palette with project
  geometry and rendering code.
- Give scattered Jungle props mass-based shot and player impulses, rotational response, bouncing,
  collision, and rest/snap behavior using the project's physics world.
- Register `'jungle'` in `LEVELS` (`src/domain/maps.ts`) and `builders` (`src/maps/index.ts`) so
  solo selection, lobby selection, rematch voting, and wire validation pick it up automatically.
- Keep the Jungle health pickup presentation (`COCONUT · +35 HP`) and 16-bar procedural chiptune
  score (`JUNGLE`) implemented with project-owned presentation and audio code.
- Leave `district` and `mexico` recipes, baselines, and recorded behavior traces unchanged.

## Consequences

- Jungle's layout and coordinates are adapted from the authorized reference; its geometry,
  rendering, props, pickup, and music implementation use project code rather than copied upstream
  source or assets.
- Existing `NOTICE.md` upstream attribution remains intact and accurate.

## Evidence

- `pnpm architecture`, `pnpm typecheck`, `pnpm lint`, unit/integration tests covering Jungle solo
  and arena builds, navigation reachability, arena wrapping, pickups, wave/match progression, and
  audio scheduling.

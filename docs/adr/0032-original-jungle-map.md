# 0032 — Original Paper Jungle map, theme, and pickup assets

Status: Accepted. Date: 2026-12-08.

## Context

Issue #75 requested a playable Jungle map (`jungle`) exposed through the existing map selection
flow, while requiring verification of reuse rights before adapting any upstream code, layout, or
assets from `https://doodleshooter.vercel.app/game.7LCERBLR.js` or `iifor/doodleshooter`.

Inspection of `iifor/doodleshooter` and `https://doodleshooter.vercel.app/` established that:

- `iifor/doodleshooter` has no license file (`license: null`), consistent with `NOTICE.md`.
- `https://doodleshooter.vercel.app/` serves no `LICENSE`, `LICENSE.md`, or `NOTICE.md`, and
  neither its `README.md` nor `game.7LCERBLR.js` grants reuse permission.

Because reuse rights for the upstream Jungle map cannot be established, copying code, coordinates,
layout, or assets from the public bundle is not permitted.

## Decision

- Implement `jungle` (`PAPER JUNGLE`) as an original strict TypeScript map authored against
  `MapKit` / `MapBuilder` (`src/maps/jungle.ts` and `src/maps/jungle-props.ts`), without copying
  code, layout, or assets from `game.7LCERBLR.js`.
- Register `'jungle'` in `LEVELS` (`src/domain/maps.ts`) and `builders` (`src/maps/index.ts`) so
  solo selection, lobby selection, rematch voting, and wire validation pick it up automatically.
- Provide original jungle-themed health pickup presentation (`COCONUT · +35 HP` and coconut mesh
  built from the existing retained pickup palette in `src/presentation/pickups.ts`) and an original
  16-bar procedural chiptune score (`JUNGLE` in `src/presentation/audio/scores.ts` and
  `src/presentation/audio/jungle-voices.ts`).
- Leave `district` and `mexico` recipes, baselines, and recorded behavior traces unchanged.

## Consequences

- `src/maps/jungle.ts`, `src/maps/jungle-props.ts`, `src/presentation/audio/jungle-voices.ts`, and
  the additions in `src/domain/maps.ts`, `src/presentation/pickups.ts`, and
  `src/presentation/audio/scores.ts` are original contributions covered by `LICENSE.md`.
- Existing `NOTICE.md` upstream attribution remains intact and accurate.

## Evidence

- `pnpm architecture`, `pnpm typecheck`, `pnpm lint`, unit/integration tests covering Jungle solo
  and arena builds, navigation reachability, arena wrapping, pickups, wave/match progression, and
  audio scheduling, plus browser verification of selecting and starting Jungle.

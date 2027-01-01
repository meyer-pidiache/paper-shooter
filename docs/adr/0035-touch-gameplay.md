# 0035 — Route gameplay touch through the existing input and session owners

Status: Proposed.

## Context

Touch play needs simultaneous movement, aiming, and actions without pointer lock. Treating a touch
as a mouse would lose independent contacts, and attaching non-passive listeners to the document would
interfere with the lobby forms and browser gestures outside play.

## Decision

- A gameplay-only DOM surface classifies the initial target of each contact. `TouchInput` owns
  contact IDs, stick normalization, accumulated camera deltas, action edges and cancellation.
  `Input` merges only the active source into the existing movement, look, and action interface.
- The application binds the surface and source; `SessionController` enables it for touch gameplay
  and disables it at screen transitions. A touch start uses the last menu pointer type, with the
  coarse primary pointer as a fallback for asynchronous entry. Desktop pointer-lock requests,
  loss handling, and the multiplayer prompt keep their original policy outside touch play.
  A primary mouse `pointerdown` on the active overlay hands play back to the mouse and requests
  pointer lock during that same gesture. Compatibility `mousedown` and `click` events from touch
  do not trigger this handoff.
- Gameplay CSS is scoped to `#touch-controls` and `body.touch-playing`. The overlay is independent of
  the game HUD and leaves the top strip free of controls. When disabled, it is hidden and doesn't
  cancel menu, settings, or form gestures. Fault cancellation clears touches and discards a charged
  grenade rather than treating cancellation as an intentional throw.

## Consequences

No new input actions or network messages are needed. A press and release between simulation samples
still reaches existing action consumers. Deterministic tests can cover contact ownership,
normalization, cleanup and session transitions; physical device legibility, gesture behavior and
performance still need browser and hardware checks.

# 0031 — Black base ink, colored bandana and chest health stamp

Status: Accepted. Date: 2026-12-08.

## Context

The main pen color was blue (`--ink` in the HUD and the world's default map ink), while the
selected player color recolored the whole avatar, including its body outline and held weapon.
Players also had no way to read another player's remaining health without opening the scoreboard.
Three presentation changes depend on each other: the base drawing ink becomes black, the selected
color moves to a bandana, and a chest stamp reports health using that same color. In parallel, the
live team scoreboard needs to show who is on each team.

## Decision

The main ink is black. `--ink` becomes a near-black graphite for the HUD and menus, and the map
kit's default ink changes from blue to black. Structural world geometry that was drawn with the
main blue ink (District dome ribs, paper planes, Mexico's buildings and landmark props) uses black
as well. The first-person weapon and the avatar hands follow the same base ink. Independently
configured blue accents keep their color: ammo pickups, tracers and hit effects, the coffee mug
and sky doodles, kill-feed blue, the settings accent and the blue team color. The dark theme keeps
its light ink because black on dark paper would be unreadable.

`RemotePlayer` owns two materials: the body/weapon base ink (black) and a bandana material that
carries the selected player color. `buildBandana` attaches a ring, knot and two tails to the head
group, above the brows. `setColor` updates only the bandana, so the base ink and the snapshot/roster
wire format stay unchanged. The settings picker is labelled by what it now changes: the bandana.

The chest stamp is a small plane attached to the torso on the character's left side. A static canvas
mask stores the heart outline in red and the interior in green; a fragment shader writes the same
ink channels as the name tag, inks the outline black, and inks the interior with the bandana color
only below `uFill`. `RemotePlayer` sets `uFill` from `hp / maxHp` on every snapshot, so damage,
healing, death and respawn redraw the fill without new messages or authority.

The live team scoreboard keeps the team headers and totals and lists up to three players per team.
When a team has more players, the existing scoreboard hint stays visible. Holding the scoreboard
binding opens the full board with every player grouped under their team and K/D statistics. Free
for all and the match-size limits are unchanged. Results and the pause board keep using the flat
score rows with the totals header.

## Alternatives and consequences

Recoloring the body outline instead of adding a bandana would keep the selected color visible but
contradicts the black base ink and hides the chosen color when the camera is close. A 3D heart built
from geometry would need clipping planes or stack geometry to show a fraction; a masked decal
reuses the existing ink-channel shader contract and needs one uniform update. Showing full rosters
in the compact view would crowd the corner and defeat the full scoreboard.

Fixture baselines for weapons and remote players are re-recorded because the intentional ink change
alters the recorded node colors and resource counts; geometry and behavior snapshots are unchanged.
Browser checks for the bandana silhouette, heart fill and scoreboard spacing remain manual because
the environment has no Chromium.

## Evidence

Unit tests cover the compact and full team rosters, the black avatar base with a colored bandana,
and the heart fill clamping and recolor. `pnpm check` covers type, lint, imports, unit/integration,
build and the re-recorded fixtures.

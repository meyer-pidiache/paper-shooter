# ADR 0033: Player shields use the weapon loadout

Status: Proposed

## Context

The multiplayer shield occupied the off hand and used a dedicated toggle. Its visuals and use
state followed different paths from the selected weapon.

## Decision

- Add the shield to the loadout while it has durability. It uses the equipped weapon's Fire
  input and shares the equip and raise animation timing across camera and avatar views.
- Replicate the shield as weapon index 4. Interpret the existing blocking bit as a raised shield
  for this weapon index. For other weapons, the bit keeps its existing meaning. The match host
  uses its current replica for shield eligibility and owns pickups, durability and damage.
- Keep the durability message and late-join shield inventory, with the pose carried by the
  weapon snapshot. This removes a second command stream that could disagree with weapon
  selection. A separate reliably ordered input command would require reconciling it with snapshots.
- Use **4** for the katana and **5** for the shield. Migrate the old default pair and
  preserve custom shortcuts.
- Advertise a protocol version in join metadata and lobby offers. The host refuses a peer with a
  different version, and guests ignore such a host, so a shield-capable client never pairs with an
  older one.

## Consequences and verification

The health-damage authority and frontal block cone stay in the match combat path. A shield vanishes
from the loadout after the fifth blocked hit. Clients need the shield-capable protocol version to
render the new weapon index and state; the handshake now enforces that version instead of leaving
it to operator reloads. Test weapon selection, input release, remote pose, pickup synchronization
and shield break through the multiplayer integration suite.

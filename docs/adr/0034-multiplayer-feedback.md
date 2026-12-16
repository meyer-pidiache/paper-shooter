# ADR 0034 — Multiplayer feedback from existing snapshots

Status: Proposed

## Context

A short shot can finish between network updates. Replaying a sound on every snapshot can
repeat it for the entire emote. Continuous position markers also give players more
information than a periodic radar pulse requires.

## Decision

Use the existing position, firing and emote fields. The client samples living opponents
every five seconds and holds that position for 650 ms. One-second shot reports take priority.
Each client starts the interval when it first requests markers after a reset. This keeps
the protocol unchanged and avoids adding synchronized scan messages. Clients may see pulses
at slightly different times.

A successful shot holds the gun up for 220 ms, long enough for the existing snapshot
sender to sample the firing bit. Remote arms follow that bit independently of movement.
Each receiver allows one short tune per remote player per second, measured on its local
clock. Only transitions can start a tune. Suppressed transitions still animate immediately.
Celebrations outside the audible range skip audio node allocation. The audio
synthesizer applies a distance envelope to every layer of a positioned sound. Explosions
fade to silence at 85 world units and celebrations at 30. Other sounds keep their current
attenuation.

The host continues to validate shield eligibility, distance and expiry. The owner field
records the drop's origin and has no effect on eligibility. Team mixing alternates slots
across the old teams and chooses the first color so the host changes sides. Jungle uses
the same movement recovery limit for edge crossing and the fallback penalty, with a safe
landing attempted first.

## Review and verification

Keep the snapshot transition in RemotePlayer and the compass in MinimapView. Both files
already exceed the size guideline. The former owns the previous emote and the latter owns
the canvas transforms. Extracting either would duplicate that state or broaden its contract.
The settings panel, player, lobby and composition modules retain their existing roles.
The radar clock stays in MultiplayerMinimap and the optional wheel has its own input method.

Review the remote pose trace for the raised gun and the screen trace for the emote selector,
binding label and guide. Integration tests cover host and guest pickup recovery, team changes,
Jungle crossings, quick emotes and sprint shots. Unit tests cover pulse timing, sound ranges
and duplicate remote snapshots. The browser test reloads the saved gesture.

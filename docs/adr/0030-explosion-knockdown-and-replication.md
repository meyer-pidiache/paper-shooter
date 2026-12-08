# 0030 — Explosion knockdown state and snapshot replication

Status: Accepted. Date: 2026-12-08.

## Context

Grenade blasts already damaged and pushed the local player. Adding a temporary knocked-down state
introduces a timer with get-up/immunity windows, suppresses most actions for its duration, and must
be visible to other clients without giving them authority over the affected player.

## Decision

`KnockdownTimer` is a pure domain policy that owns the duration, the get-up window and the
post-recovery immunity. It has no input, physics, actor or presentation access. `Player` owns one
timer and remains the phase coordinator: while it is active the player skips movement, jump/dash,
grenade, weapon and interaction input, keeps camera look, applies gravity and momentum through
locomotion, and lets the existing arena recovery clear the state. A guard is cancelled and a
charged grenade throw is dropped when the state starts.

`GrenadeBlast` keeps its existing radius, damage, ownership and friendly-fire checks. It applies
damage first and requests a knockdown only if the local player is still alive, so a lethal blast
still kills. Enemies are unaffected.

The owning client stays authoritative. The state is published as bit 4096 of the existing
player-snapshot flag field; remote clients decode it, render a downed pose and stand the replica
back up when the bit clears. The wire validator accepts the new high bit while rejecting flags
above 8191. No message type, health field or physics authority is added.

Present the state through the existing first-person camera and remote animation owners. Do not add
a HUD banner or a separate networked event.

## Alternatives and consequences

A new knockdown message would duplicate authority already carried by snapshots and add ordering
issues. Applying remote knockdowns as physics impulses would conflict with owner-authoritative
replicas. A general status-effect framework would be broader than the single current effect.

The timer adds one pure module and one flag bit. Clients predating the bit do not ignore it: the
validator rejected flags above 4095, so an alive knocked-down player (flags of at least 4160) makes
those peers reject the whole snapshot. Deploying client and server artifacts together does not
update already-open browsers, so peers must reload onto the same client version. Chained explosions
are limited by the immunity window rather than diminishing returns.

The coordinator grows to 513 physical / 496 code lines with a 110-line constructor. This extends
the composition exception in [ADR 0010](0010-player-state-ownership.md) to the new knockdown
gate and forwarding methods; no movement, damage or timer calculation moves into the facade, and
no additional state owner is introduced. `pnpm review:structure` stays advisory and keeps the
remaining warnings visible.

## Evidence

Unit tests cover the timer's duration, get-up window, retrigger rejection, expiry, immunity and
reset; blast ordering, lethal and allied blast guards; snapshot bit encode/decode and validator
acceptance; and replication through `NetworkSync`. Typecheck, lint, architecture checks and the
unit/integration suites pass. Camera feel and the remote downed pose remain manual browser checks.

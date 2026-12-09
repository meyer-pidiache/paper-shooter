export const MAX_MOVABLE_PROP_ANGULAR_VELOCITY = 100;

export function clampMovableAngularVelocityComponent(value: number) {
  return Math.max(
    -MAX_MOVABLE_PROP_ANGULAR_VELOCITY,
    Math.min(MAX_MOVABLE_PROP_ANGULAR_VELOCITY, value),
  );
}

export function clampMovableAngularVelocity(velocity: { x: number; y: number; z: number }) {
  velocity.x = clampMovableAngularVelocityComponent(velocity.x);
  velocity.y = clampMovableAngularVelocityComponent(velocity.y);
  velocity.z = clampMovableAngularVelocityComponent(velocity.z);
}

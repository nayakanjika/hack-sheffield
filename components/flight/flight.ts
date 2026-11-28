// Flight sim maths for the warehouse. No gravity and no momentum: the camera moves only while a key
// is held and stops the moment it's released. Pure (no three.js), so vitest checks it without WebGL.

export type FlightKey = "forward" | "back" | "left" | "right" | "turnLeft" | "turnRight" | "lookUp" | "lookDown";
export type Vec3 = [number, number, number];

/** Where the camera is and which way it faces. yaw 0 looks along -z, positive yaw turns left; positive pitch looks up. */
export interface Pose { x: number; y: number; z: number; yaw: number; pitch: number }
export interface Bounds { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }
/** move in world units per second, turn in radians per second. */
export interface Speeds { move: number; turn: number }

/** KeyboardEvent.code → what it does (codes, so WASD sits in the same place on any keyboard layout). */
export const KEY_CODES: Record<string, FlightKey> = {
  KeyW: "forward",
  KeyS: "back",
  KeyA: "left",
  KeyD: "right",
  ArrowLeft: "turnLeft",
  ArrowRight: "turnRight",
  ArrowUp: "lookUp",
  ArrowDown: "lookDown",
};

/** Looking straight up or down would flip the view over, so stop just short. */
export const MAX_PITCH = (85 * Math.PI) / 180;
/** Longest step in seconds, so coming back to a hidden tab doesn't jump the camera. */
export const MAX_STEP = 0.1;
/** A wider lens than the warehouse's near-isometric 22°, so flying between shelves doesn't feel like a tunnel. */
export const FLIGHT_FOV = 60;
/** How far outside the floor you can fly. */
const MARGIN = 20;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** The unit vector the camera looks along. */
export function lookDirection(yaw: number, pitch: number): Vec3 {
  return [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
}

/** One frame of flight: turn, then move along the new heading. W flies where you look (so looking up climbs). */
export function stepFlight(pose: Pose, keys: ReadonlySet<FlightKey>, dt: number, bounds: Bounds, speeds: Speeds): Pose {
  const t = clamp(dt, 0, MAX_STEP);
  const axis = (plus: FlightKey, minus: FlightKey) => (keys.has(plus) ? 1 : 0) - (keys.has(minus) ? 1 : 0);

  const yaw = pose.yaw + axis("turnLeft", "turnRight") * speeds.turn * t;
  const pitch = clamp(pose.pitch + axis("lookUp", "lookDown") * speeds.turn * t, -MAX_PITCH, MAX_PITCH);

  const ahead = axis("forward", "back");
  const side = axis("right", "left");
  const [fx, fy, fz] = lookDirection(yaw, pitch);
  const [rx, rz] = [Math.cos(yaw), -Math.sin(yaw)];
  let [dx, dy, dz] = [fx * ahead + rx * side, fy * ahead, fz * ahead + rz * side];
  // Holding W and D together isn't faster than W alone.
  const length = Math.hypot(dx, dy, dz);
  if (length > 0) [dx, dy, dz] = [dx / length, dy / length, dz / length];
  const step = speeds.move * t;

  return {
    x: clamp(pose.x + dx * step, bounds.minX, bounds.maxX),
    y: clamp(pose.y + dy * step, bounds.minY, bounds.maxY),
    z: clamp(pose.z + dz * step, bounds.minZ, bounds.maxZ),
    yaw,
    pitch,
  };
}

/** The floor is a square centred on the origin; you can fly a little past its edges, above it, up to `ceiling`. */
export function warehouseBounds(floor: number, ceiling: number): Bounds {
  const half = floor / 2 + MARGIN;
  return { minX: -half, maxX: half, minY: 1, maxY: ceiling, minZ: -half, maxZ: half };
}

/** Flying speed: crossing the floor takes about five seconds, however big the warehouse is. */
export function flightSpeeds(floor: number): Speeds {
  return { move: Math.max(12, floor / 5), turn: Math.PI / 2 };
}

/** Take off just outside the front corner, above the shelves, looking at the middle (the same side as the normal view). */
export function startPose(floor: number, shelfHeight: number): Pose {
  const corner = floor / 2 + 6;
  return { x: corner, y: shelfHeight + 4, z: corner, yaw: Math.PI / 4, pitch: (-15 * Math.PI) / 180 };
}

/**
 * The point the orbit camera should circle after landing: straight ahead, and a little below eye level, because
 * the orbit controls won't let the camera sit level with (or under) what it circles.
 */
export function orbitTarget(pose: Pose, distance = 20): Vec3 {
  const pitch = Math.min(pose.pitch, (-10 * Math.PI) / 180);
  const [dx, dy, dz] = lookDirection(pose.yaw, pitch);
  return [pose.x + dx * distance, pose.y + dy * distance, pose.z + dz * distance];
}

/**
 * Where the orbit camera lands when flying stops. The warehouse's lens is narrower than the flight lens, so the
 * camera backs away from the target until things look the same size as they did in flight (no zoom jump).
 */
export function landingShot(pose: Pose, flightFov: number, orbitFov: number): { camera: Vec3; target: Vec3 } {
  const target = orbitTarget(pose);
  const k = Math.tan((flightFov * Math.PI) / 360) / Math.tan((orbitFov * Math.PI) / 360);
  return {
    camera: [target[0] + (pose.x - target[0]) * k, target[1] + (pose.y - target[1]) * k, target[2] + (pose.z - target[2]) * k],
    target,
  };
}

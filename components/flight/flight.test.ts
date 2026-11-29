import { describe, expect, it } from "vitest";
import {
  type FlightKey, landingShot, lookDirection, MAX_PITCH, orbitTarget, type Pose, startPose, stepFlight, warehouseBounds,
} from "./flight";

const bounds = warehouseBounds(100, 40);
const speeds = { move: 10, turn: Math.PI / 2 };
const still: Pose = { x: 0, y: 5, z: 0, yaw: 0, pitch: 0 };
const fly = (keys: FlightKey[], dt = 1, pose = still) => stepFlight(pose, new Set(keys), dt / 10, bounds, speeds);
const near = (a: Pose, b: Partial<Pose>) => {
  for (const [k, v] of Object.entries(b)) expect(a[k as keyof Pose]).toBeCloseTo(v as number, 6);
};

describe("stepFlight", () => {
  it("doesn't move without keys: no gravity, no drifting", () => {
    expect(fly([])).toEqual(still);
    let pose = fly(["forward"]);
    const afterRelease = fly([], 1, pose);
    expect(afterRelease).toEqual(pose);
    pose = fly([], 1, afterRelease);
    expect(pose).toEqual(afterRelease);
  });

  it("W and S fly forwards and backwards along the view (-z at yaw 0)", () => {
    near(fly(["forward"]), { x: 0, y: 5, z: -1 });
    near(fly(["back"]), { x: 0, y: 5, z: 1 });
    near(fly(["forward", "back"]), { x: 0, y: 5, z: 0 });
  });

  it("A and D slide left and right without turning", () => {
    near(fly(["left"]), { x: -1, z: 0, yaw: 0 });
    near(fly(["right"]), { x: 1, z: 0, yaw: 0 });
  });

  it("holding two directions isn't faster than one", () => {
    const p = fly(["forward", "right"]);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(1, 6);
  });

  it("W follows the view up and down, so looking up climbs", () => {
    const up = fly(["forward"], 1, { ...still, pitch: Math.PI / 6 });
    near(up, { y: 5.5, z: -Math.cos(Math.PI / 6) });
  });

  it("left and right arrows turn; W then flies the new way", () => {
    near(fly(["turnLeft"]), { yaw: Math.PI / 20, x: 0, z: 0 });
    near(fly(["turnRight"]), { yaw: -Math.PI / 20 });
    const turned = fly(["forward"], 1, { ...still, yaw: Math.PI / 2 });
    near(turned, { x: -1, z: 0 });
  });

  it("up and down arrows tilt the view, stopping at ±85°", () => {
    near(fly(["lookUp"]), { pitch: Math.PI / 20 });
    near(fly(["lookDown"]), { pitch: -Math.PI / 20 });
    let pose = still;
    for (let i = 0; i < 100; i++) pose = fly(["lookUp"], 1, pose);
    expect(pose.pitch).toBeCloseTo(MAX_PITCH, 9);
    for (let i = 0; i < 100; i++) pose = fly(["lookDown"], 1, pose);
    expect(pose.pitch).toBeCloseTo(-MAX_PITCH, 9);
  });

  it("twice the time goes twice as far, but a long pause is capped", () => {
    expect(fly(["forward"], 0.5).z).toBeCloseTo(-0.5, 6);
    expect(fly(["forward"], 1).z).toBeCloseTo(-1, 6);
    expect(stepFlight(still, new Set(["forward"]), 5, bounds, speeds).z).toBeCloseTo(-1, 6);
    expect(stepFlight(still, new Set(["forward"]), -1, bounds, speeds)).toEqual(still);
  });

  it("stays above the floor, under the ceiling and near the warehouse", () => {
    let pose: Pose = { ...still, pitch: -MAX_PITCH };
    for (let i = 0; i < 200; i++) pose = fly(["forward"], 1, pose);
    expect(pose.y).toBe(bounds.minY);
    pose = { ...still, pitch: MAX_PITCH };
    for (let i = 0; i < 1000; i++) pose = fly(["forward"], 1, pose);
    expect(pose.y).toBe(bounds.maxY);
    pose = still;
    for (let i = 0; i < 1000; i++) pose = fly(["left"], 1, pose);
    expect(pose.x).toBe(bounds.minX);
    expect(bounds.minX).toBe(-70);
  });
});

describe("start and landing", () => {
  it("takes off inside the bounds, looking towards the middle", () => {
    const pose = startPose(100, 20);
    expect(pose.x).toBeLessThanOrEqual(bounds.maxX);
    expect(pose.y).toBe(24);
    const [dx, , dz] = lookDirection(pose.yaw, pose.pitch);
    expect(dx).toBeLessThan(0);
    expect(dz).toBeCloseTo(dx, 9);
  });

  it("lands with the orbit target ahead and below eye level", () => {
    const level: Pose = { ...still, yaw: 0, pitch: 0 };
    const [x, y, z] = orbitTarget(level);
    expect(x).toBeCloseTo(0, 9);
    expect(z).toBeLessThan(-19);
    expect(y).toBeLessThan(level.y);
    const [, yDown] = orbitTarget({ ...level, pitch: -0.5 });
    expect(yDown).toBeCloseTo(5 + Math.sin(-0.5) * 20, 9);
  });

  it("backs the camera away from the target to make up for the narrower lens", () => {
    const pose: Pose = { ...still, pitch: -0.3 };
    const same = landingShot(pose, 60, 60);
    expect(same.camera.map((v) => +v.toFixed(9))).toEqual([pose.x, pose.y, pose.z]);
    const { camera, target } = landingShot(pose, 60, 22);
    const k = Math.tan(Math.PI / 6) / Math.tan((11 * Math.PI) / 180);
    expect(Math.hypot(camera[0] - target[0], camera[1] - target[1], camera[2] - target[2])).toBeCloseTo(20 * k, 6);
    expect(camera[2]).toBeGreaterThan(pose.z); // further back along the view
  });
});

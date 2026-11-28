"use client";

// Flies the warehouse camera with the keyboard: WASD to move, arrow keys to look, Esc to stop.
// Goes inside the <Canvas> in place of OrbitControls. Nothing here is stored: it's view only.

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type * as THREE from "three";
import {
  FLIGHT_FOV, flightSpeeds, type FlightKey, KEY_CODES, landingShot, type Pose, startPose, stepFlight, warehouseBounds,
} from "./flight";

function typingIn(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

export default function FlyControls({
  floor,
  shelfHeight,
  poseRef,
  onStop,
}: {
  /** Side of the square warehouse floor (centred on the origin). */
  floor: number;
  /** Top of the shelves: take-off is just above them, and the ceiling is three times higher. */
  shelfHeight: number;
  /** Holds the current pose, so the warehouse can land the orbit camera where flying stopped (with `landingShot`). */
  poseRef: { current: Pose | null };
  /** Esc pressed. */
  onStop: () => void;
}) {
  const get = useThree((s) => s.get);
  const keys = useRef(new Set<FlightKey>());

  useEffect(() => {
    const held = keys.current;
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typingIn(e.target)) return;
      if (e.code === "Escape") {
        e.preventDefault();
        onStop();
        return;
      }
      const key = KEY_CODES[e.code];
      if (!key) return;
      e.preventDefault(); // arrow keys would otherwise scroll the page
      held.add(key);
    };
    const up = (e: KeyboardEvent) => {
      const key = KEY_CODES[e.code];
      if (key) held.delete(key);
    };
    // A key released while the window was in the background never sends keyup: let go of everything.
    const release = () => held.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", release);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", release);
      held.clear();
    };
  }, [onStop]);

  // Take off once (a warehouse that grows mid-flight only moves the bounds). On landing, put the old lens back
  // and step back to the same landingShot the warehouse hands its orbit camera, so the view doesn't jump.
  useEffect(() => {
    const camera = get().camera as THREE.PerspectiveCamera;
    const fov = camera.fov;
    poseRef.current = startPose(floor, shelfHeight);
    camera.fov = FLIGHT_FOV;
    camera.updateProjectionMatrix();
    return () => {
      const pose = poseRef.current;
      if (pose) {
        const land = landingShot(pose, FLIGHT_FOV, fov);
        camera.position.set(...land.camera);
        camera.lookAt(...land.target);
      }
      poseRef.current = null;
      camera.fov = fov;
      camera.updateProjectionMatrix();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [get]);

  useFrame(({ camera }, delta) => {
    const pose = poseRef.current;
    if (!pose) return;
    const next = stepFlight(pose, keys.current, delta, warehouseBounds(floor, shelfHeight * 3), flightSpeeds(floor));
    poseRef.current = next;
    camera.position.set(next.x, next.y, next.z);
    camera.rotation.set(next.pitch, next.yaw, 0, "YXZ");
  });

  return null;
}

"use client";

// Finds the cube under the flight crosshair (the middle of the screen), within AIM_RANGE. Goes inside the <Canvas>
// while flying. It casts against CubeField's invisible pick boxes only, so shelves don't block the aim.

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PICK_NAME } from "../wall/CubeField";
import { AIM_RANGE } from "./moveHistory";

const CENTRE = new THREE.Vector2(0, 0);

export default function Aim({ onAim }: {
  /** The aimed cube's index in CubeField's `slots` (its pick instance), or null when nothing is in range. */
  onAim: (index: number | null) => void;
}) {
  const raycaster = useMemo(() => {
    const r = new THREE.Raycaster();
    r.far = AIM_RANGE;
    return r;
  }, []);
  const pick = useRef<THREE.Object3D | null>(null);
  const last = useRef<number | null>(null);

  useFrame(({ camera, scene }) => {
    if (!pick.current?.parent) pick.current = scene.getObjectByName(PICK_NAME) ?? null;
    let hit: number | null = null;
    if (pick.current) {
      raycaster.setFromCamera(CENTRE, camera);
      hit = raycaster.intersectObject(pick.current, false)[0]?.instanceId ?? null;
    }
    if (hit !== last.current) {
      last.current = hit;
      onAim(hit);
    }
  });

  useEffect(() => () => onAim(null), [onAim]);
  return null;
}

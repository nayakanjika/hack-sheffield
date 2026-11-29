"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import type { CubeSlot } from "./layout";
import { applyMove, CUBIES, parseMove, solvedState, splitMoves, STICKERS_PER_CUBE, type CubeState } from "./cubeState";
import { theme } from "./theme";

export const STEP = 0.06;
export const CHANGE_STEP = 0.3;
const NEW_STEP = 0.12;

// Colours for Chris's cube roles. Any role not listed here gets a spare colour.
const KNOWN_ROLES: Record<string, string> = {
  header: "#185FA5", status: "#1D9E75", data: "#888780", checksum: "#D4537E",
};
const SPARE_COLOURS = ["#BA7517", "#534AB7", "#D85A30", "#5F5E5A", "#97C459"];
const spareFor = new Map<string, string>();

export function roleColour(role: string) {
  const known = KNOWN_ROLES[role];
  if (known) return known;
  let picked = spareFor.get(role);
  if (!picked) {
    picked = SPARE_COLOURS[spareFor.size % SPARE_COLOURS.length];
    spareFor.set(role, picked);
  }
  return picked;
}

const BLOCKS = CUBIES.length;

const BODY_GEOMETRY = new THREE.BoxGeometry(0.94, 0.94, 0.94);
const STICKER_GEOMETRY = new THREE.BoxGeometry(0.8, 0.8, 0.04);
const PICK_GEOMETRY = new THREE.BoxGeometry(1, 1, 1);
const PLATE_GEOMETRY = new THREE.BoxGeometry(1.24, 0.05, 1.24);
const SHELL_GEOMETRY = new THREE.BoxGeometry(1.1, 1.1, 1.1);

const BODY_MATERIAL = new THREE.MeshStandardMaterial({ color: "#1F1E1C", roughness: 0.7 });
const STICKER_MATERIAL = new THREE.MeshStandardMaterial({ color: "#FFFFFF", roughness: 0.45 });
const PICK_MATERIAL = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
/** Name of the invisible pick boxes, so the flight crosshair can aim at cubes (components/flight/Aim.tsx). */
export const PICK_NAME = "cube-pick";
const PLATE_MATERIAL = new THREE.MeshBasicMaterial({ color: "#FFFFFF" });
const SHELL_MATERIAL = new THREE.MeshBasicMaterial({
  color: "#FFFFFF", transparent: true, opacity: 0.5, depthWrite: false,
});

const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const NO_ROTATION = new THREE.Quaternion();
const ONE = new THREE.Vector3(1, 1, 1);
const vec = new THREE.Vector3();
const scaleVec = new THREE.Vector3();
const cubeMatrix = new THREE.Matrix4();
const layerMatrix = new THREE.Matrix4();
const blockMatrix = new THREE.Matrix4();
const worldMatrix = new THREE.Matrix4();
const stickerMatrix = new THREE.Matrix4();
const colour = new THREE.Color();

type StartRef = { current: number | null };

const progress = (t: number, start: number, duration: number) => Math.min(1, Math.max(0, (t - start) / duration));
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const approach = (from: number, to: number, k: number) => (Math.abs(to - from) < 0.001 ? to : from + (to - from) * k);

interface Plan { base: string[]; extra: string[]; all: string[]; drop: number; scramble: number; delay: number }
interface Anim {
  state: CubeState; applied: string[];
  x: number; y: number; z: number; size: number;
  born: number | null; // set for cubes that appear after the warehouse has loaded
  last: number[];
}

// Bring a cube's blocks up to `step` moves, starting again from solved if the moves have changed.
function catchUp(anim: Anim, all: string[], step: number) {
  const done = anim.applied;
  let same = done.length <= step;
  for (let j = 0; same && j < done.length; j++) if (done[j] !== all[j]) same = false;
  if (!same) {
    anim.state = solvedState();
    anim.applied = [];
  }
  while (anim.applied.length < step) {
    const move = all[anim.applied.length];
    applyMove(anim.state, move);
    anim.applied.push(move);
  }
}

export default function CubeField({
  slots, moves, extra, drops, scrambles, delays, startRef, changeRef,
  showRole, unsynced, reduceMotion, highlightId, hoverId, pendingNodes,
  onHover, onSelect, onFocus, onBorn, pickable,
}: {
  slots: CubeSlot[];
  moves: Record<number, string>;
  extra: Record<number, string>;
  drops: Map<number, number>;
  scrambles: Map<number, number>;
  delays: Map<number, number>;
  startRef: StartRef;
  changeRef: StartRef;
  showRole: boolean;
  unsynced: Record<number, boolean>;
  reduceMotion: boolean;
  highlightId: number | null;
  hoverId: number | null;
  pendingNodes: Set<number>;
  onHover: (nodeId: number | null) => void;
  onSelect: (nodeId: number) => void;
  onFocus?: (nodeId: number) => void;
  onBorn?: (nodeId: number) => void;
  pickable: boolean;
}) {
  const n = slots.length;
  const bodyRef = useRef<THREE.InstancedMesh>(null);
  const stickerRef = useRef<THREE.InstancedMesh>(null);
  const pickRef = useRef<THREE.InstancedMesh>(null);
  const plateRef = useRef<THREE.InstancedMesh>(null);
  const shellRef = useRef<THREE.InstancedMesh>(null);
  const anims = useRef(new Map<number, Anim>());
  const force = useRef(true);
  const ready = useRef(false);
  const hoverRef = useRef<number | null>(null);

  const plans = useMemo<Plan[]>(
    () =>
      slots.map((s) => {
        const base = splitMoves(moves[s.position] ?? "");
        const extraList = splitMoves(extra[s.position] ?? "");
        return {
          base,
          extra: extraList,
          all: [...base, ...extraList],
          drop: drops.get(s.position) ?? 0,
          scramble: scrambles.get(s.position) ?? 0,
          delay: delays.get(s.position) ?? 0,
        };
      }),
    [slots, moves, extra, drops, scrambles, delays],
  );

  useLayoutEffect(() => {
    const stickers = stickerRef.current;
    if (!stickers) return;
    for (let i = 0; i < n; i++) {
      for (const block of CUBIES) {
        for (const s of block.stickers) stickers.setColorAt(i * STICKERS_PER_CUBE + s.index, colour.set(s.colour));
      }
    }
    if (stickers.instanceColor) stickers.instanceColor.needsUpdate = true;
  }, [n]);

  // Tiles under cubes: role colours in Backend view, otherwise selected / hovered / changed letters.
  useLayoutEffect(() => {
    const plates = plateRef.current;
    if (!plates) return;
    slots.forEach((s, i) => {
      const c = showRole
        ? roleColour(String(s.role))
        : s.nodeId === highlightId ? theme.highlight.active
        : s.nodeId === hoverId ? theme.highlight.hover
        : theme.highlight.pending;
      plates.setColorAt(i, colour.set(c));
    });
    if (plates.instanceColor) plates.instanceColor.needsUpdate = true;
  }, [slots, showRole, highlightId, hoverId, pendingNodes]);

  useLayoutEffect(() => {
    force.current = true;
  }, [plans, showRole, unsynced, highlightId, hoverId, pendingNodes]);

  useFrame((state, delta) => {
    const bodies = bodyRef.current;
    const stickers = stickerRef.current;
    const pick = pickRef.current;
    const plates = plateRef.current;
    const shells = shellRef.current;
    if (!bodies || !stickers || !pick || !plates || !shells) return;

    const elapsed = state.clock.elapsedTime;
    const t = startRef.current === null ? Infinity : elapsed - startRef.current;
    const k = reduceMotion ? 1 : 1 - Math.exp(-delta * 6);
    const forced = force.current;
    force.current = false;
    let changed = false;
    let bornCount = 0;
    let bornNode: number | null = null;

    slots.forEach((slot, i) => {
      const plan = plans[i];
      let anim = anims.current.get(slot.position);
      if (!anim) {
        const born = ready.current ? elapsed + bornCount++ * 0.03 : null;
        if (born !== null && bornNode === null) bornNode = slot.nodeId;
        anim = { state: solvedState(), applied: [], x: slot.x, y: slot.y, z: slot.z, size: slot.size, born, last: [] };
        anims.current.set(slot.position, anim);
      }

      // New cubes run on their own clock, unless the full load-in is replayed after they arrived.
      const ownClock = anim.born !== null && (startRef.current === null || startRef.current < anim.born);
      let d: number;
      let total: number;
      if (ownClock) {
        const tb = elapsed - (anim.born as number);
        d = ease(progress(tb, 0, 0.4));
        total = Math.min(plan.base.length, Math.max(0, (tb - 0.7) / NEW_STEP));
      } else {
        d = ease(progress(t, plan.drop, 0.3));
        total = Math.min(plan.base.length, Math.max(0, (t - plan.scramble) / STEP));
      }
      if (total >= plan.base.length && plan.extra.length && changeRef.current !== null) {
        total += Math.min(plan.extra.length, Math.max(0, (elapsed - changeRef.current - plan.delay) / CHANGE_STEP));
      }
      let step = Math.floor(total);
      let frac = reduceMotion ? 0 : total - step;
      if (step >= plan.all.length) {
        step = plan.all.length;
        frac = 0;
      }
      catchUp(anim, plan.all, step);

      anim.x = approach(anim.x, slot.x, k);
      anim.y = approach(anim.y, slot.y, k);
      anim.z = approach(anim.z, slot.z, k);
      anim.size = approach(anim.size, slot.size, k);
      const shown = Math.max(d, 0.001);
      const y = anim.y + 6 * (1 - d);

      const last = anim.last;
      if (
        !forced && last[0] === step && last[1] === frac && last[2] === anim.x &&
        last[3] === y && last[4] === anim.z && last[5] === shown && last[6] === anim.size
      ) return;
      anim.last = [step, frac, anim.x, y, anim.z, shown, anim.size];
      changed = true;

      // The whole cube, then each block (turning the moving layer part-way), then its stickers.
      cubeMatrix.compose(vec.set(anim.x, y, anim.z), NO_ROTATION, scaleVec.setScalar((anim.size / 3) * shown));
      const turn = frac > 0 ? parseMove(plan.all[step]) : null;
      if (turn) layerMatrix.makeRotationAxis(AXES[turn.axis], turn.quarters * (Math.PI / 2) * ease(frac));
      const { pos, quat } = anim.state;
      for (let b = 0; b < BLOCKS; b++) {
        const o = b * 3;
        blockMatrix.compose(vec.set(pos[o], pos[o + 1], pos[o + 2]), quat[b], ONE);
        worldMatrix.copy(cubeMatrix);
        if (turn && pos[o + turn.axis] === turn.layer) worldMatrix.multiply(layerMatrix);
        worldMatrix.multiply(blockMatrix);
        bodies.setMatrixAt(i * BLOCKS + b, worldMatrix);
        for (const s of CUBIES[b].stickers) {
          stickers.setMatrixAt(i * STICKERS_PER_CUBE + s.index, stickerMatrix.multiplyMatrices(worldMatrix, s.local));
        }
      }

      const full = anim.size * shown;
      const lit = showRole || slot.nodeId === highlightId || slot.nodeId === hoverId || pendingNodes.has(slot.nodeId);
      pick.setMatrixAt(i, worldMatrix.compose(vec.set(anim.x, y, anim.z), NO_ROTATION, scaleVec.setScalar(full)));
      plates.setMatrixAt(i, worldMatrix.compose(vec.set(anim.x, y - 0.47 * full, anim.z), NO_ROTATION, scaleVec.setScalar(lit ? full : 0.0001)));
      const misty = showRole && unsynced[slot.position];
      shells.setMatrixAt(i, worldMatrix.compose(vec.set(anim.x, y, anim.z), NO_ROTATION, scaleVec.setScalar(misty ? full : 0.0001)));
    });

    ready.current = true;
    if (changed) {
      for (const mesh of [bodies, stickers, pick, plates, shells]) mesh.instanceMatrix.needsUpdate = true;
      pick.boundingSphere = null;
      pick.boundingBox = null;
    }
    if (bornNode !== null) onBorn?.(bornNode);
  });

  const nodeAt = (instanceId: number | undefined) =>
    instanceId === undefined ? undefined : slots[instanceId]?.nodeId;

  const pickHandlers = pickable
    ? {
        onPointerMove: (e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          const id = nodeAt(e.instanceId) ?? null;
          if (id !== hoverRef.current) {
            hoverRef.current = id;
            onHover(id);
          }
        },
        onPointerOut: () => {
          hoverRef.current = null;
          onHover(null);
        },
        onClick: (e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          const id = nodeAt(e.instanceId);
          if (id !== undefined) onSelect(id);
        },
        onDoubleClick: (e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          const id = nodeAt(e.instanceId);
          if (id !== undefined) onFocus?.(id);
        },
      }
    : {};

  return (
    <group>
      <instancedMesh ref={bodyRef} args={[BODY_GEOMETRY, BODY_MATERIAL, n * BLOCKS]} frustumCulled={false} />
      <instancedMesh ref={stickerRef} args={[STICKER_GEOMETRY, STICKER_MATERIAL, n * STICKERS_PER_CUBE]} frustumCulled={false} />
      <instancedMesh ref={pickRef} name={PICK_NAME} args={[PICK_GEOMETRY, PICK_MATERIAL, n]} frustumCulled={false} {...pickHandlers} />
      <instancedMesh ref={plateRef} args={[PLATE_GEOMETRY, PLATE_MATERIAL, n]} frustumCulled={false} />
      <instancedMesh
        ref={shellRef}
        args={[SHELL_GEOMETRY, SHELL_MATERIAL, n]}
        frustumCulled={false}
        visible={showRole}
        renderOrder={5}
      />
    </group>
  );
}
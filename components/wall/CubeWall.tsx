"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { TreeNode, View } from "./types";
import {
  BAY_D, BAY_W, computeLayout, FRAME_H, LEVEL_H, MAX_STACK, PITCH, SHELF_BASE,
  type Bay, type CubeSlot, type Section, type WarehouseLayout,
} from "./layout";
import { splitMoves } from "./cubeState";
import CubeField, { CHANGE_STEP, roleColour, STEP } from "./CubeField";
import { theme } from "./theme";
import Link from "next/link";
import FlyControls from "../flight/FlyControls";
import FlightHud from "../flight/FlightHud";
import Aim from "../flight/Aim";
import Crosshair from "../flight/Crosshair";
import CubeInfo from "../flight/CubeInfo";
import { FLIGHT_FOV, landingShot, type Pose } from "../flight/flight";

const VIEWS: { id: View; label: string }[] = [
  { id: "user", label: "User" },
  { id: "backend", label: "Backend" },
  { id: "outsider", label: "Outsider" },
];

const NO_EXTRA: Record<number, string> = {};
const NO_FLAGS: Record<number, boolean> = {};
const SR_ONLY: CSSProperties = {
  position: "absolute", width: 1, height: 1, padding: 0, margin: -1,
  overflow: "hidden", clip: "rect(0, 0, 0, 0)", whiteSpace: "nowrap", border: 0,
};
const CARD: CSSProperties = {
  background: theme.card, border: `1px solid ${theme.cardBorder}`, borderRadius: 8, padding: "10px 14px",
  fontFamily: theme.font, fontSize: 14, color: theme.text, boxShadow: "0 2px 8px rgba(0, 0, 0, 0.12)",
};
const BAR_BUTTON: CSSProperties = {
  borderRadius: 4, padding: "6px 12px", fontFamily: theme.font, fontSize: 13, fontWeight: 600, cursor: "pointer",
};
const FOCUS_CSS = `.cw-focus:focus-visible { outline: 2px solid ${theme.focus}; outline-offset: 2px; }`;

const PLANK_MATS = theme.plank.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }));
const UPRIGHT_MAT = new THREE.MeshStandardMaterial({ color: theme.shelf.upright, roughness: 0.6 });
const BEAM_MAT = new THREE.MeshStandardMaterial({ color: theme.shelf.beam, roughness: 0.6 });
const DECK_MAT = new THREE.MeshStandardMaterial({ color: theme.shelf.deck, roughness: 0.8 });

// How long each part of the load-in takes, however many letters there are.
const ZONES_TIME = 1.5;
const PLACE_TIME = 3;
const ENCRYPT_SPREAD = 2;

type Vec3 = [number, number, number];
type Shot = { target: Vec3; camera: Vec3 };

// A near-isometric camera, like the reference image.
const FOV = 22;
const AZIMUTH = Math.PI / 4;
const ELEVATION = (35 * Math.PI) / 180;
const DIR: Vec3 = [
  Math.cos(ELEVATION) * Math.sin(AZIMUTH),
  Math.sin(ELEVATION),
  Math.cos(ELEVATION) * Math.cos(AZIMUTH),
];
const shotAt = (target: Vec3, distance: number): Shot => ({
  target,
  camera: [target[0] + DIR[0] * distance, target[1] + DIR[1] * distance, target[2] + DIR[2] * distance],
});

function homeShot(floor: number, aspect: number): Shot {
  const vHalf = (FOV / 2) * (Math.PI / 180);
  const hHalf = Math.atan(Math.tan(vHalf) * aspect);
  const halfW = floor * Math.SQRT1_2 + 2;
  const halfH = floor * Math.SQRT1_2 * Math.sin(ELEVATION) + (FRAME_H + 3) * Math.cos(ELEVATION) + 3;
  const d = Math.max(halfW / Math.tan(hHalf), halfH / Math.tan(vHalf)) * 1.06;
  return shotAt([0, 1, 0], d);
}

type StartRef = { current: number | null };

const progress = (t: number, start: number, duration: number) => Math.min(1, Math.max(0, (t - start) / duration));
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const timeNow = (startRef: StartRef, elapsed: number) => (startRef.current === null ? Infinity : elapsed - startRef.current);

// Groups a letter's cubes by Chris's role, e.g. "header 12 · data 13–24 · checksum 25".
function roleSummary(slots: CubeSlot[]) {
  const groups = new Map<string, number[]>();
  for (const s of slots) {
    const role = String(s.role);
    const list = groups.get(role) ?? [];
    list.push(s.position);
    groups.set(role, list);
  }
  return Array.from(groups)
    .map(([role, list]) => `${role} ${list.length > 1 ? `${list[0]}–${list[list.length - 1]}` : list[0]}`)
    .join(" · ");
}

interface FileInfo { node: TreeNode; folderName: string }
interface Info { title: string; detail: string; note?: string }

function indexFiles(tree: TreeNode): Map<number, FileInfo> {
  const files = new Map<number, FileInfo>();
  const walk = (node: TreeNode, folderName: string) => {
    for (const child of node.children) {
      if (child.kind === "file") files.set(child.id, { node: child, folderName });
      else walk(child, child.name);
    }
  };
  walk(tree, tree.name);
  return files;
}

function describe({ node, folderName }: FileInfo): Info {
  const deadline = node.record?.deadline;
  const due = deadline
    ? `due ${new Date(deadline).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}`
    : "no deadline";
  const count = (node.record?.flags ?? []).length;
  const warnings = count ? ` · ${count} red flag${count > 1 ? "s" : ""}` : "";
  return { title: `${folderName} › ${node.name}`, detail: `${node.ownCubes} cubes · ${due}${warnings}` };
}

function describeBackend({ node, folderName }: FileInfo, slots: CubeSlot[], unsynced: Record<number, boolean>): Info {
  if (!slots.length) return { title: `Node #${node.id}`, detail: "No cubes yet" };
  const waiting = slots.filter((s) => unsynced[s.position]).length;
  const chain = waiting ? `${waiting} cube${waiting > 1 ? "s" : ""} not on Solana yet` : "All cubes on Solana";
  return {
    title: `Node #${node.id} · positions ${slots[0].position}–${slots[slots.length - 1].position}`,
    detail: roleSummary(slots),
    note: `${chain} · decoded on this device as ${folderName} › ${node.name}`,
  };
}

interface Timeline {
  section: Map<number, number>;
  shelf: Map<number, number>;
  drop: Map<number, number>;
  scramble: Map<number, number>;
  placingFrom: number;
  encryptFrom: number;
  end: number;
}

function buildTimeline(sections: Section[], cubes: CubeSlot[], moves: Record<number, string>): Timeline {
  const n = sections.length;
  const section = new Map<number, number>();
  const sectionStep = n ? ZONES_TIME / n : 0;
  sections.forEach((s, i) => section.set(s.id, i * sectionStep));
  const placingFrom = ZONES_TIME + 0.5;

  const bySection = new Map<number, CubeSlot[]>();
  for (const c of cubes) {
    const list = bySection.get(c.sectionId) ?? [];
    list.push(c);
    bySection.set(c.sectionId, list);
  }

  const shelf = new Map<number, number>();
  const drop = new Map<number, number>();
  const shelfStep = n ? PLACE_TIME / n : 0;
  sections.forEach((s, j) => {
    const start = placingFrom + j * shelfStep;
    shelf.set(s.id, start);
    const list = bySection.get(s.id) ?? [];
    const cubeStep = list.length ? Math.min(0.05, 0.8 / list.length) : 0;
    list.forEach((c, k) => drop.set(c.position, start + 0.4 + k * cubeStep));
  });

  const encryptFrom = placingFrom + PLACE_TIME + 1.2;
  const scramble = new Map<number, number>();
  const encryptStep = n ? ENCRYPT_SPREAD / n : 0;
  let end = encryptFrom;
  sections.forEach((s, j) => {
    const list = bySection.get(s.id) ?? [];
    const cubeStep = list.length ? Math.min(0.04, 0.5 / list.length) : 0;
    list.forEach((c, k) => {
      const start = encryptFrom + j * encryptStep + k * cubeStep;
      scramble.set(c.position, start);
      end = Math.max(end, start + splitMoves(moves[c.position] ?? "").length * STEP);
    });
  });

  return { section, shelf, drop, scramble, placingFrom, encryptFrom, end: end + 0.3 };
}

function Director({
  token, startRef, timeline, onPhase,
}: { token: number; startRef: StartRef; timeline: Timeline; onPhase: (phase: string) => void }) {
  const clock = useThree((s) => s.clock);
  const last = useRef("");
  useEffect(() => {
    if (token > 0) {
      startRef.current = clock.elapsedTime;
      last.current = "";
    }
  }, [token, clock, startRef]);
  useFrame((state) => {
    if (startRef.current === null) return;
    const t = state.clock.elapsedTime - startRef.current;
    const phase =
      t < timeline.placingFrom ? "Building sections"
      : t < timeline.encryptFrom ? "Stocking shelves"
      : t < timeline.end ? "Encrypting with moves"
      : "done";
    if (phase !== last.current) {
      last.current = phase;
      onPhase(phase);
    }
  });
  return null;
}

function ChangeDirector({
  token, changeRef, end, onDone,
}: { token: number; changeRef: StartRef; end: number; onDone?: () => void }) {
  const clock = useThree((s) => s.clock);
  const finished = useRef(true);
  useEffect(() => {
    if (token > 0) {
      changeRef.current = clock.elapsedTime;
      finished.current = false;
    }
  }, [token, clock, changeRef]);
  useFrame((state) => {
    if (finished.current || changeRef.current === null) return;
    if (state.clock.elapsedTime - changeRef.current > end) {
      finished.current = true;
      onDone?.();
    }
  });
  return null;
}

// Flies the camera smoothly to a new shot each time `token` goes up.
function CameraRig({ shot, token, reduceMotion }: { shot: Shot; token: number; reduceMotion: boolean }) {
  const camera = useThree((s) => s.camera);
  const clock = useThree((s) => s.clock);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  const flight = useRef<{
    fromCamera: THREE.Vector3; fromTarget: THREE.Vector3;
    toCamera: THREE.Vector3; toTarget: THREE.Vector3; start: number;
  } | null>(null);

  useEffect(() => {
    if (token === 0 || !controls) return;
    flight.current = {
      fromCamera: camera.position.clone(),
      fromTarget: controls.target.clone(),
      toCamera: new THREE.Vector3(...shot.camera),
      toTarget: new THREE.Vector3(...shot.target),
      start: clock.elapsedTime,
    };
  }, [token, shot, controls, camera, clock]);

  useFrame((state) => {
    const f = flight.current;
    if (!f || !controls) return;
    const p = reduceMotion ? 1 : ease(progress(state.clock.elapsedTime, f.start, 1.2));
    camera.position.lerpVectors(f.fromCamera, f.toCamera, p);
    controls.target.lerpVectors(f.fromTarget, f.toTarget, p);
    controls.update();
    if (p >= 1) flight.current = null;
  });
  return null;
}

function tileCanvas() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const t = theme.floorTile;
  g.fillStyle = t.base;
  g.fillRect(0, 0, 256, 256);
  for (let y = 8; y < 256; y += 16) {
    for (let x = 8; x < 256; x += 16) {
      g.fillStyle = t.studShadow;
      g.beginPath();
      g.arc(x + 0.8, y + 0.8, 3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = t.stud;
      g.beginPath();
      g.arc(x, y, 3, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.strokeStyle = t.seam;
  g.lineWidth = 3;
  for (const p of [0, 128]) {
    g.beginPath();
    g.moveTo(p, 0);
    g.lineTo(p, 256);
    g.moveTo(0, p);
    g.lineTo(256, p);
    g.stroke();
  }
  return c;
}

function Floor({ size }: { size: number }) {
  const material = useMemo(() => {
    const map = new THREE.CanvasTexture(tileCanvas());
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(size / 12, size / 12);
    map.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.6, metalness: 0.15 });
  }, [size]);
  useEffect(() => () => {
    material.map?.dispose();
    material.dispose();
  }, [material]);
  return (
    <mesh position={[0, -0.25, 0]} material={material}>
      <boxGeometry args={[size, 0.5, size]} />
    </mesh>
  );
}

// A coloured sign that sits on top of a frame (its position is the bottom-centre).
function Label({ text, colour, position, height }: { text: string; colour: string; position: Vec3; height: number }) {
  const { texture, aspect } = useMemo(() => {
    const canvas = document.createElement("canvas");
    const g = canvas.getContext("2d")!;
    const font = "600 46px system-ui, -apple-system, sans-serif";
    g.font = font;
    const width = Math.ceil(g.measureText(text).width) + 56;
    canvas.width = width;
    canvas.height = 84;
    g.font = font;
    g.fillStyle = colour;
    g.beginPath();
    g.roundRect(0, 0, width, 84, 12);
    g.fill();
    g.fillStyle = "#FFFFFF";
    g.textBaseline = "middle";
    g.fillText(text, 28, 45);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return { texture: map, aspect: width / 84 };
  }, [text, colour]);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <sprite position={position} center={[0.5, 0]} scale={[height * aspect, height, 1]} renderOrder={10}>
      <spriteMaterial map={texture} depthTest={false} transparent />
    </sprite>
  );
}

// A section: oak plank floor, colour-coded frame and its sign.
function SectionView({
  section, text, start, startRef, signHeight,
}: { section: Section; text: string; start: number; startRef: StartRef; signHeight: number }) {
  const body = useRef<THREE.Group>(null);
  const label = useRef<THREE.Group>(null);
  const colour = theme.frames[section.colourIndex % theme.frames.length];
  const w = section.x1 - section.x0;
  const d = section.z1 - section.z0;
  const cx = (section.x0 + section.x1) / 2;
  const cz = (section.z0 + section.z1) / 2;
  const planks = useMemo(() => {
    const count = Math.max(2, Math.floor(d / 1.3));
    return Array.from({ length: count }, (_, p) => ({ z: -d / 2 + (p + 0.5) * (d / count), depth: d / count - 0.1 }));
  }, [d]);
  const corners: [number, number][] = [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]];

  useFrame((state) => {
    const t = timeNow(startRef, state.clock.elapsedTime);
    const e = ease(progress(t, start, 0.5));
    if (body.current) {
      body.current.scale.set(Math.max(e, 0.001), 1, Math.max(e, 0.001));
      body.current.visible = e > 0;
    }
    if (label.current) label.current.visible = t > start + 0.4;
  });

  return (
    <group>
      <group ref={body} position={[cx, 0, cz]}>
        {planks.map((p, i) => (
          <mesh key={i} position={[0, 0.1, p.z]} material={PLANK_MATS[i % PLANK_MATS.length]}>
            <boxGeometry args={[w, 0.2, p.depth]} />
          </mesh>
        ))}
        {corners.map(([px, pz], i) => (
          <mesh key={i} position={[px, FRAME_H / 2, pz]}>
            <boxGeometry args={[0.45, FRAME_H, 0.45]} />
            <meshStandardMaterial color={colour} roughness={0.7} />
          </mesh>
        ))}
        {[-d / 2, d / 2].map((pz) => (
          <mesh key={`x${pz}`} position={[0, FRAME_H, pz]}>
            <boxGeometry args={[w, 0.45, 0.45]} />
            <meshStandardMaterial color={colour} roughness={0.7} />
          </mesh>
        ))}
        {[-w / 2, w / 2].map((px) => (
          <mesh key={`z${px}`} position={[px, FRAME_H, 0]}>
            <boxGeometry args={[0.45, 0.45, d]} />
            <meshStandardMaterial color={colour} roughness={0.7} />
          </mesh>
        ))}
      </group>
      <group ref={label}>
        <Label text={text} colour={colour} position={[cx, FRAME_H + 0.3, section.z1]} height={signHeight} />
      </group>
    </group>
  );
}

// One modular shelving bay: shared uprights, then a deck and two beams per level.
function BayRack({ bay }: { bay: Bay }) {
  const top = SHELF_BASE + MAX_STACK * LEVEL_H + 0.2;
  const postXs = bay.rightPost ? [-BAY_W / 2, BAY_W / 2] : [-BAY_W / 2];
  return (
    <group position={[bay.x, 0, bay.z]}>
      {postXs.flatMap((px) =>
        [-BAY_D / 2, BAY_D / 2].map((pz) => (
          <mesh key={`${px}${pz}`} position={[px, top / 2, pz]} material={UPRIGHT_MAT}>
            <boxGeometry args={[0.3, top, 0.3]} />
          </mesh>
        )),
      )}
      {Array.from({ length: MAX_STACK }, (_, l) => {
        const y = SHELF_BASE + l * LEVEL_H;
        return (
          <group key={l}>
            <mesh position={[0, y, 0]} material={DECK_MAT}>
              <boxGeometry args={[BAY_W, 0.12, BAY_D]} />
            </mesh>
            <mesh position={[0, y - 0.15, BAY_D / 2]} material={BEAM_MAT}>
              <boxGeometry args={[BAY_W, 0.3, 0.22]} />
            </mesh>
            <mesh position={[0, y - 0.15, -BAY_D / 2]} material={BEAM_MAT}>
              <boxGeometry args={[BAY_W, 0.3, 0.22]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function Shelves({ section, start, startRef }: { section: Section; start: number; startRef: StartRef }) {
  const group = useRef<THREE.Group>(null);
  useFrame((state) => {
    const e = ease(progress(timeNow(startRef, state.clock.elapsedTime), start, 0.4));
    if (group.current) {
      group.current.scale.set(1, Math.max(e, 0.001), 1);
      group.current.visible = e > 0;
    }
  });
  return (
    <group ref={group}>
      {section.bays.map((b, i) => (
        <BayRack key={i} bay={b} />
      ))}
    </group>
  );
}

export default function CubeWall({
  tree,
  moves,
  extra = NO_EXTRA,
  unsynced = NO_FLAGS,
  view = "user",
  onViewChange,
  changeToken = 0,
  onChangeDone,
  onOpen,
  highlightId,
  backLink,
}: {
  tree: TreeNode;
  moves: Record<number, string>;
  extra?: Record<number, string>;
  unsynced?: Record<number, boolean>;
  view?: View;
  onViewChange?: (view: View) => void;
  changeToken?: number;
  onChangeDone?: () => void;
  onOpen?: (nodeId: number | null) => void;
  highlightId?: number | null;
  /** A link back into the app (e.g. the Letters page), at the far left of the top bar. */
  backLink?: { href: string; label: string };
}) {
  const outsider = view === "outsider";

  // Deleting keeps the warehouse size; adding, moving or Play load-in repacks it.
  const [repackToken, setRepackToken] = useState(0);
  const previousLayout = useRef<WarehouseLayout | null>(null);
  const lastRepack = useRef(0);
  const layout = useMemo(() => {
    const fresh = repackToken !== lastRepack.current;
    lastRepack.current = repackToken;
    const next = computeLayout(tree, fresh ? undefined : previousLayout.current ?? undefined);
    previousLayout.current = next;
    return next;
  }, [tree, repackToken]);

  const files = useMemo(() => indexFiles(tree), [tree]);
  const timeline = useMemo(() => buildTimeline(layout.sections, layout.cubes, moves), [layout, moves]);
  const reduceMotion = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const home = useMemo(
    () => homeShot(layout.floor, window.innerWidth / Math.max(1, window.innerHeight - theme.topBarHeight)),
    [layout.floor],
  );
  const homeRef = useRef(home);
  const signHeight = Math.max(2.4, layout.floor / 26);

  const nodeSlots = useMemo(() => {
    const map = new Map<number, CubeSlot[]>();
    for (const c of layout.cubes) {
      const list = map.get(c.nodeId) ?? [];
      list.push(c);
      map.set(c.nodeId, list);
    }
    for (const list of map.values()) list.sort((a, b) => a.position - b.position);
    return map;
  }, [layout]);

  const sectionRange = useMemo(() => {
    const map = new Map<number, [number, number]>();
    for (const c of layout.cubes) {
      const r = map.get(c.sectionId);
      map.set(c.sectionId, r ? [Math.min(r[0], c.position), Math.max(r[1], c.position)] : [c.position, c.position]);
    }
    return map;
  }, [layout]);

  const rolesPresent = useMemo(
    () => Array.from(new Set(layout.cubes.map((c) => String(c.role)))),
    [layout],
  );

  // Outsider view: every cube in one plain grid on the floor, in position order.
  const flatSlots = useMemo(() => {
    const sorted = [...layout.cubes].sort((a, b) => a.position - b.position);
    const n = sorted.length;
    const cols = Math.max(1, Math.ceil(Math.sqrt(n)));
    const rows = Math.max(1, Math.ceil(n / cols));
    const usable = layout.floor - 6;
    const gap = Math.min(PITCH * 1.25, usable / cols, usable / rows);
    const size = gap * 0.86;
    const map = new Map<number, CubeSlot>();
    sorted.forEach((c, i) => {
      map.set(c.position, {
        ...c,
        size,
        x: ((i % cols) - (cols - 1) / 2) * gap,
        y: size / 2,
        z: (Math.floor(i / cols) - (rows - 1) / 2) * gap,
      });
    });
    return map;
  }, [layout]);

  const shownSlots = useMemo(
    () => (outsider ? layout.cubes.map((c) => flatSlots.get(c.position) ?? c) : layout.cubes),
    [outsider, layout, flatSlots],
  );

  const changePlan = useMemo(() => {
    const delays = new Map<number, number>();
    let end = 0;
    Object.entries(extra).forEach(([position, mv], i) => {
      const delay = i * 0.4;
      delays.set(Number(position), delay);
      end = Math.max(end, delay + splitMoves(mv).length * CHANGE_STEP);
    });
    return { delays, end: end + 0.4 };
  }, [extra]);
  const pendingNodes = useMemo(() => {
    const nodes = new Set<number>();
    for (const c of layout.cubes) if (extra[c.position]) nodes.add(c.nodeId);
    return nodes;
  }, [layout, extra]);

  const startRef = useRef<number | null>(null);
  const changeRef = useRef<number | null>(null);
  const focusedRef = useRef(false);
  const [token, setToken] = useState(0);
  const [phase, setPhase] = useState<string | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [shot, setShot] = useState<Shot>(home);
  const [focused, setFocused] = useState(false);
  const [flyToken, setFlyToken] = useState(0);
  const activeId = highlightId !== undefined ? highlightId : selected;

  // Flight sim (keyboard only, so not offered on touch screens). While flying, FlyControls replaces OrbitControls.
  const canFly = useMemo(() => window.matchMedia("(hover: hover) and (pointer: fine)").matches, []);
  const [flying, setFlying] = useState(false);
  const [landTarget, setLandTarget] = useState<Vec3 | null>(null);
  const flightPose = useRef<Pose | null>(null);
  // The cube under the crosshair while flying (its index in shownSlots), shown in place of the top-left card.
  const [aimed, setAimed] = useState<number | null>(null);
  const aimedSlot = flying && aimed !== null ? shownSlots[aimed] : undefined;
  // Land where flying stopped: the orbit camera circles the point ahead ("Reset view" goes home).
  const stopFlying = useCallback(() => {
    const pose = flightPose.current;
    if (pose) {
      const land = landingShot(pose, FLIGHT_FOV, FOV);
      setShot(land);
      setLandTarget(land.target);
      focusedRef.current = true;
      setFocused(true);
    }
    setFlying(false);
  }, []);

  useEffect(() => {
    changeRef.current = null;
  }, [extra]);

  useEffect(() => {
    setHovered(null);
  }, [view]);

  useEffect(() => {
    homeRef.current = home;
  }, [home]);

  // When the warehouse grows or shrinks, ease the camera out to fit it (unless zoomed in on a letter).
  useEffect(() => {
    if (focusedRef.current) return;
    setShot(home);
    setFlyToken((n) => n + 1);
  }, [home]);

  // Play load-in always starts from the full view of the (freshly repacked) warehouse.
  useEffect(() => {
    if (token === 0) return;
    focusedRef.current = false;
    setFocused(false);
    setShot(homeRef.current);
    setFlyToken((n) => n + 1);
  }, [token]);

  useEffect(() => {
    document.body.style.cursor = hovered !== null ? "pointer" : "auto";
    return () => {
      document.body.style.cursor = "auto";
    };
  }, [hovered]);

  const select = (id: number) => {
    setSelected(id);
    onOpen?.(id);
  };
  const flyTo = (id: number) => {
    const slots = nodeSlots.get(id);
    if (!slots?.length) return;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const s of slots) {
      minX = Math.min(minX, s.x);
      maxX = Math.max(maxX, s.x);
      minZ = Math.min(minZ, s.z);
      maxZ = Math.max(maxZ, s.z);
    }
    const extent = Math.max(8, maxX - minX, maxZ - minZ);
    setShot(shotAt([(minX + maxX) / 2, SHELF_BASE + LEVEL_H / 2, (minZ + maxZ) / 2], extent * 2.4 + 30));
    focusedRef.current = true;
    setFocused(true);
    setFlyToken((n) => n + 1);
    select(id);
  };
  const resetView = () => {
    focusedRef.current = false;
    setFocused(false);
    setShot(home);
    setFlyToken((n) => n + 1);
  };
  const play = () => {
    setRepackToken((n) => n + 1);
    if (reduceMotion) {
      setPhase("done");
      return;
    }
    setPhase("Building sections");
    setToken((n) => n + 1);
  };

  const infoFor = (f: FileInfo) =>
    view === "backend" ? describeBackend(f, nodeSlots.get(f.node.id) ?? [], unsynced) : describe(f);
  const signText = (s: Section) => {
    if (view !== "backend") return `${s.name} · ${s.totalCubes}`;
    const r = sectionRange.get(s.id);
    return r ? `#${s.id} · pos ${r[0]}–${r[1]}` : `#${s.id}`;
  };

  const shownId = hovered ?? activeId;
  const shown = shownId !== null ? files.get(shownId) : undefined;
  const info = !outsider && shown ? infoFor(shown) : null;
  const phaseText = phase === "done" ? `${layout.cubes.length} cubes stored and encrypted` : phase;
  const waiting = Object.keys(unsynced).length;
  const chip = waiting ? theme.warning : theme.success;

  return (
    <div
      style={{
        display: "flex", flexDirection: "column", width: "100%", height: "100%",
        fontFamily: theme.font, color: theme.text, background: theme.page,
      }}
    >
      <style>{FOCUS_CSS}</style>

      <header
        style={{
          height: theme.topBarHeight, flex: "none", display: "flex", alignItems: "center", gap: 12,
          padding: "0 16px", background: theme.bar.bg, color: theme.bar.text, fontSize: 14,
        }}
      >
        {backLink && (
          <Link
            href={backLink.href}
            className="cw-focus"
            aria-label={`Back to ${backLink.label}`}
            style={{
              ...BAR_BUTTON, flex: "none", gap: 6, background: "transparent", color: theme.bar.text,
              border: `1px solid ${theme.bar.border}`, textDecoration: "none", whiteSpace: "nowrap",
            }}
          >
            <span aria-hidden="true">←</span>
            {backLink.label}
          </Link>
        )}
        <span aria-hidden="true" style={{ display: "grid", gridTemplateColumns: "repeat(2, 7px)", gap: 2 }}>
          {[theme.stickers.F, theme.stickers.R, theme.stickers.B, theme.stickers.D].map((c) => (
            <span key={c} style={{ width: 7, height: 7, borderRadius: 1, background: c }} />
          ))}
        </span>
        <span style={{ fontWeight: 600 }}>Cubicle</span>
        <span style={{ color: theme.bar.muted }}>Warehouse</span>

        <div style={{ flex: 1 }} />

        {onViewChange && (
          <div
            role="group"
            aria-label="Warehouse view"
            style={{ display: "flex", gap: 2, padding: 2, border: `1px solid ${theme.bar.border}`, borderRadius: 6 }}
          >
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                className="cw-focus"
                aria-pressed={view === v.id}
                onClick={() => onViewChange(v.id)}
                style={{
                  border: "none", borderRadius: 4, padding: "4px 12px", fontFamily: theme.font,
                  fontSize: 13, fontWeight: 500, cursor: "pointer",
                  background: view === v.id ? theme.bar.text : "transparent",
                  color: view === v.id ? theme.bar.bg : theme.bar.muted,
                }}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}

        <div style={{ flex: 1 }} />

        <span
          role="status"
          style={{ fontSize: 12, fontWeight: 500, padding: "4px 10px", borderRadius: 4, background: chip.bg, color: chip.text }}
        >
          {waiting ? `${waiting} waiting for Solana` : "All on Solana"}
        </span>
        {phaseText && (
          <span role="status" style={{ fontSize: 13, color: theme.bar.muted }}>
            {phaseText}
          </span>
        )}
        {canFly && (
          <button
            type="button"
            className="cw-focus"
            aria-pressed={flying}
            onClick={() => (flying ? stopFlying() : setFlying(true))}
            title="Fly around the warehouse with WASD and the arrow keys"
            style={{ ...BAR_BUTTON, background: "transparent", color: theme.bar.text, border: `1px solid ${theme.bar.border}` }}
          >
            {flying ? "Stop flying" : "Fly"}
          </button>
        )}
        {focused && !flying && (
          <button
            type="button"
            className="cw-focus"
            onClick={resetView}
            style={{ ...BAR_BUTTON, background: "transparent", color: theme.bar.text, border: `1px solid ${theme.bar.border}` }}
          >
            Reset view
          </button>
        )}
        <button
          type="button"
          className="cw-focus"
          onClick={play}
          style={{ ...BAR_BUTTON, background: theme.accent, color: theme.bar.bg, border: "none" }}
        >
          Play load-in
        </button>
      </header>

      <div style={{ position: "relative", flex: 1, minHeight: 0 }}>
        <Canvas
          camera={{ position: home.camera, fov: FOV, near: 1, far: 5000 }}
          style={{ background: theme.page }}
          onPointerMissed={() => { setSelected(null); onOpen?.(null); }}
        >
          <hemisphereLight args={["#FFF4E0", "#6F6A62", 0.5]} />
          <ambientLight intensity={0.3} />
          <directionalLight position={[60, 120, 40]} intensity={0.75} color="#FFF1DC" />
          <Director token={token} startRef={startRef} timeline={timeline} onPhase={setPhase} />
          <ChangeDirector token={changeToken} changeRef={changeRef} end={changePlan.end} onDone={onChangeDone} />
          <CameraRig shot={shot} token={flyToken} reduceMotion={reduceMotion} />

          <Floor size={layout.floor} />

          {!outsider && layout.sections.map((s) => (
            <SectionView
              key={s.id}
              section={s}
              text={signText(s)}
              start={timeline.section.get(s.id) ?? 0}
              startRef={startRef}
              signHeight={signHeight}
            />
          ))}

          {!outsider && layout.sections.map((s) => (
            <Shelves key={s.id} section={s} start={timeline.shelf.get(s.id) ?? 0} startRef={startRef} />
          ))}

          <CubeField
            slots={shownSlots}
            moves={moves}
            extra={extra}
            drops={timeline.drop}
            scrambles={timeline.scramble}
            delays={changePlan.delays}
            startRef={startRef}
            changeRef={changeRef}
            showRole={view === "backend"}
            unsynced={unsynced}
            reduceMotion={reduceMotion}
            highlightId={outsider ? null : activeId}
            hoverId={outsider ? null : hovered}
            pendingNodes={pendingNodes}
            onHover={setHovered}
            onSelect={select}
            onFocus={flyTo}
            onBorn={outsider ? undefined : flyTo}
            pickable={!outsider}
          />

          {flying ? (
            <>
              <FlyControls floor={layout.floor} shelfHeight={FRAME_H} poseRef={flightPose} onStop={stopFlying} />
              <Aim onAim={setAimed} />
            </>
          ) : (
            <OrbitControls makeDefault target={landTarget ?? home.target} maxPolarAngle={Math.PI / 2.2} />
          )}
        </Canvas>

        {flying && <FlightHud onStop={stopFlying} />}
        {flying && <Crosshair active={!!aimedSlot} />}
        {aimedSlot && (
          <CubeInfo slot={aimedSlot} showRole={!outsider} version={moves[aimedSlot.position] ?? ""} />
        )}

        {info && !aimedSlot && (
          <div style={{ ...CARD, position: "absolute", top: 16, left: 16, maxWidth: 360, pointerEvents: "none" }}>
            <div style={{ fontWeight: 600 }}>{info.title}</div>
            <div style={{ color: theme.textMuted, marginTop: 2 }}>{info.detail}</div>
            {info.note && <div style={{ color: theme.textMuted, marginTop: 4, fontSize: 13 }}>{info.note}</div>}
          </div>
        )}

        {outsider && !aimedSlot && (
          <div style={{ ...CARD, position: "absolute", top: 16, left: 16, maxWidth: 360 }}>
            <div style={{ fontWeight: 600 }}>Outsider view: what Solana sees</div>
            <div style={{ color: theme.textMuted, marginTop: 2 }}>
              {layout.cubes.length} scrambled cubes in position order. No names, no sections, no letters.
              Without the backup key, each one is just a puzzle.
            </div>
          </div>
        )}

        {view === "backend" && (
          <div
            style={{
              ...CARD, position: "absolute", top: 16, right: 16, fontSize: 13,
              display: "flex", flexDirection: "column", gap: 4,
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 2 }}>Cube roles</div>
            {rolesPresent.map((r) => (
              <div key={r} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 12, height: 12, borderRadius: 3, background: roleColour(r) }} />
                {r}
              </div>
            ))}
            <div style={{ color: theme.textMuted, marginTop: 4 }}>Misty cube: not on Solana yet</div>
          </div>
        )}

        {!outsider && !flying && (
          <div
            style={{
              position: "absolute", right: 16, bottom: 16, fontSize: 12,
              color: theme.textMuted, pointerEvents: "none",
            }}
          >
            Double-click a letter to fly in
          </div>
        )}

        {!outsider && (
          <ul style={SR_ONLY} aria-label="Letters in the warehouse">
            {Array.from(files.values()).map((f) => {
              const text = infoFor(f);
              return (
                <li key={f.node.id}>
                  <button
                    type="button"
                    aria-pressed={activeId === f.node.id}
                    onClick={() => select(f.node.id)}
                    onFocus={() => setHovered(f.node.id)}
                    onBlur={() => setHovered(null)}
                  >
                    {text.title}, {text.detail}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
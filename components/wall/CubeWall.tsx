"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { TreeNode, View } from "./types";
import {
  computeLayout, FLOOR_D, FLOOR_W, PALLET_H, ZONE_TOP,
  type CubeSlot, type Pallet, type Zone,
} from "./layout";
import { splitMoves } from "./cubeState";
import CubeField, { CHANGE_STEP, roleColour, STEP } from "./CubeField";

const ZONE_COLOURS = ["#9FE1CB", "#CECBF6", "#F4C0D1", "#F5C4B3", "#B5D4F4", "#C0DD97"];
const NO_EXTRA: Record<number, string> = {};
const NO_FLAGS: Record<number, boolean> = {};
const SR_ONLY: CSSProperties = {
  position: "absolute", width: 1, height: 1, padding: 0, margin: -1,
  overflow: "hidden", clip: "rect(0, 0, 0, 0)", whiteSpace: "nowrap", border: 0,
};
const CARD: CSSProperties = {
  background: "#FFFFFF", border: "1px solid #D3D1C7", borderRadius: 10, padding: "10px 14px",
  font: "14px sans-serif", color: "#2C2C2A", boxShadow: "0 2px 8px rgba(0, 0, 0, 0.08)",
};
const DARK_BUTTON: CSSProperties = {
  background: "#1F1E1C", color: "#FFFFFF", border: "none", borderRadius: 8,
  padding: "8px 14px", font: "500 14px sans-serif", cursor: "pointer",
};
const LIGHT_BUTTON: CSSProperties = {
  background: "#FFFFFF", color: "#2C2C2A", border: "1px solid #D3D1C7", borderRadius: 8,
  padding: "8px 14px", font: "500 14px sans-serif", cursor: "pointer",
};

// How long each part of the load-in takes, however many letters there are.
const ZONES_TIME = 1.5;
const PLACE_TIME = 3;
const ENCRYPT_SPREAD = 2;

type Vec3 = [number, number, number];
type Shot = { target: Vec3; camera: Vec3 };
const HOME: Shot = { target: [0, 4, 0], camera: [0, 90, 110] };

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

function filesUnder(tree: TreeNode): Map<number, number[]> {
  const map = new Map<number, number[]>();
  const walk = (node: TreeNode): number[] => {
    if (node.kind === "file") return [node.id];
    const ids = node.children.flatMap(walk);
    map.set(node.id, ids);
    return ids;
  };
  walk(tree);
  return map;
}

function describe({ node, folderName }: FileInfo): Info {
  const deadline = node.record?.deadline;
  const due = deadline
    ? `due ${new Date(deadline).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}`
    : "no deadline";
  const count = (node.record?.flags ?? []).filter((f) => f.severity === "warning").length;
  const warnings = count ? ` · ${count} warning${count > 1 ? "s" : ""}` : "";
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
  zone: Map<number, number>;
  pallet: Map<number, number>;
  drop: Map<number, number>;
  scramble: Map<number, number>;
  placingFrom: number;
  encryptFrom: number;
  end: number;
}

function buildTimeline(zones: Zone[], pallets: Pallet[], cubes: CubeSlot[], moves: Record<number, string>): Timeline {
  const zone = new Map<number, number>();
  const zoneStep = zones.length ? ZONES_TIME / zones.length : 0;
  zones.forEach((z, i) => zone.set(z.id, i * zoneStep));
  const placingFrom = ZONES_TIME + 0.5;

  const byPallet = new Map<number, CubeSlot[]>();
  for (const c of cubes) {
    const list = byPallet.get(c.nodeId) ?? [];
    list.push(c);
    byPallet.set(c.nodeId, list);
  }

  const pallet = new Map<number, number>();
  const drop = new Map<number, number>();
  const palletStep = pallets.length ? PLACE_TIME / pallets.length : 0;
  pallets.forEach((p, j) => {
    const start = placingFrom + j * palletStep;
    pallet.set(p.id, start);
    const list = byPallet.get(p.id) ?? [];
    const cubeStep = list.length ? Math.min(0.05, 0.8 / list.length) : 0;
    list.forEach((c, k) => drop.set(c.position, start + 0.3 + k * cubeStep));
  });

  const encryptFrom = placingFrom + PLACE_TIME + 1.1;
  const scramble = new Map<number, number>();
  const encryptStep = pallets.length ? ENCRYPT_SPREAD / pallets.length : 0;
  let end = encryptFrom;
  pallets.forEach((p, j) => {
    const list = byPallet.get(p.id) ?? [];
    const cubeStep = list.length ? Math.min(0.04, 0.5 / list.length) : 0;
    list.forEach((c, k) => {
      const start = encryptFrom + j * encryptStep + k * cubeStep;
      scramble.set(c.position, start);
      end = Math.max(end, start + splitMoves(moves[c.position] ?? "").length * STEP);
    });
  });

  return { zone, pallet, drop, scramble, placingFrom, encryptFrom, end: end + 0.3 };
}

interface PickHandlers {
  onHover: (id: number | null) => void;
  onSelect: (id: number) => void;
  onFocus: (id: number) => void;
}

function pickProps(id: number, { onHover, onSelect, onFocus }: PickHandlers) {
  return {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      onHover(id);
    },
    onPointerOut: () => onHover(null),
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onSelect(id);
    },
    onDoubleClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onFocus(id);
    },
  };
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
      t < timeline.placingFrom ? "Marking out zones"
      : t < timeline.encryptFrom ? "Placing solved cubes"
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

function Label({ text, position }: { text: string; position: [number, number, number] }) {
  const { texture, aspect } = useMemo(() => {
    const canvas = document.createElement("canvas");
    const g = canvas.getContext("2d")!;
    const font = "600 44px sans-serif";
    g.font = font;
    const width = Math.ceil(g.measureText(text).width) + 48;
    canvas.width = width;
    canvas.height = 80;
    g.font = font;
    g.fillStyle = "#FFFFFF";
    g.strokeStyle = "#444441";
    g.lineWidth = 5;
    g.beginPath();
    g.roundRect(4, 4, width - 8, 72, 14);
    g.fill();
    g.stroke();
    g.fillStyle = "#2C2C2A";
    g.textBaseline = "middle";
    g.fillText(text, 24, 42);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return { texture: map, aspect: width / 80 };
  }, [text]);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <sprite position={position} scale={[2.8 * aspect, 2.8, 1]} renderOrder={10}>
      <spriteMaterial map={texture} depthTest={false} transparent />
    </sprite>
  );
}

function ZoneFloor({ zone, text, start, startRef }: { zone: Zone; text: string; start: number; startRef: StartRef }) {
  const floor = useRef<THREE.Mesh>(null);
  const label = useRef<THREE.Group>(null);
  useFrame((state) => {
    const t = timeNow(startRef, state.clock.elapsedTime);
    const e = ease(progress(t, start, 0.5));
    if (floor.current) {
      floor.current.scale.set(Math.max(e, 0.001), 1, Math.max(e, 0.001));
      floor.current.visible = e > 0;
    }
    if (label.current) label.current.visible = t > start + 0.4;
  });
  return (
    <group>
      <mesh ref={floor} position={[(zone.x0 + zone.x1) / 2, 0.08 + zone.depth * 0.05, (zone.z0 + zone.z1) / 2]}>
        <boxGeometry args={[zone.x1 - zone.x0, 0.15, zone.z1 - zone.z0]} />
        <meshStandardMaterial color={ZONE_COLOURS[zone.colourIndex % ZONE_COLOURS.length]} />
      </mesh>
      <group ref={label}>
        <Label text={text} position={[(zone.x0 + zone.x1) / 2, 14, zone.z0]} />
      </group>
    </group>
  );
}

function PalletMesh({
  pallet, start, startRef, isActive, isHovered, isPending, handlers,
}: {
  pallet: Pallet; start: number; startRef: StartRef;
  isActive: boolean; isHovered: boolean; isPending: boolean; handlers: PickHandlers;
}) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    const e = ease(progress(timeNow(startRef, state.clock.elapsedTime), start, 0.3));
    if (ref.current) {
      ref.current.scale.set(Math.max(e, 0.001), 1, Math.max(e, 0.001));
      ref.current.visible = e > 0;
    }
  });
  const emissive = isActive ? "#185FA5" : isHovered ? "#6B4A12" : isPending ? "#EF9F27" : "#000000";
  return (
    <mesh
      ref={ref}
      position={[(pallet.x0 + pallet.x1) / 2, ZONE_TOP + PALLET_H / 2, (pallet.z0 + pallet.z1) / 2]}
      {...pickProps(pallet.id, handlers)}
    >
      <boxGeometry args={[pallet.x1 - pallet.x0, PALLET_H, pallet.z1 - pallet.z0]} />
      <meshStandardMaterial color="#BA7517" emissive={emissive} emissiveIntensity={isActive ? 0.8 : 0.5} />
    </mesh>
  );
}

export default function CubeWall({
  tree,
  moves,
  extra = NO_EXTRA,
  unsynced = NO_FLAGS,
  view = "user",
  changeToken = 0,
  onChangeDone,
  onOpen,
  highlightId = null,
}: {
  tree: TreeNode;
  moves: Record<number, string>;
  extra?: Record<number, string>;
  unsynced?: Record<number, boolean>;
  view?: View;
  changeToken?: number;
  onChangeDone?: () => void;
  onOpen?: (nodeId: number) => void;
  highlightId?: number | null;
}) {
  const outsider = view === "outsider";
  const layout = useMemo(() => computeLayout(tree), [tree]);
  const files = useMemo(() => indexFiles(tree), [tree]);
  const folderFiles = useMemo(() => filesUnder(tree), [tree]);
  const timeline = useMemo(
    () => buildTimeline(layout.zones, layout.pallets, layout.cubes, moves),
    [layout, moves],
  );
  const reduceMotion = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);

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

  const rolesPresent = useMemo(
    () => Array.from(new Set(layout.cubes.map((c) => String(c.role)))),
    [layout],
  );

  // Outsider view: every cube in one plain grid, in position order.
  const flatSlots = useMemo(() => {
    const sorted = [...layout.cubes].sort((a, b) => a.position - b.position);
    const n = sorted.length;
    const cols = Math.max(1, Math.ceil(Math.sqrt((n * FLOOR_W) / FLOOR_D)));
    const rows = Math.max(1, Math.ceil(n / cols));
    const gap = Math.min((FLOOR_W - 6) / cols, (FLOOR_D - 6) / rows);
    const size = gap * 0.8;
    const map = new Map<number, CubeSlot>();
    sorted.forEach((c, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      map.set(c.position, {
        ...c,
        size,
        x: (col - (cols - 1) / 2) * gap,
        y: size / 2,
        z: (row - (rows - 1) / 2) * gap,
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
  const [token, setToken] = useState(0);
  const [phase, setPhase] = useState<string | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [shot, setShot] = useState<Shot>(HOME);
  const [flyToken, setFlyToken] = useState(0);
  const activeId = highlightId ?? selected;

  useEffect(() => {
    changeRef.current = null;
  }, [extra]);

  useEffect(() => {
    setHovered(null);
  }, [view]);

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
    const p = layout.pallets.find((pallet) => pallet.id === id);
    if (!p) return;
    const cx = (p.x0 + p.x1) / 2;
    const cz = (p.z0 + p.z1) / 2;
    const dist = Math.max(p.x1 - p.x0, p.z1 - p.z0) * 1.1 + 10;
    setShot({ target: [cx, ZONE_TOP + PALLET_H, cz], camera: [cx, dist * 0.8, cz + dist] });
    setFlyToken((n) => n + 1);
    select(id);
  };
  const resetView = () => {
    setShot(HOME);
    setFlyToken((n) => n + 1);
  };
  const play = () => {
    if (reduceMotion) {
      setPhase("done");
      return;
    }
    setPhase("Marking out zones");
    setToken((n) => n + 1);
  };

  const infoFor = (f: FileInfo) =>
    view === "backend" ? describeBackend(f, nodeSlots.get(f.node.id) ?? [], unsynced) : describe(f);
  const zoneText = (z: Zone) => {
    if (view !== "backend") return `${z.name} · ${z.totalCubes}`;
    const ps = (folderFiles.get(z.id) ?? []).flatMap((id) => (nodeSlots.get(id) ?? []).map((s) => s.position));
    return ps.length ? `#${z.id} · pos ${Math.min(...ps)}–${Math.max(...ps)}` : `#${z.id}`;
  };

  const handlers: PickHandlers = { onHover: setHovered, onSelect: select, onFocus: flyTo };
  const shownId = hovered ?? activeId;
  const shown = shownId !== null ? files.get(shownId) : undefined;
  const info = !outsider && shown ? infoFor(shown) : null;
  const phaseText = phase === "done" ? `Done: ${layout.cubes.length} cubes stored and encrypted` : phase;

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <Canvas
        camera={{ position: HOME.camera, fov: 38 }}
        style={{ background: "#F6F5F1" }}
        onPointerMissed={() => setSelected(null)}
      >
        <ambientLight intensity={0.7} />
        <directionalLight position={[40, 90, 60]} intensity={0.9} />
        <Director token={token} startRef={startRef} timeline={timeline} onPhase={setPhase} />
        <ChangeDirector token={changeToken} changeRef={changeRef} end={changePlan.end} onDone={onChangeDone} />
        <CameraRig shot={shot} token={flyToken} reduceMotion={reduceMotion} />

        <mesh position={[0, -0.3, 0]}>
          <boxGeometry args={[FLOOR_W + 8, 0.6, FLOOR_D + 8]} />
          <meshStandardMaterial color="#D3D1C7" />
        </mesh>

        {!outsider && layout.zones.map((z) => (
          <ZoneFloor key={z.id} zone={z} text={zoneText(z)} start={timeline.zone.get(z.id) ?? 0} startRef={startRef} />
        ))}

        {!outsider && layout.pallets.map((p) => (
          <PalletMesh
            key={p.id}
            pallet={p}
            start={timeline.pallet.get(p.id) ?? 0}
            startRef={startRef}
            isActive={p.id === activeId}
            isHovered={p.id === hovered}
            isPending={pendingNodes.has(p.id)}
            handlers={handlers}
          />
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
          onHover={setHovered}
          onSelect={select}
          onFocus={flyTo}
          onBorn={outsider ? undefined : flyTo}
          pickable={!outsider}
        />

        <OrbitControls makeDefault target={HOME.target} maxPolarAngle={Math.PI / 2.2} />
      </Canvas>

      {info && (
        <div style={{ ...CARD, position: "absolute", top: 16, left: 16, maxWidth: 360, pointerEvents: "none" }}>
          <div style={{ fontWeight: 600 }}>{info.title}</div>
          <div style={{ color: "#5F5E5A", marginTop: 2 }}>{info.detail}</div>
          {info.note && <div style={{ color: "#5F5E5A", marginTop: 4, fontSize: 13 }}>{info.note}</div>}
        </div>
      )}

      {outsider && (
        <div style={{ ...CARD, position: "absolute", top: 16, left: 16, maxWidth: 360 }}>
          <div style={{ fontWeight: 600 }}>Outsider view: what Solana sees</div>
          <div style={{ color: "#5F5E5A", marginTop: 2 }}>
            {layout.cubes.length} scrambled cubes in position order. No names, no folders, no letters.
            Without the backup key, each one is just a puzzle.
          </div>
        </div>
      )}

      <div
        style={{
          position: "absolute", top: 16, right: 16, display: "flex",
          flexDirection: "column", alignItems: "flex-end", gap: 8,
        }}
      >
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {phaseText && (
            <span
              role="status"
              style={{
                background: "#FFFFFF", border: "1px solid #D3D1C7", borderRadius: 999,
                padding: "6px 12px", font: "13px sans-serif", color: "#444441",
              }}
            >
              {phaseText}
            </span>
          )}
          {shot !== HOME && (
            <button type="button" onClick={resetView} style={LIGHT_BUTTON}>
              Reset view
            </button>
          )}
          <button type="button" onClick={play} style={DARK_BUTTON}>
            Play load-in
          </button>
        </div>

        {view === "backend" && (
          <div style={{ ...CARD, font: "13px sans-serif", display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ fontWeight: 600, marginBottom: 2 }}>Cube roles</div>
            {rolesPresent.map((r) => (
              <div key={r} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 12, height: 12, borderRadius: 3, background: roleColour(r) }} />
                {r}
              </div>
            ))}
            <div style={{ color: "#5F5E5A", marginTop: 4 }}>Misty cube: not on Solana yet</div>
          </div>
        )}
      </div>

      {!outsider && (
        <div
          style={{
            position: "absolute", right: 16, bottom: 16, font: "12px sans-serif",
            color: "#5F5E5A", pointerEvents: "none",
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
  );
}
"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { TreeNode } from "./types";
import { computeLayout, CUBE, FLOOR_D, FLOOR_W, PALLET_H, ZONE_TOP, type CubeSlot, type Pallet, type Zone } from "./layout";
import { applyMoves, faceTextures, solvedCube } from "./cubeState";

const ZONE_COLOURS = ["#9FE1CB", "#CECBF6", "#F4C0D1", "#F5C4B3", "#B5D4F4", "#C0DD97"];
const BOX = new THREE.BoxGeometry(1, 1, 1);
const STEP = 0.06;
const CHANGE_STEP = 0.12;
const NO_EXTRA: Record<number, string> = {};
const SR_ONLY: CSSProperties = {
  position: "absolute", width: 1, height: 1, padding: 0, margin: -1,
  overflow: "hidden", clip: "rect(0, 0, 0, 0)", whiteSpace: "nowrap", border: 0,
};

type StartRef = { current: number | null };

const progress = (t: number, start: number, duration: number) => Math.min(1, Math.max(0, (t - start) / duration));
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const timeNow = (startRef: StartRef, elapsed: number) => (startRef.current === null ? Infinity : elapsed - startRef.current);
const splitMoves = (moves: string) => moves.trim().split(/\s+/).filter(Boolean);

function materialsFor(moves: string[], steps: number) {
  return faceTextures(applyMoves(solvedCube(), moves.slice(0, steps).join(" "))).map(
    (map) => new THREE.MeshStandardMaterial({ map }),
  );
}

function disposeMaterials(materials: THREE.Material[]) {
  for (const m of materials) {
    (m as THREE.MeshStandardMaterial).map?.dispose();
    m.dispose();
  }
}

interface FileInfo { node: TreeNode; folderName: string }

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

function describe({ node, folderName }: FileInfo) {
  const deadline = node.record?.deadline;
  const due = deadline
    ? `due ${new Date(deadline).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}`
    : "no deadline";
  const count = (node.record?.flags ?? []).filter((f) => f.severity === "warning").length;
  const warnings = count ? ` · ${count} warning${count > 1 ? "s" : ""}` : "";
  return { title: `${folderName} › ${node.name}`, detail: `${node.ownCubes} cubes · ${due}${warnings}` };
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
  zones.forEach((z, i) => zone.set(z.id, i * 0.5));
  const placingFrom = zones.length * 0.5 + 0.7;

  const byPallet = new Map<number, CubeSlot[]>();
  for (const c of cubes) {
    const list = byPallet.get(c.nodeId) ?? [];
    list.push(c);
    byPallet.set(c.nodeId, list);
  }

  const pallet = new Map<number, number>();
  const drop = new Map<number, number>();
  let cursor = placingFrom;
  for (const p of pallets) {
    pallet.set(p.id, cursor);
    const list = byPallet.get(p.id) ?? [];
    list.forEach((c, k) => drop.set(c.position, cursor + 0.3 + k * 0.05));
    cursor += 0.3 + list.length * 0.05 + 0.15;
  }

  const encryptFrom = cursor + 0.6;
  const scramble = new Map<number, number>();
  let end = encryptFrom;
  pallets.forEach((p, j) => {
    (byPallet.get(p.id) ?? []).forEach((c, k) => {
      const start = encryptFrom + j * 0.5 + k * 0.04;
      scramble.set(c.position, start);
      end = Math.max(end, start + splitMoves(moves[c.position] ?? "").length * STEP);
    });
  });

  return { zone, pallet, drop, scramble, placingFrom, encryptFrom, end: end + 0.3 };
}

interface PickHandlers {
  onHover: (id: number | null) => void;
  onSelect: (id: number) => void;
}

function pickProps(id: number, { onHover, onSelect }: PickHandlers) {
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

  return (
    <sprite position={position} scale={[2.8 * aspect, 2.8, 1]} renderOrder={10}>
      <spriteMaterial map={texture} depthTest={false} transparent />
    </sprite>
  );
}

function ZoneFloor({ zone, start, startRef }: { zone: Zone; start: number; startRef: StartRef }) {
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
        <Label text={`${zone.name} · ${zone.totalCubes}`} position={[(zone.x0 + zone.x1) / 2, 14, zone.z0]} />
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

function Cube({
  slot, moves, extra, drop, scramble, changeDelay, startRef, changeRef, handlers,
}: {
  slot: CubeSlot; moves: string; extra: string; drop: number; scramble: number; changeDelay: number;
  startRef: StartRef; changeRef: StartRef; handlers: PickHandlers;
}) {
  const ref = useRef<THREE.Mesh>(null);
  const list = useMemo(() => splitMoves(moves), [moves]);
  const extraList = useMemo(() => splitMoves(extra), [extra]);
  const all = useMemo(() => [...list, ...extraList], [list, extraList]);
  const finalMaterials = useMemo(() => materialsFor(list, list.length), [list]);
  const shownSteps = useRef(list.length);
  const tempMaterials = useRef<THREE.Material[] | null>(null);

  useEffect(() => {
    shownSteps.current = list.length;
    if (tempMaterials.current) {
      disposeMaterials(tempMaterials.current);
      tempMaterials.current = null;
    }
  }, [finalMaterials, list.length]);

  useFrame((state) => {
    const mesh = ref.current;
    if (!mesh) return;
    const elapsed = state.clock.elapsedTime;
    const t = timeNow(startRef, elapsed);
    const d = ease(progress(t, drop, 0.3));
    const baseSteps = Math.min(list.length, Math.max(0, Math.floor((t - scramble) / STEP)));

    let extraSteps = 0;
    let changeTime = 0;
    if (extraList.length && changeRef.current !== null && baseSteps === list.length) {
      changeTime = elapsed - changeRef.current - changeDelay;
      extraSteps = Math.min(extraList.length, Math.max(0, Math.floor(changeTime / CHANGE_STEP)));
    }

    const scrambling = baseSteps > 0 && baseSteps < list.length;
    const changing = extraSteps > 0 && extraSteps < extraList.length;
    const pulse = scrambling
      ? 1 + 0.08 * Math.sin(((t - scramble) / STEP) * Math.PI) ** 2
      : changing
        ? 1 + 0.15 * Math.sin((changeTime / CHANGE_STEP) * Math.PI) ** 2
        : 1;

    mesh.visible = d > 0;
    mesh.scale.setScalar(CUBE * Math.max(d, 0.001) * pulse);
    mesh.position.y = slot.y + 6 * (1 - d);

    const shown = baseSteps + extraSteps;
    if (shown !== shownSteps.current) {
      shownSteps.current = shown;
      if (tempMaterials.current) {
        disposeMaterials(tempMaterials.current);
        tempMaterials.current = null;
      }
      if (shown === list.length) {
        mesh.material = finalMaterials;
      } else {
        tempMaterials.current = materialsFor(all, shown);
        mesh.material = tempMaterials.current;
      }
    }
  });

  return (
    <mesh
      ref={ref}
      position={[slot.x, slot.y, slot.z]}
      scale={CUBE}
      geometry={BOX}
      material={finalMaterials}
      {...pickProps(slot.nodeId, handlers)}
    />
  );
}

export default function CubeWall({
  tree,
  moves,
  extra = NO_EXTRA,
  changeToken = 0,
  onChangeDone,
  onOpen,
  highlightId = null,
}: {
  tree: TreeNode;
  moves: Record<number, string>;
  extra?: Record<number, string>;
  changeToken?: number;
  onChangeDone?: () => void;
  onOpen?: (nodeId: number) => void;
  highlightId?: number | null;
}) {
  const layout = useMemo(() => computeLayout(tree), [tree]);
  const files = useMemo(() => indexFiles(tree), [tree]);
  const timeline = useMemo(
    () => buildTimeline(layout.zones, layout.pallets, layout.cubes, moves),
    [layout, moves],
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
  const activeId = highlightId ?? selected;

  useEffect(() => {
    changeRef.current = null;
  }, [extra]);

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
  const play = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPhase("done");
      return;
    }
    setPhase("Marking out zones");
    setToken((n) => n + 1);
  };

  const handlers: PickHandlers = { onHover: setHovered, onSelect: select };
  const shownId = hovered ?? activeId;
  const shown = shownId !== null ? files.get(shownId) : undefined;
  const info = shown ? describe(shown) : null;
  const phaseText = phase === "done" ? `Done: ${layout.cubes.length} cubes stored and encrypted` : phase;

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <Canvas
        camera={{ position: [0, 90, 110], fov: 38 }}
        style={{ background: "#F6F5F1" }}
        onPointerMissed={() => setSelected(null)}
      >
        <ambientLight intensity={0.7} />
        <directionalLight position={[40, 90, 60]} intensity={0.9} />
        <Director token={token} startRef={startRef} timeline={timeline} onPhase={setPhase} />
        <ChangeDirector token={changeToken} changeRef={changeRef} end={changePlan.end} onDone={onChangeDone} />

        <mesh position={[0, -0.3, 0]}>
          <boxGeometry args={[FLOOR_W + 8, 0.6, FLOOR_D + 8]} />
          <meshStandardMaterial color="#D3D1C7" />
        </mesh>

        {layout.zones.map((z) => (
          <ZoneFloor key={z.id} zone={z} start={timeline.zone.get(z.id) ?? 0} startRef={startRef} />
        ))}

        {layout.pallets.map((p) => (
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

        {layout.cubes.map((slot) => (
          <Cube
            key={slot.position}
            slot={slot}
            moves={moves[slot.position] ?? ""}
            extra={extra[slot.position] ?? ""}
            drop={timeline.drop.get(slot.position) ?? 0}
            scramble={timeline.scramble.get(slot.position) ?? 0}
            changeDelay={changePlan.delays.get(slot.position) ?? 0}
            startRef={startRef}
            changeRef={changeRef}
            handlers={handlers}
          />
        ))}

        <OrbitControls target={[0, 4, 0]} maxPolarAngle={Math.PI / 2.2} />
      </Canvas>

      {info && (
        <div
          style={{
            position: "absolute", top: 16, left: 16, background: "#FFFFFF",
            border: "1px solid #D3D1C7", borderRadius: 10, padding: "10px 14px",
            font: "14px sans-serif", color: "#2C2C2A", pointerEvents: "none",
            boxShadow: "0 2px 8px rgba(0, 0, 0, 0.08)",
          }}
        >
          <div style={{ fontWeight: 600 }}>{info.title}</div>
          <div style={{ color: "#5F5E5A", marginTop: 2 }}>{info.detail}</div>
        </div>
      )}

      <div style={{ position: "absolute", top: 16, right: 16, display: "flex", gap: 8, alignItems: "center" }}>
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
        <button
          type="button"
          onClick={play}
          style={{
            background: "#1F1E1C", color: "#FFFFFF", border: "none", borderRadius: 8,
            padding: "8px 14px", font: "500 14px sans-serif", cursor: "pointer",
          }}
        >
          Play load-in
        </button>
      </div>

      <ul style={SR_ONLY} aria-label="Letters in the warehouse">
        {Array.from(files.values()).map((f) => {
          const text = describe(f);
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
    </div>
  );
}
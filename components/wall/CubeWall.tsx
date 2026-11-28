"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Canvas, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { TreeNode } from "./types";
import { computeLayout, CUBE, FLOOR_D, FLOOR_W, PALLET_H, ZONE_TOP, type CubeSlot } from "./layout";
import { applyMoves, faceTextures, solvedCube } from "./cubeState";

const ZONE_COLOURS = ["#9FE1CB", "#CECBF6", "#F4C0D1", "#F5C4B3", "#B5D4F4", "#C0DD97"];
const BOX = new THREE.BoxGeometry(1, 1, 1);
const SR_ONLY: CSSProperties = {
  position: "absolute", width: 1, height: 1, padding: 0, margin: -1,
  overflow: "hidden", clip: "rect(0, 0, 0, 0)", whiteSpace: "nowrap", border: 0,
};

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
  const count = node.record?.warnings ?? 0;
  const warnings = count ? ` · ${count} warning${count > 1 ? "s" : ""}` : "";
  return { title: `${folderName} › ${node.name}`, detail: `${node.ownCubes} cubes · ${due}${warnings}` };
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

function Cube({ slot, moves, handlers }: { slot: CubeSlot; moves: string; handlers: PickHandlers }) {
  const materials = useMemo(
    () => faceTextures(applyMoves(solvedCube(), moves)).map((map) => new THREE.MeshStandardMaterial({ map })),
    [moves],
  );
  return (
    <mesh
      position={[slot.x, slot.y, slot.z]}
      scale={CUBE}
      geometry={BOX}
      material={materials}
      {...pickProps(slot.nodeId, handlers)}
    />
  );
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

export default function CubeWall({
  tree,
  moves,
  onOpen,
  highlightId = null,
}: {
  tree: TreeNode;
  moves: Record<number, string>;
  onOpen?: (nodeId: number) => void;
  highlightId?: number | null;
}) {
  const layout = useMemo(() => computeLayout(tree), [tree]);
  const files = useMemo(() => indexFiles(tree), [tree]);
  const [hovered, setHovered] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const activeId = highlightId ?? selected;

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
  const handlers: PickHandlers = { onHover: setHovered, onSelect: select };
  const shownId = hovered ?? activeId;
  const shown = shownId !== null ? files.get(shownId) : undefined;
  const info = shown ? describe(shown) : null;

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <Canvas
        camera={{ position: [0, 90, 110], fov: 38 }}
        style={{ background: "#F6F5F1" }}
        onPointerMissed={() => setSelected(null)}
      >
        <ambientLight intensity={0.7} />
        <directionalLight position={[40, 90, 60]} intensity={0.9} />

        <mesh position={[0, -0.3, 0]}>
          <boxGeometry args={[FLOOR_W + 8, 0.6, FLOOR_D + 8]} />
          <meshStandardMaterial color="#D3D1C7" />
        </mesh>

        {layout.zones.map((z) => (
          <group key={z.id}>
            <mesh position={[(z.x0 + z.x1) / 2, 0.08 + z.depth * 0.05, (z.z0 + z.z1) / 2]}>
              <boxGeometry args={[z.x1 - z.x0, 0.15, z.z1 - z.z0]} />
              <meshStandardMaterial color={ZONE_COLOURS[z.colourIndex % ZONE_COLOURS.length]} />
            </mesh>
            <Label text={`${z.name} · ${z.totalCubes}`} position={[(z.x0 + z.x1) / 2, 14, z.z0]} />
          </group>
        ))}

        {layout.pallets.map((p) => {
          const isActive = p.id === activeId;
          const isHovered = p.id === hovered;
          return (
            <mesh
              key={p.id}
              position={[(p.x0 + p.x1) / 2, ZONE_TOP + PALLET_H / 2, (p.z0 + p.z1) / 2]}
              {...pickProps(p.id, handlers)}
            >
              <boxGeometry args={[p.x1 - p.x0, PALLET_H, p.z1 - p.z0]} />
              <meshStandardMaterial
                color="#BA7517"
                emissive={isActive ? "#185FA5" : isHovered ? "#6B4A12" : "#000000"}
                emissiveIntensity={isActive ? 0.8 : 0.5}
              />
            </mesh>
          );
        })}

        {layout.cubes.map((slot) => (
          <Cube key={slot.position} slot={slot} moves={moves[slot.position] ?? ""} handlers={handlers} />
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
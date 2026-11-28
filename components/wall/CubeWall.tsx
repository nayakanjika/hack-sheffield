"use client";

import { useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { TreeNode } from "./types";
import { computeLayout, CUBE, FLOOR_D, FLOOR_W, PALLET_H, ZONE_TOP, type CubeSlot } from "./layout";
import { applyMoves, faceTextures, solvedCube } from "./cubeState";

const ZONE_COLOURS = ["#9FE1CB", "#CECBF6", "#F4C0D1", "#F5C4B3", "#B5D4F4", "#C0DD97"];
const BOX = new THREE.BoxGeometry(1, 1, 1);

function Cube({ slot, moves }: { slot: CubeSlot; moves: string }) {
  const materials = useMemo(
    () => faceTextures(applyMoves(solvedCube(), moves)).map((map) => new THREE.MeshStandardMaterial({ map })),
    [moves],
  );
  return <mesh position={[slot.x, slot.y, slot.z]} scale={CUBE} geometry={BOX} material={materials} />;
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

export default function CubeWall({ tree, moves }: { tree: TreeNode; moves: Record<number, string> }) {
  const layout = useMemo(() => computeLayout(tree), [tree]);

  return (
    <Canvas camera={{ position: [0, 90, 110], fov: 38 }} style={{ background: "#F6F5F1" }}>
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

      {layout.pallets.map((p) => (
        <mesh key={p.id} position={[(p.x0 + p.x1) / 2, ZONE_TOP + PALLET_H / 2, (p.z0 + p.z1) / 2]}>
          <boxGeometry args={[p.x1 - p.x0, PALLET_H, p.z1 - p.z0]} />
          <meshStandardMaterial color="#BA7517" />
        </mesh>
      ))}

      {layout.cubes.map((slot) => (
        <Cube key={slot.position} slot={slot} moves={moves[slot.position] ?? ""} />
      ))}

      <OrbitControls target={[0, 4, 0]} maxPolarAngle={Math.PI / 2.2} />
    </Canvas>
  );
}
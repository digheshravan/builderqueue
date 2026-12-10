"use client";

import { useCursor } from "@react-three/drei/web/useCursor.js";
import {
  createRoot,
  events,
  extend,
  useFrame,
  useThree,
  type ReconcilerRoot,
} from "@react-three/fiber";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import {
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  RingGeometry,
  Vector3,
} from "three";
import { islandPalette, shore, type IslandStation } from "./model";

extend({
  AmbientLight,
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  RingGeometry,
});

type Palette = ReturnType<typeof islandPalette>;
type Point = [number, number, number];

interface SceneProps {
  stations: IslandStation[];
  selected: string | null;
  night: boolean;
  active: boolean;
  onSelect: (id: string) => void;
  onReady: () => void;
  onFailure: () => void;
}

function islandGeometry(colors: Palette) {
  const coords: number[] = [];
  const rgb: number[] = [];
  const face = (a: Point, b: Point, c: Point, color: string) => {
    const { r, g, b: blue } = new Color(color);
    coords.push(...a, ...b, ...c);
    rgb.push(r, g, blue, r, g, blue, r, g, blue);
  };
  const center: Point = [0, 0, 0];
  const tip: Point = [-0.65, -3.55, 0.68];
  shore.forEach(([x, z], i) => {
    const [cx, cz] = shore[(i + 1) % shore.length];
    const top: Point = [x, 0, z];
    const next: Point = [cx, 0, cz];
    const rim: Point = [x * 0.98, -0.23, z * 0.98];
    const nextRim: Point = [cx * 0.98, -0.23, cz * 0.98];
    const bevel: Point = [x * 0.74, -0.95 - (i % 3) * 0.13, z * 0.74];
    const after: Point = [cx * 0.74, -0.95 - (((i + 1) % shore.length) % 3) * 0.13, cz * 0.74];
    face(center, next, top, colors.grass);
    face(top, next, rim, colors.edge);
    face(next, nextRim, rim, colors.edge);
    face(rim, nextRim, bevel, colors.rock[i % 4]);
    face(nextRim, after, bevel, colors.rock[(i + 2) % 4]);
    face(bevel, after, tip, colors.rock[(i + 1) % 4]);
  });
  return new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(coords, 3))
    .setAttribute("color", new Float32BufferAttribute(rgb, 3));
}

function Terrain({ colors }: { colors: Palette }) {
  const geometry = useMemo(() => islandGeometry(colors), [colors]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <group>
      <mesh geometry={geometry}>
        <meshBasicMaterial vertexColors side={DoubleSide} />
      </mesh>
      {[-1.12, 1.12].map((z) => (
        <mesh
          key={z}
          position={[0, 0.015, z]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[6.8, 0.25, 1]}
        >
          <circleGeometry args={[0.6, 24]} />
          <meshBasicMaterial color={colors.path} />
        </mesh>
      ))}
      {(
        [
          [-4.3, 0.2, 0.78],
          [4.3, -0.42, 0.93],
          [3.67, 2.72, 0.57],
          [-2.5, -2.91, 0.49],
        ] as const
      ).map(([x, z, h], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 0.15, 0]}>
            <cylinderGeometry args={[0.055, 0.075, 0.3, 5]} />
            <meshLambertMaterial color={colors.pet} />
          </mesh>
          <mesh position={[0, h * 0.55, 0]} rotation={[0, i, 0]}>
            <coneGeometry args={[h * 0.42, h * 0.85, 5]} />
            <meshLambertMaterial color={colors.tree} flatShading />
          </mesh>
        </group>
      ))}
      {(
        [
          [-3.85, -0.9, 0.31],
          [4.5, 0.65, 0.38],
          [-3.4, 2.53, 0.24],
          [3.95, -2.62, 0.22],
        ] as const
      ).map(([x, z, r], i) => (
        <mesh
          key={i}
          position={[x, r * 0.18, z]}
          rotation={[0.35, i, 0.5]}
          scale={[1.2, 0.72, 0.85]}
        >
          <icosahedronGeometry args={[r, 0]} />
          <meshLambertMaterial color={colors.rock[i]} flatShading />
        </mesh>
      ))}
      <mesh position={[0.3, -3.55, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[4, 1.7, 1]}>
        <circleGeometry args={[1, 32]} />
        <meshBasicMaterial color={colors.ink} transparent opacity={0.09} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Station({
  lane,
  selected,
  colors,
  onSelect,
  onHover,
}: {
  lane: IslandStation;
  selected: boolean;
  colors: Palette;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  const lab = lane.kind === "lab";
  const pet = lane.kind === "pet";
  const roof = lab ? colors.lab : pet || lane.kind === "bb_builder" ? colors.pet : colors.roofs;
  const ringSegments = Math.max(1, Math.ceil(36 * lane.progress));

  return (
    <group
      position={[lane.x, 0.06, lane.z]}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(lane.id);
      }}
      onPointerOver={(event) => {
        event.stopPropagation();
        onHover(lane.id);
      }}
      onPointerOut={(event) => {
        if (!event.intersections.some((hit) => hit.eventObject === event.eventObject))
          onHover(null);
      }}
    >
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.745, 32]} />
        <meshBasicMaterial color={colors.ink} />
      </mesh>
      {lane.progress > 0 && (
        <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
          <ringGeometry
            args={[selected ? 0.635 : 0.66, 0.722, ringSegments, 1, 0, Math.PI * 2 * lane.progress]}
          />
          <meshBasicMaterial color={lane.ready ? colors.accent : "#f4eed7"} />
        </mesh>
      )}
      {lane.ready && (
        <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.575, 0.775, 32]} />
          <meshBasicMaterial color={colors.accent} transparent opacity={0.23} depthWrite={false} />
        </mesh>
      )}
      {selected && (
        <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.8, 0.827, 36]} />
          <meshBasicMaterial color="#fff3ce" />
        </mesh>
      )}
      <group rotation={[0, -0.18, 0]}>
        <mesh position={[0, 0.24, 0]}>
          {lab ? (
            <cylinderGeometry args={[0.33, 0.42, 0.48, 6]} />
          ) : (
            <boxGeometry args={[0.73, 0.48, 0.62]} />
          )}
          <meshLambertMaterial color={colors.walls} />
        </mesh>
        <mesh
          position={[0, lab ? 0.64 : 0.58, 0]}
          rotation={[0, lab ? Math.PI / 6 : Math.PI / 4, 0]}
        >
          {lab ? (
            <cylinderGeometry args={[0.14, 0.39, 0.42, 6]} />
          ) : pet ? (
            <cylinderGeometry args={[0.34, 0.53, 0.32, 6]} />
          ) : (
            <coneGeometry args={[0.61, 0.42, 4]} />
          )}
          <meshLambertMaterial color={roof} flatShading />
        </mesh>
        {lab && (
          <mesh position={[0, 0.89, 0]}>
            <icosahedronGeometry args={[0.125, 0]} />
            <meshBasicMaterial color={colors.accent} />
          </mesh>
        )}
        <mesh position={[0, 0.145, 0.327]}>
          <boxGeometry args={[0.19, 0.27, 0.03]} />
          <meshLambertMaterial color={colors.ink} />
        </mesh>
        {lane.ready && (
          <mesh position={[0.235, 0.293, 0.324]}>
            <boxGeometry args={[0.1, 0.115, 0.038]} />
            <meshBasicMaterial color={colors.accent} />
          </mesh>
        )}
      </group>
    </group>
  );
}

function CameraRig({
  station,
  active,
  onReady,
}: {
  station?: IslandStation;
  active: boolean;
  onReady: () => void;
}) {
  const { get, size, invalidate, setFrameloop } = useThree();
  const initial = useRef(true);
  const presented = useRef(false);
  const x = (station?.x ?? 0) * 0.24;
  const z = (station?.z ?? 0) * 0.22;
  const target = useMemo(() => new Vector3(x, 8.15, 12.8 + z), [x, z]);
  const lookAt = useMemo(() => new Vector3(0, -0.42, 0), []);

  useEffect(() => {
    setFrameloop(active ? "demand" : "never");
  }, [active, setFrameloop]);

  useEffect(() => {
    const { camera } = get();
    if ("zoom" in camera) {
      camera.zoom = Math.min(size.width / 11.8, size.height / 7.9);
      camera.updateProjectionMatrix();
    }
    if (initial.current) {
      camera.position.copy(target);
      camera.lookAt(x, -0.42, z);
      initial.current = false;
    }
    invalidate();
  }, [get, invalidate, size.width, size.height, target, x, z]);

  useFrame(({ camera }, dt) => {
    if (camera.position.distanceToSquared(target) > 0.00001) {
      const blend = 1 - Math.exp(-Math.min(dt || 0.016, 0.032) * 17);
      camera.position.lerp(target, blend);
      lookAt.set(camera.position.x, -0.42, camera.position.z - 12.8);
      camera.lookAt(lookAt);
      invalidate();
    }
    if (!presented.current) {
      presented.current = true;
      requestAnimationFrame(onReady);
    }
  });
  return null;
}

function IslandWorld({ stations, selected, night, active, onReady, onSelect }: SceneProps) {
  const [hover, setHover] = useState<string | null>(null);
  const canvas = useThree((state) => state.gl.domElement);
  useCursor(hover !== null, "pointer", "auto", canvas);
  const colors = useMemo(() => islandPalette(night), [night]);
  return (
    <>
      <ambientLight intensity={night ? 1.08 : 1.75} />
      <directionalLight
        position={[-4, 7, 5]}
        intensity={night ? 1.16 : 1.7}
        color={night ? "#bfd9fb" : "#fff0ca"}
      />
      <Terrain colors={colors} />
      {stations.map((lane) => (
        <Station
          key={lane.id}
          lane={lane}
          colors={colors}
          selected={lane.id === selected}
          onSelect={onSelect}
          onHover={setHover}
        />
      ))}
      <CameraRig
        station={stations.find((lane) => lane.id === selected)}
        active={active}
        onReady={onReady}
      />
    </>
  );
}

export default function IslandScene(props: SceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [root, setRoot] = useState<ReconcilerRoot<HTMLCanvasElement> | null>(null);
  const onFailure = useEffectEvent(() => props.onFailure());

  useEffect(() => {
    const canvas = canvasRef.current;
    const frame = canvas?.parentElement;
    if (!canvas || !frame) return;
    const sceneRoot = createRoot(canvas);
    let cancelled = false;
    const fit = () => {
      const { width, height, top, left } = frame.getBoundingClientRect();
      return { width, height, top, left };
    };
    const lost = (event: Event) => {
      event.preventDefault();
      onFailure();
    };
    canvas.addEventListener("webglcontextlost", lost);
    let applySize: (() => void) | undefined;
    const resize = new ResizeObserver(() => applySize?.());
    void sceneRoot
      .configure({
        gl: { antialias: true, alpha: true, powerPreference: "low-power" },
        flat: true,
        orthographic: true,
        camera: { position: [0, 8.15, 12.8], near: 0.1, far: 45 },
        frameloop: "never",
        events,
        dpr: [1, 2],
        size: fit(),
        onCreated: ({ setSize }) => {
          applySize = () => {
            const { width, height, top, left } = fit();
            setSize(width, height, top, left);
          };
          applySize();
        },
      })
      .then(
        () => {
          if (cancelled) return;
          setRoot(sceneRoot);
          resize.observe(frame);
        },
        () => {
          if (!cancelled) onFailure();
        },
      );
    return () => {
      cancelled = true;
      resize.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      sceneRoot.unmount();
    };
  }, []);

  useEffect(() => {
    root?.render(<IslandWorld {...props} />);
  }, [root, props]);

  return (
    <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" aria-hidden="true" />
  );
}

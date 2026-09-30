/**
 * "model" — a GLTF/GLB from public/models/<file> on a slow turntable.
 *
 * props: {src?: string, rotateDeg?: number = 60, scale?: number = 1, enterAt?: number}
 *   src        file under public/ — "models/robot.glb". Omit (or fail to load) → a procedural
 *              torus-knot stand-in, so the item never renders empty or crashes the render.
 *   rotateDeg  total turntable rotation across the item's life
 *   scale      multiplier on the auto-fit size (model is centred and normalised to ~3.4 units)
 *   enterAt    absolute second the model pops in (default: item start)
 */
import React, {useEffect, useMemo, useState} from 'react';
import {interpolate, spring, staticFile, useCurrentFrame, useDelayRender, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {StageComponentProps} from '../../Stage';
import {Scene3D, Shell, clampOpt, easeInOutSin, fitDistance, mixHex, orbitCamera, useCamera, useGlowTexture} from './kit';

const FOV = 28;
const TARGET_SIZE = 3.4;

function useGltf(src: string | undefined): THREE.Object3D | null {
  const {delayRender, continueRender} = useDelayRender();
  const [obj, setObj] = useState<THREE.Object3D | null>(null);
  const [handle] = useState(() => (src ? delayRender(`model: loading ${src}`) : null));
  useEffect(() => {
    if (!src || handle === null) return;
    let alive = true;
    new GLTFLoader().load(
      staticFile(src),
      (g) => {
        if (alive) setObj(g.scene);
        continueRender(handle);
      },
      undefined,
      (err) => {
        console.error(`[model] could not load ${src}`, err);
        continueRender(handle);
      },
    );
    return () => {
      alive = false;
    };
  }, [src, handle, continueRender]);
  return obj;
}

/** centre + normalise to TARGET_SIZE, cast/receive shadows */
function prepare(o: THREE.Object3D): {obj: THREE.Object3D; k: number} {
  const box = new THREE.Box3().setFromObject(o);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  o.position.sub(centre);
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  return {obj: o, k: TARGET_SIZE / Math.max(size.x, size.y, size.z, 1e-6)};
}

export const Model: React.FC<StageComponentProps> = ({total, cueFrame, region, accent, props}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {w, h} = region;
  const src: string | undefined = props.src;
  const userScale: number = props.scale ?? 1;
  const rotateDeg: number = props.rotateDeg ?? 60;
  const enterF = props.enterAt == null ? 0 : cueFrame(props.enterAt);

  const loaded = useGltf(src);
  const prepared = useMemo(() => (loaded ? prepare(loaded) : null), [loaded]);
  const glow = useGlowTexture();

  const cam = useCamera(w, h, FOV);
  orbitCamera(cam, [0, 0, 0], fitDistance(FOV, w / h, 6.6), 0, 10);

  const s = spring({frame: f - enterF, fps, config: {damping: 14, stiffness: 120, mass: 0.9}});
  const yaw = 0.45 + (interpolate(f, [0, total], [0, rotateDeg], {...clampOpt, easing: easeInOutSin}) * Math.PI) / 180;
  const sc = s * userScale;

  return (
    <Shell region={region} total={total}>
      <Scene3D w={w} h={h} cam={cam} env={0.9}>
        <hemisphereLight args={['#e6ecf7', '#0e1014', 0.5]} />
        <directionalLight
          position={[4, 8, 7]}
          intensity={2.6}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-5}
          shadow-camera-right={5}
          shadow-camera-top={5}
          shadow-camera-bottom={-5}
          shadow-camera-near={1}
          shadow-camera-far={30}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-6, 3, -6]} intensity={3.0} color="#dbe6ff" />
        <directionalLight position={[6, 1, -4]} intensity={1.4} color="#ffd9bd" />
        {/* accent aura */}
        <sprite position={[0, 0, -2]} scale={[8 * s, 8 * s, 1]}>
          <spriteMaterial map={glow} color={accent} transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} />
        </sprite>
        <group rotation={[0, yaw, 0]} scale={sc}>
          {prepared ? (
            <group scale={prepared.k}>
              <primitive object={prepared.obj} />
            </group>
          ) : (
            <mesh castShadow receiveShadow>
              <torusKnotGeometry args={[1, 0.34, 220, 32, 2, 3]} />
              <meshPhysicalMaterial color={mixHex(accent, '#ffffff', 0.15)} metalness={0.9} roughness={0.2} clearcoat={0.8} clearcoatRoughness={0.15} envMapIntensity={1.6} />
            </mesh>
          )}
        </group>
      </Scene3D>
    </Shell>
  );
};

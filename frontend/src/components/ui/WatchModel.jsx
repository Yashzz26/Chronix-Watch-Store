import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useLoader, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

function Watch({ onReady, visible, reducedMotion, stage }) {
  const { scene } = useLoader(GLTFLoader, '/homewatch.glb');
  const pivot = useRef(null);
  const inspected = useRef(false);
  const invalidate = useThree((state) => state.invalidate);
  const { center, scale } = useMemo(() => {
    const box = new Box3().setFromObject(scene);
    const size = box.getSize(new Vector3());
    return {
      center: box.getCenter(new Vector3()).toArray().map(value => -value),
      scale: 2 / Math.max(size.x, size.y, size.z, Number.EPSILON),
    };
  }, [scene]);

  useEffect(() => {
    onReady();
  }, [onReady]);

  useEffect(() => {
    if (!visible || reducedMotion) return;
    let frame = 0;
    const updateAngle = () => {
      frame = 0;
      if (inspected.current || !stage.current || !pivot.current) return;
      const { top, height } = stage.current.getBoundingClientRect();
      if (!height) return;
      const angle = Math.max(0, Math.min(1, -top / height)) * 0.65;
      if (pivot.current.rotation.y === angle) return;
      pivot.current.rotation.y = angle;
      invalidate();
    };
    const onScroll = () => {
      if (!frame && !inspected.current) frame = requestAnimationFrame(updateAngle);
    };
    updateAngle();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [invalidate, reducedMotion, stage, visible]);

  useEffect(() => {
    if (!visible) return;
    const viewport = stage.current.querySelector('.home-hero__interactive');
    const turnWatch = (event) => {
      const direction = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[event.key];
      if (!direction || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      inspected.current = true;
      const rotation = pivot.current.rotation;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') rotation.y += direction * 0.15;
      else rotation.x = Math.max(-0.6, Math.min(0.6, rotation.x + direction * 0.1));
      invalidate();
    };
    viewport.addEventListener('keydown', turnWatch);
    return () => viewport.removeEventListener('keydown', turnWatch);
  }, [invalidate, stage, visible]);

  return (
    <>
      <group ref={pivot} scale={scale}>
        <primitive object={scene} position={center} />
      </group>
      <OrbitControls
        onStart={() => { inspected.current = true; }}
        enabled={visible}
        enablePan={false}
        enableZoom={false}
        enableDamping={!reducedMotion}
        minPolarAngle={Math.PI / 4}
        maxPolarAngle={Math.PI / 1.5}
      />
    </>
  );
}

export default function WatchModel({ onReady, visible, reducedMotion, stage }) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={visible ? 'demand' : 'never'}
      camera={{ position: [0, 0, 3.9], fov: 42, near: 0.1, far: 30 }}
      aria-label="Interactive watch. Drag to turn the watch."
    >
      <ambientLight intensity={0.55} />
      <directionalLight position={[4, 6, 5]} intensity={2} />
      <directionalLight position={[-4, 1, 2]} intensity={0.75} color="#e5edf5" />
      <directionalLight position={[1, 4, -4]} intensity={1.8} color="#eed9b7" />
      <Suspense fallback={null}>
        <Watch onReady={onReady} visible={visible} reducedMotion={reducedMotion} stage={stage} />
      </Suspense>
    </Canvas>
  );
}

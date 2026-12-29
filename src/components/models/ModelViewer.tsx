import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { useOnScreen, useReducedMotion } from "../../hooks/useAmbientMotion";
import { reportError } from "../../services/errorReporter";

/** Room left around the model when it is framed. */
const BREATHING_SPACE = 0.85;
const SPIN_SPEED = 1.4;
/** Without a known front, the first view stands a little to the side, in degrees. */
const SIDE_STEP = 20;
const UP = new THREE.Vector3(0, 1, 0);

type Stage = {
  controls: OrbitControls;
  mixer: THREE.AnimationMixer;
  clips: THREE.AnimationClip[];
  run: (running: boolean) => void;
  reset: () => void;
};

function disposeOf(root: THREE.Object3D) {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry.dispose();
    for (const material of [node.material].flat() as THREE.Material[]) {
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
      material.dispose();
    }
  });
}

/** Models built from photos come out shiny, which fur and feathers are not. */
function unpolish(root: THREE.Object3D) {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh && node.material instanceof THREE.MeshStandardMaterial) {
      node.material.roughness = 1;
      node.material.metalness = 0;
      node.material.roughnessMap = null;
      node.material.metalnessMap = null;
    }
  });
}

/** Shows a GLB that can be turned, zoomed and, when it has them, played through its movements. */
export function ModelViewer({ file, label, front, matte = false, className = "" }: { file: Blob; label: string; front?: number; matte?: boolean; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [frameRef, onScreen] = useOnScreen<HTMLDivElement>();
  const reducedMotion = useReducedMotion();
  const [stage, setStage] = useState<Stage | null>(null);
  const [failed, setFailed] = useState(false);
  const [spinning, setSpinning] = useState(!reducedMotion);
  const [clip, setClip] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    const frame = frameRef.current;
    if (!canvas || !frame) return;
    let active = true;
    let loaded: THREE.Object3D | null = null;
    setStage(null);
    setFailed(false);
    setClip(0);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    const scene = new THREE.Scene();
    const generator = new THREE.PMREMGenerator(renderer);
    const surroundings = generator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = surroundings.texture;
    scene.environmentIntensity = 0.7;
    const sun = new THREE.DirectionalLight(0xfff3dd, 1.1);
    sun.position.set(2, 4, 3);
    scene.add(sun);

    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.autoRotateSpeed = SPIN_SPEED;
    controls.addEventListener("start", () => setSpinning(false));

    const fit = () => {
      const { clientWidth, clientHeight } = frame;
      if (!clientWidth || !clientHeight) return;
      renderer.setSize(clientWidth, clientHeight, false);
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };
    const resizing = new ResizeObserver(fit);
    resizing.observe(frame);

    // Left to itself the loader finds its decoder only in production builds.
    const draco = new DRACOLoader().setDecoderPath("/draco/");
    const loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
    file
      .arrayBuffer()
      .then((bytes) => loader.parseAsync(bytes, ""))
      .then((gltf) => {
        if (!active) {
          disposeOf(gltf.scene);
          return;
        }
        loaded = gltf.scene;
        if (matte) unpolish(loaded);
        // Files use any unit, from millimetres to metres, so every model is brought to one size.
        const box = new THREE.Box3().setFromObject(loaded);
        const size = box.getSize(new THREE.Vector3());
        const scale = 1 / Math.max(size.x, size.y, size.z, 1e-6);
        const holder = new THREE.Group();
        loaded.position.sub(box.getCenter(new THREE.Vector3()));
        holder.add(loaded);
        holder.scale.setScalar(scale);
        scene.add(holder);

        const radius = (size.length() * scale) / 2;
        const reset = () => {
          const narrow = Math.min(1, camera.aspect);
          const distance = (radius * BREATHING_SPACE) / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) / narrow;
          camera.position.set(0, 0.25, 1).normalize().multiplyScalar(distance).applyAxisAngle(UP, THREE.MathUtils.degToRad(front ?? SIDE_STEP));
          controls.target.set(0, 0, 0);
          controls.minDistance = radius * 0.4;
          controls.maxDistance = distance * 3;
          controls.update();
        };
        fit();
        reset();
        const mixer = new THREE.AnimationMixer(loaded);
        const timer = new THREE.Timer();
        const draw = () => {
          timer.update();
          mixer.update(Math.min(timer.getDelta(), 0.1));
          controls.update();
          renderer.render(scene, camera);
        };
        draw();
        setStage({ controls, mixer, clips: gltf.animations, reset, run: (running) => renderer.setAnimationLoop(running ? draw : null) });
      })
      .catch((error) => {
        if (!active) return;
        reportError(`Could not open the model "${label}"`, error);
        setFailed(true);
      });

    return () => {
      active = false;
      renderer.setAnimationLoop(null);
      resizing.disconnect();
      controls.dispose();
      draco.dispose();
      surroundings.dispose();
      generator.dispose();
      if (loaded) disposeOf(loaded);
      renderer.dispose();
    };
    // The rest describes the file, and never changes without it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  useEffect(() => stage?.run(onScreen), [stage, onScreen]);

  useEffect(() => {
    if (stage) stage.controls.autoRotate = spinning;
  }, [stage, spinning]);

  useEffect(() => {
    const chosen = stage?.clips[clip];
    if (!stage || !chosen) return;
    const action = stage.mixer.clipAction(chosen);
    action.reset().fadeIn(0.3).play();
    return () => void action.fadeOut(0.3);
  }, [stage, clip]);

  return (
    <div ref={frameRef} className={`relative overflow-hidden ${className}`} aria-busy={!stage && !failed}>
      <canvas ref={canvasRef} role="img" aria-label={`3D model: ${label}. Drag to turn it, scroll to zoom.`} className="absolute inset-0 h-full w-full cursor-grab touch-none active:cursor-grabbing" />
      {!stage && (
        <p role="status" className="absolute inset-0 flex items-center justify-center px-6 text-center text-[0.96rem]">
          {failed ? "This model could not be opened." : "Opening the model"}
        </p>
      )}
      {stage && (
        <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-1.5 py-1 shadow-[var(--shadow-panel)]">
          {stage.clips.length > 1 && (
            <select aria-label="Movement" value={clip} onChange={(event) => setClip(Number(event.target.value))} className="max-w-[10rem] cursor-pointer bg-transparent px-2 text-[0.84rem]">
              {stage.clips.map((option, i) => (
                <option key={option.uuid} value={i}>
                  {option.name || `Movement ${i + 1}`}
                </option>
              ))}
            </select>
          )}
          <button type="button" onClick={() => setSpinning((on) => !on)} aria-label={spinning ? "Stop turning" : "Turn slowly"} title={spinning ? "Stop turning" : "Turn slowly"} className="quiet-button">
            {spinning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <button type="button" onClick={() => stage.reset()} aria-label="Back to the first view" title="Back to the first view" className="quiet-button">
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

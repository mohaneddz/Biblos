import { useEffect, useRef, useState } from "react";
import { ChevronUp, Pause, Play, RotateCcw } from "lucide-react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import {
  getModelEnvironment,
  MODEL_ENVIRONMENTS,
  type ModelEnvironmentId,
} from "../../data/modelEnvironments";
import { useOnScreen, useReducedMotion } from "../../hooks/useAmbientMotion";
import { reportError } from "../../services/errorReporter";
import { SPLATS_TYPE } from "../../services/models/localModeller";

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
  applyEnvironment: (envId: ModelEnvironmentId) => void;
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

type Opened = { object: THREE.Object3D; box: THREE.Box3; clips: THREE.AnimationClip[]; close: () => void };

async function openMesh(file: Blob, matte: boolean): Promise<Opened> {
  // Left to itself the loader finds its decoder only in production builds.
  const draco = new DRACOLoader().setDecoderPath("/draco/");
  try {
    const gltf = await new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder).parseAsync(await file.arrayBuffer(), "");
    if (matte) unpolish(gltf.scene);
    return { object: gltf.scene, box: new THREE.Box3().setFromObject(gltf.scene), clips: gltf.animations, close: () => disposeOf(gltf.scene) };
  } finally {
    draco.dispose();
  }
}

async function openSplats(file: Blob, renderer: THREE.WebGLRenderer): Promise<Opened> {
  // The splat renderer is large, and most models are meshes.
  const { SparkRenderer, SplatFileType, SplatMesh } = await import("@sparkjsdev/spark");
  const splats = new SplatMesh({ fileBytes: await file.arrayBuffer(), fileType: SplatFileType.PLY });
  await splats.initialized;
  // Splat files are written with y pointing down.
  splats.rotation.x = Math.PI;
  splats.updateMatrixWorld();
  const spark = new SparkRenderer({ renderer });
  const object = new THREE.Group().add(spark, splats);
  return {
    object,
    box: splats.getBoundingBox(true).applyMatrix4(splats.matrixWorld),
    clips: [],
    close: () => {
      splats.dispose();
      spark.dispose();
    },
  };
}

/** Shows a mesh or a cloud of splats that can be turned, zoomed, placed in a 360° HDR biome, and animated. */
export function ModelViewer({
  file,
  label,
  front,
  matte = false,
  defaultEnvironment = "studio",
  className = "",
}: {
  file: Blob;
  label: string;
  front?: number;
  matte?: boolean;
  defaultEnvironment?: ModelEnvironmentId;
  className?: string;
}) {
  const holderRef = useRef<HTMLDivElement>(null);
  const [frameRef, onScreen] = useOnScreen<HTMLDivElement>();
  const reducedMotion = useReducedMotion();
  const [stage, setStage] = useState<Stage | null>(null);
  const [failed, setFailed] = useState(false);
  const [spinning, setSpinning] = useState(!reducedMotion);
  const [clip, setClip] = useState(0);
  const [envId, setEnvId] = useState<ModelEnvironmentId>(defaultEnvironment);
  const [envMenuOpen, setEnvMenuOpen] = useState(false);
  const [envLoading, setEnvLoading] = useState(false);

  useEffect(() => {
    setEnvId(defaultEnvironment);
  }, [defaultEnvironment, file]);

  useEffect(() => {
    const holder = holderRef.current;
    const frame = frameRef.current;
    if (!holder || !frame) return;
    let active = true;
    let opened: Opened | null = null;
    const splats = file.type === SPLATS_TYPE;
    setStage(null);
    setFailed(false);
    setClip(0);

    // Smoothing edges does nothing for splats and slows them down, and a canvas cannot change its mind later.
    const renderer = new THREE.WebGLRenderer({ antialias: !splats, alpha: true });
    const canvas = renderer.domElement;
    canvas.className = "absolute inset-0 h-full w-full cursor-grab touch-none active:cursor-grabbing";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", `3D model: ${label}. Drag to turn it, scroll to zoom.`);
    holder.append(canvas);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // Splats carry the colours of the photo, light included.
    renderer.toneMapping = splats ? THREE.NoToneMapping : THREE.NeutralToneMapping;
    const scene = new THREE.Scene();
    const generator = new THREE.PMREMGenerator(renderer);
    generator.compileEquirectangularShader();
    const studioTarget = generator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = studioTarget.texture;
    scene.environmentIntensity = 0.7;
    const sun = new THREE.DirectionalLight(0xfff3dd, 1.1);
    sun.position.set(2, 4, 3);
    scene.add(sun);

    const rgbeLoader = new RGBELoader();
    const hdrCache = new Map<string, { equirect: THREE.DataTexture; pmrem: THREE.WebGLRenderTarget }>();
    let envRequestId = 0;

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

    const applyEnvironment = (nextId: ModelEnvironmentId) => {
      const env = getModelEnvironment(nextId);
      const token = ++envRequestId;
      sun.color.setHex(env.sunColor);
      sun.intensity = env.sunIntensity;
      scene.environmentIntensity = env.envIntensity;

      if (!env.hdrUrl) {
        setEnvLoading(false);
        scene.background = null;
        scene.backgroundBlurriness = 0;
        scene.backgroundIntensity = 1;
        scene.environment = studioTarget.texture;
        renderer.render(scene, camera);
        return;
      }

      const cached = hdrCache.get(env.hdrUrl);
      if (cached) {
        setEnvLoading(false);
        scene.background = cached.equirect;
        scene.backgroundBlurriness = env.bgBlur;
        scene.backgroundIntensity = env.bgIntensity;
        scene.environment = cached.pmrem.texture;
        renderer.render(scene, camera);
        return;
      }

      setEnvLoading(true);
      rgbeLoader.load(
        env.hdrUrl,
        (texture) => {
          if (!active) {
            texture.dispose();
            return;
          }
          texture.mapping = THREE.EquirectangularReflectionMapping;
          const pmrem = generator.fromEquirectangular(texture);
          hdrCache.set(env.hdrUrl!, { equirect: texture, pmrem });
          if (token !== envRequestId) return;
          setEnvLoading(false);
          scene.background = texture;
          scene.backgroundBlurriness = env.bgBlur;
          scene.backgroundIntensity = env.bgIntensity;
          scene.environment = pmrem.texture;
          renderer.render(scene, camera);
        },
        undefined,
        () => {
          if (!active || token !== envRequestId) return;
          setEnvLoading(false);
          scene.background = null;
          scene.environment = studioTarget.texture;
          renderer.render(scene, camera);
        },
      );
    };

    (splats ? openSplats(file, renderer) : openMesh(file, matte))
      .then((found) => {
        if (!active) {
          found.close();
          return;
        }
        opened = found;
        const { object, box, clips } = found;
        // Files use any unit, from millimetres to metres, so every model is brought to one size.
        const size = box.getSize(new THREE.Vector3());
        const scale = 1 / Math.max(size.x, size.y, size.z, 1e-6);
        const stand = new THREE.Group();
        object.position.sub(box.getCenter(new THREE.Vector3()));
        stand.add(object);
        stand.scale.setScalar(scale);
        scene.add(stand);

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
        const mixer = new THREE.AnimationMixer(object);
        const timer = new THREE.Timer();
        const draw = () => {
          timer.update();
          mixer.update(Math.min(timer.getDelta(), 0.1));
          controls.update();
          renderer.render(scene, camera);
        };
        draw();
        setStage({ controls, mixer, clips, reset, applyEnvironment, run: (running) => renderer.setAnimationLoop(running ? draw : null) });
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
      studioTarget.dispose();
      for (const entry of hdrCache.values()) {
        entry.equirect.dispose();
        entry.pmrem.dispose();
      }
      hdrCache.clear();
      generator.dispose();
      opened?.close();
      renderer.dispose();
      canvas.remove();
    };
    // The rest describes the file, and never changes without it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file]);

  useEffect(() => stage?.run(onScreen), [stage, onScreen]);

  useEffect(() => {
    if (stage) stage.controls.autoRotate = spinning;
  }, [stage, spinning]);

  useEffect(() => {
    if (stage) stage.applyEnvironment(envId);
  }, [stage, envId]);

  useEffect(() => {
    const chosen = stage?.clips[clip];
    if (!stage || !chosen) return;
    const action = stage.mixer.clipAction(chosen);
    action.reset().fadeIn(0.3).play();
    return () => void action.fadeOut(0.3);
  }, [stage, clip]);

  const activeEnv = getModelEnvironment(envId);

  return (
    <div ref={frameRef} className={`relative overflow-hidden ${className}`} aria-busy={!stage && !failed}>
      <div ref={holderRef} className="absolute inset-0" />
      {!stage && (
        <p role="status" className="absolute inset-0 flex items-center justify-center px-6 text-center text-[0.96rem]">
          {failed ? "This model could not be opened." : "Opening the model"}
        </p>
      )}
      {stage && (
        <>
          <div className="absolute bottom-3 left-3 z-10">
            {envMenuOpen && (
              <div
                role="listbox"
                aria-label="3D HDR environment"
                className="mb-2 grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-1.5 shadow-[var(--shadow-panel)] backdrop-blur-md"
              >
                {MODEL_ENVIRONMENTS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    role="option"
                    aria-selected={option.id === envId}
                    onClick={() => {
                      setEnvId(option.id);
                      setEnvMenuOpen(false);
                    }}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[0.82rem] font-medium transition ${
                      option.id === envId
                        ? "bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]"
                        : "text-[var(--ink-primary)] hover:bg-[var(--bg-surface-muted)]"
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                      style={{ background: option.swatch }}
                    />
                    <span>{option.label}</span>
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => setEnvMenuOpen((open) => !open)}
              aria-expanded={envMenuOpen}
              title={activeEnv.sourceLabel ?? "Clean studio lighting"}
              className="flex cursor-pointer items-center gap-2 rounded-full bg-[var(--bg-surface)]/92 px-3 py-1.5 text-[0.82rem] font-medium text-[var(--ink-primary)] shadow-[var(--shadow-panel)] backdrop-blur-md transition hover:bg-[var(--bg-surface)]"
            >
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                style={{ background: activeEnv.swatch }}
              />
              <span>{envLoading ? "Loading…" : activeEnv.label}</span>
              <ChevronUp className={`h-3.5 w-3.5 opacity-60 transition-transform ${envMenuOpen ? "rotate-180" : ""}`} />
            </button>
          </div>

          <div className="absolute bottom-3 right-3 z-10 flex items-center gap-1 rounded-full bg-[var(--bg-surface)]/92 px-1.5 py-1 shadow-[var(--shadow-panel)] backdrop-blur-md">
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
        </>
      )}
    </div>
  );
}

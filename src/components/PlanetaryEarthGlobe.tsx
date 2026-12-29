import { useEffect, useRef, useState } from "react";

export type GlobeHotspot = {
  id: string;
  label: string;
  lat: number;
  lon: number;
  color?: string;
};

export type PlanetaryEarthGlobeProps = {
  /** Target latitude/longitude to smoothly rotate toward (e.g. when hovering a habitat or selecting a continent). */
  focusTarget?: { lat: number; lon: number } | null;
  /** Optional habitat/region beacons drawn cleanly onto the visible hemisphere. */
  hotspots?: GlobeHotspot[];
  /** Active hotspot group highlight color (CSS hex). */
  highlightColor?: string;
  /** Slow idle eastward spin in radians/sec (disabled automatically under prefers-reduced-motion). */
  idleSpinSpeed?: number;
  /** Initial camera latitude/longitude before any interaction. */
  initialView?: { lat: number; lon: number };
  /** Extra CSS classes for the outer square/responsive container. */
  className?: string;
  /** Optional click callback (only fires when user clicks without dragging). */
  onClickGlobe?: () => void;
  /** Optional accessible label. */
  ariaLabel?: string;
};

const EARTH_TEXTURE_URL = "/asset-pack/planet/earth_equirectangular_nasa.webp";
const STATIC_FALLBACK_URL = "/asset-pack/planet/earth_globe.webp?v=nasa";

const VERTEX_SHADER_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

/**
 * Ray-sphere GPU Earth renderer:
 * - Zero triangle-tessellation edges (mathematically perfect smooth silhouette at any HiDPI zoom)
 * - Authentic NASA Blue Marble equirectangular albedo texture
 * - Gentle sunlit procedural wispy clouds + ocean specular glint + Rayleigh sky-blue atmospheric limb
 * - Transparent alpha background so Earth floats directly on warm ivory or nocturnal canvas
 */
const FRAGMENT_SHADER_SRC = `
precision highp float;

varying vec2 v_uv;
uniform sampler2D u_tex;
uniform float u_lon;
uniform float u_lat;
uniform float u_time;
uniform float u_hasFocus;
uniform vec3 u_focusDir;
uniform vec3 u_accentColor;

const float PI = 3.14159265359;

// Fast lightweight 3D hash noise for subtle high-altitude wispy clouds
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
        mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
        mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}

float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise3(p);
    p = p * 2.15 + vec3(1.7, 9.2, 4.1);
    a *= 0.5;
  }
  return v;
}

mat3 rotY(float a) {
  float c = cos(a), s = sin(a);
  return mat3(c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c);
}

mat3 rotX(float a) {
  float c = cos(a), s = sin(a);
  return mat3(1.0, 0.0, 0.0, 0.0, c, -s, 0.0, s, c);
}

void main() {
  // Radius leaves subtle room for outer Rayleigh atmosphere glow
  const float R = 0.945;
  vec2 p = v_uv;
  float r2 = dot(p, p);
  float dist = sqrt(r2);

  // Soft outer atmospheric scattering halo outside the solid disc
  if (dist >= R) {
    float halo = exp(-(dist - R) * 26.0) * 0.42;
    if (halo < 0.004) discard;
    vec3 skyHalo = vec3(0.42, 0.68, 0.96);
    gl_FragColor = vec4(skyHalo * halo, halo);
    return;
  }

  // Exact sphere surface point & normal in camera space
  float z = sqrt(max(0.0, R * R - r2));
  vec3 nCam = normalize(vec3(p.x, p.y, z));

  // Rotate into Earth geographic frame (lat tilt + lon spin)
  vec3 nWorld = rotY(-u_lon) * (rotX(u_lat) * nCam);

  // Equirectangular UV mapping (lon in [-PI, PI], lat in [-PI/2, PI/2])
  float lon = atan(nWorld.x, nWorld.z);
  float lat = asin(clamp(nWorld.y, -1.0, 1.0));
  vec2 texUv = vec2(0.5 + lon / (2.0 * PI), 0.5 - lat / PI);

  vec3 albedo = texture2D(u_tex, texUv).rgb;

  // Lift deep blue oceans slightly to match crisp editorial satellite imagery
  float oceanMask = smoothstep(0.06, 0.24, albedo.b - max(albedo.r, albedo.g) * 0.85);
  albedo = mix(albedo, albedo * vec3(0.95, 1.18, 1.38) + vec3(0.01, 0.05, 0.11), oceanMask * 0.72);
  // Warm lush lift on landmasses
  albedo = mix(albedo, pow(albedo, vec3(0.93)) * vec3(1.04, 1.06, 0.98), 1.0 - oceanMask);

  // Delicate drifting cloud layer (keeps continents razor-clear)
  vec3 cloudCoord = nWorld * vec3(3.4, 4.6, 3.4) + vec3(u_time * 0.018, 0.0, -u_time * 0.011);
  float cloudRaw = fbm(cloudCoord + vec3(fbm(cloudCoord * 1.4) * 0.55));
  float clouds = smoothstep(0.56, 0.82, cloudRaw) * 0.58;
  albedo = mix(albedo, vec3(0.97, 0.98, 1.0), clouds);

  // Soft museum daylight key light from upper-left front + gentle atmospheric fill
  vec3 lightDir = normalize(vec3(-0.48, 0.42, 0.77));
  float ndotl = dot(nCam, lightDir);
  float diffuse = smoothstep(-0.35, 0.95, ndotl);
  float shading = mix(0.46, 1.14, diffuse);

  // Specular glint on sunlit oceans
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 halfVec = normalize(lightDir + viewDir);
  float spec = pow(max(0.0, dot(nCam, halfVec)), 28.0) * oceanMask * (1.0 - clouds) * 0.28;

  // Rayleigh Fresnel atmospheric limb glow inside edge
  float fresnel = pow(1.0 - max(0.0, nCam.z), 3.1);
  vec3 atmoColor = mix(vec3(0.46, 0.74, 0.98), vec3(0.84, 0.93, 1.0), 0.35);

  vec3 color = albedo * shading + vec3(0.92, 0.96, 1.0) * spec;
  color = mix(color, atmoColor, fresnel * 0.56);

  // Subtle glowing geographic highlight ring when hovering/focusing a habitat region
  if (u_hasFocus > 0.5) {
    float ang = acos(clamp(dot(normalize(nWorld), normalize(u_focusDir)), -1.0, 1.0));
    float pulse = 0.03 * sin(u_time * 3.0);
    float ring1 = smoothstep(0.028, 0.0, abs(ang - (0.20 + pulse)));
    float softFill = smoothstep(0.32, 0.0, ang) * 0.22;
    color = mix(color, u_accentColor, clamp(softFill + ring1 * 0.85, 0.0, 0.88));
  }

  // Smooth 1.5px anti-aliased sphere edge
  float edgeAlpha = smoothstep(R, R - 0.008, dist);
  gl_FragColor = vec4(color * edgeAlpha, edgeAlpha);
}
`;

function degToRad(deg: number) {
  return (deg * Math.PI) / 180;
}

function latLonToVec3(latDeg: number, lonDeg: number): [number, number, number] {
  const lat = degToRad(latDeg);
  const lon = degToRad(lonDeg);
  const cosLat = Math.cos(lat);
  return [cosLat * Math.sin(lon), Math.sin(lat), cosLat * Math.cos(lon)];
}

function shortestAngleDelta(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function hexToRgbNorm(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [0.80, 0.35, 0.26];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

/**
 * Reusable GPU-accelerated 3D NASA Blue Marble Earth Globe.
 * - Transparent alpha canvas (integrates organically on light ivory or dark museum canvas)
 * - Slow idle rotation + drag-to-spin with momentum damping
 * - Smooth animated camera transitions when hovering habitats or selecting regions
 * - Pauses automatically when scrolled off-screen; respects prefers-reduced-motion
 * - Automatic static fallback if WebGL is unavailable
 */
export function PlanetaryEarthGlobe({
  focusTarget = null,
  hotspots = [],
  highlightColor = "#CB5A42",
  idleSpinSpeed = 0.085,
  initialView = { lat: 14, lon: -66 },
  className = "",
  onClickGlobe,
  ariaLabel = "Interactive 3D Earth globe",
}: PlanetaryEarthGlobeProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fallbackMode, setFallbackMode] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [projectedPins, setProjectedPins] = useState<
    Array<{ id: string; label: string; x: number; y: number; color: string; opacity: number }>
  >([]);

  const stateRef = useRef({
    lon: degToRad(initialView.lon),
    lat: degToRad(initialView.lat),
    velLon: 0,
    velLat: 0,
    dragging: false,
    moved: false,
    pointerId: -1,
    lastX: 0,
    lastY: 0,
    visible: true,
    reducedMotion: false,
    focusTarget,
    hotspots,
    highlightColor,
    idleSpinSpeed,
  });

  useEffect(() => {
    stateRef.current.focusTarget = focusTarget;
    stateRef.current.hotspots = hotspots;
    stateRef.current.highlightColor = highlightColor;
    stateRef.current.idleSpinSpeed = idleSpinSpeed;
  }, [focusTarget, hotspots, highlightColor, idleSpinSpeed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    stateRef.current.reducedMotion = Boolean(mq?.matches);
    const onMqChange = (e: MediaQueryListEvent) => {
      stateRef.current.reducedMotion = e.matches;
    };
    mq?.addEventListener?.("change", onMqChange);

    const io = new IntersectionObserver(
      (entries) => {
        stateRef.current.visible = Boolean(entries[0]?.isIntersecting);
      },
      { threshold: 0.02 },
    );
    io.observe(container);

    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      powerPreference: "high-performance",
    });

    if (!gl) {
      setFallbackMode(true);
      return () => {
        io.disconnect();
        mq?.removeEventListener?.("change", onMqChange);
      };
    }

    const compileShader = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) {
      setFallbackMode(true);
      return () => {
        io.disconnect();
        mq?.removeEventListener?.("change", onMqChange);
      };
    }

    const program = gl.createProgram();
    if (!program) {
      setFallbackMode(true);
      return () => {
        io.disconnect();
        mq?.removeEventListener?.("change", onMqChange);
      };
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setFallbackMode(true);
      return () => {
        io.disconnect();
        mq?.removeEventListener?.("change", onMqChange);
      };
    }
    gl.useProgram(program);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const posLoc = gl.getAttribLocation(program, "a_pos");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uTex = gl.getUniformLocation(program, "u_tex");
    const uLon = gl.getUniformLocation(program, "u_lon");
    const uLat = gl.getUniformLocation(program, "u_lat");
    const uTime = gl.getUniformLocation(program, "u_time");
    const uHasFocus = gl.getUniformLocation(program, "u_hasFocus");
    const uFocusDir = gl.getUniformLocation(program, "u_focusDir");
    const uAccentColor = gl.getUniformLocation(program, "u_accentColor");

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // Warm oceanic 1x1 seed pixel before image finishes loading
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([24, 62, 112, 255]),
    );

    let textureReady = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (!gl || gl.isContextLost()) return;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      textureReady = true;
    };
    img.onerror = () => {
      setFallbackMode(true);
    };
    img.src = EARTH_TEXTURE_URL;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = Math.max(160, Math.round(Math.min(rect.width, rect.height) * dpr));
      if (canvas.width !== size || canvas.height !== size) {
        canvas.width = size;
        canvas.height = size;
        gl.viewport(0, 0, size, size);
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let pinFrameCounter = 0;

    const projectHotspots = (lonRad: number, latRad: number) => {
      const list = stateRef.current.hotspots;
      if (!list || list.length === 0) {
        setProjectedPins((prev) => (prev.length > 0 ? [] : prev));
        return;
      }
      const R = 0.945;
      const cosLon = Math.cos(lonRad);
      const sinLon = Math.sin(lonRad);
      const cosLat = Math.cos(-latRad);
      const sinLat = Math.sin(-latRad);

      const next: Array<{ id: string; label: string; x: number; y: number; color: string; opacity: number }> = [];
      for (const h of list) {
        const [wx, wy, wz] = latLonToVec3(h.lat, h.lon);
        // Apply inverse of fragment shader rotation: nCam = rotX(-u_lat) * rotY(u_lon) * nWorld
        const x1 = cosLon * wx + sinLon * wz;
        const y1 = wy;
        const z1 = -sinLon * wx + cosLon * wz;

        const cx = x1;
        const cy = cosLat * y1 - sinLat * z1;
        const cz = sinLat * y1 + cosLat * z1;

        if (cz > 0.16) {
          next.push({
            id: h.id,
            label: h.label,
            x: 50 + cx * R * 50,
            y: 50 - cy * R * 50,
            color: h.color ?? stateRef.current.highlightColor,
            opacity: Math.min(1, (cz - 0.16) * 2.2),
          });
        }
      }
      setProjectedPins(next);
    };

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const s = stateRef.current;
      if (!s.visible) return;

      if (!s.reducedMotion) {
        elapsed += dt;
      }

      if (!s.dragging) {
        if (s.focusTarget) {
          const targetLon = degToRad(s.focusTarget.lon);
          const targetLat = degToRad(Math.max(-70, Math.min(70, s.focusTarget.lat)));
          const blend = s.reducedMotion ? 0.45 : Math.min(1, dt * 4.2);
          s.lon += shortestAngleDelta(s.lon, targetLon) * blend;
          s.lat += (targetLat - s.lat) * blend;
          s.velLon *= 0.85;
          s.velLat *= 0.85;
        } else {
          if (Math.abs(s.velLon) > 0.0005 || Math.abs(s.velLat) > 0.0005) {
            s.lon += s.velLon;
            s.lat = Math.max(-1.22, Math.min(1.22, s.lat + s.velLat));
            s.velLon *= 0.93;
            s.velLat *= 0.93;
          } else if (!s.reducedMotion) {
            s.lon += s.idleSpinSpeed * dt;
          }
        }
      }

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(uTex, 0);
      gl.uniform1f(uLon, s.lon);
      gl.uniform1f(uLat, s.lat);
      gl.uniform1f(uTime, elapsed);

      if (s.focusTarget) {
        const [fx, fy, fz] = latLonToVec3(s.focusTarget.lat, s.focusTarget.lon);
        gl.uniform1f(uHasFocus, 1.0);
        gl.uniform3f(uFocusDir, fx, fy, fz);
      } else {
        gl.uniform1f(uHasFocus, 0.0);
        gl.uniform3f(uFocusDir, 0, 0, 1);
      }
      const [ar, ag, ab] = hexToRgbNorm(s.highlightColor);
      gl.uniform3f(uAccentColor, ar, ag, ab);

      if (textureReady || elapsed < 0.5) {
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      pinFrameCounter += 1;
      if (pinFrameCounter % 3 === 0) {
        projectHotspots(s.lon, s.lat);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      mq?.removeEventListener?.("change", onMqChange);
      gl.deleteTexture(texture);
      gl.deleteBuffer(buf);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (fallbackMode || e.button !== 0) return;
    const s = stateRef.current;
    s.dragging = true;
    s.moved = false;
    s.pointerId = e.pointerId;
    s.lastX = e.clientX;
    s.lastY = e.clientY;
    s.velLon = 0;
    s.velLat = 0;
    setIsDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = stateRef.current;
    if (!s.dragging || s.pointerId !== e.pointerId) return;
    const dx = e.clientX - s.lastX;
    const dy = e.clientY - s.lastY;
    if (Math.hypot(dx, dy) > 2) {
      s.moved = true;
    }
    const dLon = -dx * 0.0055;
    const dLat = dy * 0.0045;
    s.lon += dLon;
    s.lat = Math.max(-1.22, Math.min(1.22, s.lat + dLat));
    s.velLon = dLon * 0.65;
    s.velLat = dLat * 0.65;
    s.lastX = e.clientX;
    s.lastY = e.clientY;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = stateRef.current;
    if (!s.dragging || s.pointerId !== e.pointerId) return;
    const wasClick = !s.moved;
    s.dragging = false;
    s.pointerId = -1;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (wasClick && onClickGlobe) {
      onClickGlobe();
    }
  };

  if (fallbackMode) {
    return (
      <div
        ref={containerRef}
        onClick={onClickGlobe}
        role={onClickGlobe ? "button" : undefined}
        aria-label={ariaLabel}
        className={`relative select-none ${onClickGlobe ? "cursor-pointer" : ""} ${className}`}
      >
        <img
          src={STATIC_FALLBACK_URL}
          alt={ariaLabel}
          loading="lazy"
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative select-none touch-none ${
        isDragging ? "cursor-grabbing" : "cursor-grab"
      } ${className}`}
    >
      <canvas ref={canvasRef} className="h-full w-full block" />

      {/* Projected 3D Habitat / Region Orbital Pins */}
      {projectedPins.map((pin) => (
        <div
          key={pin.id}
          aria-hidden="true"
          style={{
            left: `${pin.x}%`,
            top: `${pin.y}%`,
            opacity: pin.opacity,
          }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-10 flex items-center gap-1.5 transition-opacity duration-300"
        >
          <span
            className="relative flex h-2.5 w-2.5 items-center justify-center rounded-full shadow-md"
            style={{ backgroundColor: pin.color }}
          >
            <span
              className="absolute inset-0 rounded-full animate-ping opacity-60"
              style={{ backgroundColor: pin.color }}
            />
          </span>
          <span className="rounded-full bg-[#101814]/82 px-2 py-0.5 text-[0.65rem] font-semibold tracking-wide text-[#FAF8F2] backdrop-blur-sm shadow-sm whitespace-nowrap">
            {pin.label}
          </span>
        </div>
      ))}
    </div>
  );
}

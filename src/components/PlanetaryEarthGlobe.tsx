import { useEffect, useRef, useState } from "react";

export type GlobeHotspot = {
  id: string;
  label: string;
  lat: number;
  lon: number;
  color?: string;
};

export type PlanetaryEarthGlobeProps = {
  focusTarget?: { lat: number; lon: number } | null;
  hotspots?: GlobeHotspot[];
  highlightColor?: string;
  idleSpinSpeed?: number;
  initialView?: { lat: number; lon: number };
  className?: string;
  onClickGlobe?: () => void;
  ariaLabel?: string;
};

const ALBEDO_URL = "/asset-pack/planet/earth_equirectangular_nasa.webp?v=pbr3";
const CLOUDS_URL = "/asset-pack/planet/earth_clouds_nasa.webp?v=pbr3";
const NORMAL_URL = "/asset-pack/planet/earth_normal_nasa.webp?v=pbr3";
const SPECULAR_URL = "/asset-pack/planet/earth_specular_nasa.webp?v=pbr3";
const STATIC_FALLBACK_URL = "/asset-pack/planet/earth_globe.webp?v=nasa";

const VERTEX_SHADER_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

/**
 * 4-Map PBR GPU Ray-Sphere NASA Earth Shader:
 * - Authentic NASA Blue Marble albedo with turquoise bathymetry & coral shelves
 * - Real NASA global satellite cloud layer with directional drop shadows on surface below
 * - Real NASA tangent-space topographic normal relief (Andes, Rockies, Alps, Himalayas)
 * - Real NASA coastline ocean specular mask for crisp orbital sun-glint
 * - Restrained physical Rayleigh atmospheric limb & crisp anti-aliased alpha silhouette
 */
const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_albedo;
uniform sampler2D u_clouds;
uniform sampler2D u_normal;
uniform sampler2D u_specular;
uniform float u_lon;
uniform float u_lat;
uniform float u_time;
uniform float u_hasFocus;
uniform vec3 u_focusDir;
uniform vec3 u_accentColor;

const float PI = 3.14159265359;
const float MAX_LON_STEP = 1.0 / 64.0;

mat3 rotY(float a) {
  float c = cos(a), s = sin(a);
  return mat3(c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c);
}

mat3 rotX(float a) {
  float c = cos(a), s = sin(a);
  return mat3(1.0, 0.0, 0.0, 0.0, c, -s, 0.0, s, c);
}

void main() {
  const float R = 0.962;
  vec2 p = v_uv;
  float r2 = dot(p, p);
  float dist = sqrt(r2);

  // Camera-space unit sphere normal
  float z = sqrt(max(0.0, R * R - r2));
  vec3 nCam = normalize(vec3(p.x, p.y, z));

  // World geographic rotation
  mat3 camToWorld = rotY(-u_lon) * rotX(u_lat);
  mat3 worldToCam = rotX(-u_lat) * rotY(u_lon);
  vec3 nWorld = normalize(camToWorld * nCam);

  // Equirectangular UV
  float lon = atan(nWorld.x, nWorld.z);
  float lat = asin(clamp(nWorld.y, -1.0, 1.0));
  vec2 texUv = vec2(0.5 + lon / (2.0 * PI), 0.5 - lat / PI);

  // Longitude jumps from 1 to 0 at the date line. Left alone, that jump makes the GPU pick the
  // blurriest mip there and draws a dotted seam, so remove the whole turn from the gradients.
  // They are taken before the halo branch because derivatives are undefined after it.
  vec2 uvDx = dFdx(texUv);
  vec2 uvDy = dFdy(texUv);
  uvDx.x -= round(uvDx.x);
  uvDy.x -= round(uvDy.x);
  // Every longitude meets at the poles, so cap the step or the pole samples half the planet.
  uvDx.x = clamp(uvDx.x, -MAX_LON_STEP, MAX_LON_STEP);
  uvDy.x = clamp(uvDy.x, -MAX_LON_STEP, MAX_LON_STEP);

  // Delicate, realistic thin Rayleigh atmospheric scattering outside the horizon
  if (dist >= R) {
    float halo = exp(-(dist - R) * 42.0) * 0.24;
    if (halo < 0.004) discard;
    vec3 skyHalo = vec3(0.56, 0.77, 0.94);
    fragColor = vec4(skyHalo * halo, halo);
    return;
  }

  // Sample all 4 NASA PBR maps
  vec3 albedo = textureGrad(u_albedo, texUv, uvDx, uvDy).rgb;
  float oceanMask = textureGrad(u_specular, texUv, uvDx, uvDy).r;
  vec3 normalSample = textureGrad(u_normal, texUv, uvDx, uvDy).rgb * 2.0 - 1.0;

  // Slightly enrich authentic satellite ocean & vegetation tones (filmic, zero neon!)
  albedo = mix(
    albedo * vec3(1.06, 1.08, 1.02),
    albedo * vec3(0.96, 1.12, 1.24) + vec3(0.005, 0.028, 0.062),
    oceanMask * 0.75
  );

  // Tangent-space normal relief for mountain ranges (Andes, Himalayas, Rockies, Alps)
  vec3 tangentW = normalize(vec3(cos(lon), 0.0, -sin(lon)));
  vec3 bitangentW = normalize(cross(nWorld, tangentW));
  float bumpStrength = mix(0.65, 0.05, oceanMask);
  vec3 bumpedWorld = normalize(
    nWorld + tangentW * (normalSample.x * bumpStrength) - bitangentW * (normalSample.y * bumpStrength)
  );
  vec3 bumpedCam = normalize(worldToCam * bumpedWorld);

  // Real NASA global cloud map slowly drifting eastward + cloud drop-shadow offset
  vec2 cloudUv = vec2(fract(texUv.x - u_time * 0.0022), texUv.y);
  vec2 shadowUv = vec2(fract(cloudUv.x + 0.0032), clamp(cloudUv.y + 0.0025, 0.001, 0.999));
  float cloudAlpha = clamp(textureGrad(u_clouds, cloudUv, uvDx, uvDy).r * 1.15, 0.0, 0.95);
  float cloudShadow = clamp(textureGrad(u_clouds, shadowUv, uvDx, uvDy).r * 0.42, 0.0, 0.42);

  // Natural orbital key sunlight (upper-left front) + gentle ambient earthshine
  vec3 lightDir = normalize(vec3(-0.52, 0.38, 0.76));
  float ndotlSurf = max(0.0, dot(bumpedCam, lightDir));
  float ndotlSmooth = dot(nCam, lightDir);
  float twilight = smoothstep(-0.28, 0.88, ndotlSmooth);
  float surfLight = mix(0.24, 1.18, twilight) * mix(0.86, 1.08, ndotlSurf);

  // Apply subtle cloud shadow onto surface before compositing sunlit clouds on top
  vec3 surfaceCol = albedo * surfLight * (1.0 - cloudShadow * (1.0 - cloudAlpha * 0.6));

  // Crisp realistic ocean sun-glint using NASA specular mask (attenuated by clouds)
  vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(0.0, dot(nCam, halfVec)), 36.0) * oceanMask * (1.0 - cloudAlpha) * 0.42;
  surfaceCol += vec3(0.95, 0.97, 1.0) * spec;

  // Composite sunlit 3D cloud deck on top
  float cloudLight = mix(0.32, 1.06, smoothstep(-0.22, 0.85, ndotlSmooth));
  vec3 cloudCol = vec3(0.97, 0.98, 0.995) * cloudLight;
  vec3 color = mix(surfaceCol, cloudCol, cloudAlpha);

  // Thin physical Rayleigh atmosphere limb scattering (crisp pale sky-blue at grazing angle)
  float grazing = 1.0 - max(0.0, nCam.z);
  float fresnel = pow(grazing, 3.6);
  vec3 atmoColor = mix(vec3(0.45, 0.71, 0.94), vec3(0.86, 0.94, 1.0), pow(grazing, 1.8));
  color = mix(color, atmoColor, fresnel * 0.52 * mix(0.35, 1.0, twilight));

  // Delicate editorial orbital ring when hovering a habitat (refined, never loud)
  if (u_hasFocus > 0.5) {
    float ang = acos(clamp(dot(nWorld, normalize(u_focusDir)), -1.0, 1.0));
    float pulse = 0.018 * sin(u_time * 2.6);
    float ring = smoothstep(0.014, 0.0, abs(ang - (0.17 + pulse)));
    float innerHalo = smoothstep(0.22, 0.0, ang) * 0.14;
    color = mix(color, u_accentColor, clamp(innerHalo + ring * 0.82, 0.0, 0.85));
  }

  // Filmic gentle contrast curve so Earth feels like Hasselblad / NASA orbital photography
  color = pow(max(color, 0.0), vec3(0.96));

  // Crisp anti-aliased horizon edge
  float edgeAlpha = smoothstep(R, R - 0.006, dist);
  fragColor = vec4(color * edgeAlpha, edgeAlpha);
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
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

export function PlanetaryEarthGlobe({
  focusTarget = null,
  hotspots = [],
  highlightColor = "#CB5A42",
  idleSpinSpeed = 0.065,
  initialView = { lat: 8, lon: -66 },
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

    const gl = canvas.getContext("webgl2", {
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

    const uAlbedo = gl.getUniformLocation(program, "u_albedo");
    const uClouds = gl.getUniformLocation(program, "u_clouds");
    const uNormal = gl.getUniformLocation(program, "u_normal");
    const uSpecular = gl.getUniformLocation(program, "u_specular");
    const uLon = gl.getUniformLocation(program, "u_lon");
    const uLat = gl.getUniformLocation(program, "u_lat");
    const uTime = gl.getUniformLocation(program, "u_time");
    const uHasFocus = gl.getUniformLocation(program, "u_hasFocus");
    const uFocusDir = gl.getUniformLocation(program, "u_focusDir");
    const uAccentColor = gl.getUniformLocation(program, "u_accentColor");

    const createSeededTexture = (
      unit: number,
      seedRgba: [number, number, number, number],
      url: string,
      onFail?: () => void,
    ) => {
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array(seedRgba),
      );
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (gl.isContextLost()) return;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.generateMipmap(gl.TEXTURE_2D);
      };
      if (onFail) img.onerror = onFail;
      img.src = url;
      return tex;
    };

    const texAlbedo = createSeededTexture(0, [20, 52, 86, 255], ALBEDO_URL, () => setFallbackMode(true));
    const texClouds = createSeededTexture(1, [0, 0, 0, 0], CLOUDS_URL);
    const texNormal = createSeededTexture(2, [128, 128, 255, 255], NORMAL_URL);
    const texSpecular = createSeededTexture(3, [120, 120, 120, 255], SPECULAR_URL);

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
      const R = 0.962;
      const cosLon = Math.cos(lonRad);
      const sinLon = Math.sin(lonRad);
      const cosLat = Math.cos(-latRad);
      const sinLat = Math.sin(-latRad);

      const next: Array<{ id: string; label: string; x: number; y: number; color: string; opacity: number }> = [];
      for (const h of list) {
        const [wx, wy, wz] = latLonToVec3(h.lat, h.lon);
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
      gl.bindTexture(gl.TEXTURE_2D, texAlbedo);
      gl.uniform1i(uAlbedo, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, texClouds);
      gl.uniform1i(uClouds, 1);

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, texNormal);
      gl.uniform1i(uNormal, 2);

      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, texSpecular);
      gl.uniform1i(uSpecular, 3);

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

      gl.drawArrays(gl.TRIANGLES, 0, 6);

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
      gl.deleteTexture(texAlbedo);
      gl.deleteTexture(texClouds);
      gl.deleteTexture(texNormal);
      gl.deleteTexture(texSpecular);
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
          <span className="rounded-full bg-[#101814]/82 px-2.5 py-0.5 text-[0.65rem] font-semibold tracking-wide text-[#FAF8F2] backdrop-blur-sm shadow-sm whitespace-nowrap">
            {pin.label}
          </span>
        </div>
      ))}
    </div>
  );
}

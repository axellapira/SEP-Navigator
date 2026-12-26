"use client";

import { useEffect, useRef, type ReactNode } from "react";
import "./depth-image.css";

export type DepthImageFit = "cover" | "contain";
export type DepthImageView = "lit" | "depth" | "normal";
export type DepthImageTheme = "auto" | "dark" | "light";

export interface DepthImageProps {
  image: string;
  depthMap?: string;
  normalMap?: string;
  /** Use the source as surface normals over a uniform white material. */
  clay?: boolean;
  alt?: string;
  theme?: DepthImageTheme;
  bounce?: number;
  bounceColor?: string;
  fit?: DepthImageFit;
  depthFromLight?: number;
  depthSmoothing?: number;
  depthContrast?: number;
  invertDepth?: boolean;
  displacement?: number;
  normalStrength?: number;
  detail?: number;
  shadowIntensity?: number;
  shadowSoftness?: number;
  lightColor?: string;
  lightIntensity?: number;
  falloff?: number;
  elevation?: number;
  ambient?: number;
  ambientColor?: string;
  colorPreserve?: number;
  follow?: number;
  autoOrbit?: boolean;
  orbitRadius?: number;
  orbitDuration?: number;
  view?: DepthImageView;
  backgroundColor?: string;
  fallbackColor?: string;
  paused?: boolean;
  dpr?: number;
  className?: string;
  children?: ReactNode;
}

type Settings = Required<Omit<DepthImageProps, "className" | "children" | "alt">>;
type Controller = { sync: () => void; destroy: () => void };
type Rgb = [number, number, number];

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

const vertexShader = `#version 300 es
out vec2 vUv;
void main() {
  vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0);
}
`;

const bakeShader = `#version 300 es
precision highp float;
precision highp sampler2D;

in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uSource;
uniform vec2 uStep;
uniform float uFromLight;
uniform float uContrast;
uniform bool uInvert;
uniform bool uHasMap;
uniform int uPass;

vec2 packDepth(float z) {
  float n = z * 255.0;
  return vec2(floor(n) / 255.0, fract(n));
}

float heightAt(vec2 uv) {
  return dot(texture(uSource, uv).rg, vec2(1.0, 1.0 / 255.0));
}

void main() {
  float z;
  if (uPass == 0) {
    if (uHasMap) {
      z = texture(uSource, vUv).r;
    } else {
      vec3 local = textureLod(uSource, vUv, 2.0).rgb;
      vec3 broad = textureLod(uSource, vUv, 4.0).rgb;
      float bright = dot(mix(local, broad, 0.5), vec3(0.2126, 0.7152, 0.0722));
      z = mix(1.0 - vUv.y, bright, uFromLight);
    }
    z = clamp((z - 0.5) * uContrast + 0.5, 0.0, 1.0);
    if (uInvert) z = 1.0 - z;
  } else {
    float sum = heightAt(vUv);
    float total = 1.0;
    for (int i = 1; i <= 16; ++i) {
      float t = float(i) / 16.0;
      float weight = exp(-2.0 * t * t);
      sum += (heightAt(vUv - uStep * t) + heightAt(vUv + uStep * t)) * weight;
      total += 2.0 * weight;
    }
    z = sum / total;
  }
  fragColor = vec4(packDepth(z), 0.0, 1.0);
}
`;

const litShader = `#version 300 es
precision highp float;
precision highp sampler2D;

in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uImage;
uniform sampler2D uDepth;
uniform sampler2D uNormalMap;
uniform bool uUseNormals, uClay;
uniform vec2 uScale;
uniform float uAspect;
uniform vec3 uLight;
uniform vec3 uKey;
uniform vec3 uAmbient;
uniform vec3 uBounce;
uniform vec3 uFloor;
uniform vec3 uMargin;
uniform vec3 uRelief;
uniform vec2 uShadow;
uniform float uFalloff;
uniform float uPreserve;
uniform int uView;

float heightAt(vec2 uv) {
  return dot(texture(uDepth, uv).rg, vec2(1.0, 1.0 / 255.0));
}

float detailAt(vec2 uv) {
  return dot(textureLod(uImage, uv, 2.0).rgb, vec3(0.2126, 0.7152, 0.0722));
}

vec3 toLinear(vec3 rgb) {
  return mix(rgb / 12.92, pow((rgb + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), rgb));
}

vec3 toSrgb(vec3 rgb) {
  return mix(12.92 * rgb, 1.055 * pow(rgb, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), rgb));
}

// Stable stone texture in object space. The surface, unlike the lamp, never moves.
float fleck(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float mineral(vec2 p) {
  vec2 i = floor(p);
  vec2 f = smoothstep(vec2(0.),vec2(1.),fract(p));
  return mix(mix(fleck(i),fleck(i+vec2(1,0)),f.x),
             mix(fleck(i+vec2(0,1)),fleck(i+1.),f.x), f.y);
}

float occlusion(vec2 uv, float height, vec2 ray) {
  float shade = 0.0;
  float room = 1.0 - height;
  for (int i = 1; i <= 14; ++i) {
    float s = float(i) / 14.0;
    float t = s * (0.32 + s * 0.68);
    float gap = heightAt(uv + ray * room * t) - height - room * t;
    shade = max(shade, smoothstep(0.0, uShadow.y * (0.42 + 2.8 * t), gap));
  }
  return 1.0 - shade * uShadow.x;
}

void main() {
  vec2 uv = (vUv - 0.5) * uScale + 0.5;
  vec4 photo = texture(uImage, uv);
  if (any(greaterThan(abs(uv - 0.5), vec2(0.5)))) {
    fragColor = vec4(uMargin, 1.0);
    return;
  }
  float depth = heightAt(uv);
  if (uView == 1) {
    fragColor = vec4(vec3(depth), 1.0);
    return;
  }
  vec2 plane = 2.0 * vec2(uAspect, 1.0);
  vec2 world = plane / uScale;
  vec2 dx = vec2(2.0, 0.0) / vec2(textureSize(uDepth, 0));
  vec2 dy = vec2(0.0, 2.0) / vec2(textureSize(uDepth, 0));
  vec2 slope = 0.5 * vec2(heightAt(uv + dx) - heightAt(uv - dx), heightAt(uv + dy) - heightAt(uv - dy));
  slope *= uRelief.x * uRelief.y / ((dx + dy) * world);
  dx = vec2(4.0, 0.0) / vec2(textureSize(uImage, 0));
  dy = vec2(0.0, 4.0) / vec2(textureSize(uImage, 0));
  vec2 fine = vec2(detailAt(uv + dx) - detailAt(uv - dx), detailAt(uv + dy) - detailAt(uv - dy));
  vec3 normal = normalize(vec3(-slope - fine * uRelief.z * 1.4, 1.0));
  if (uUseNormals) {
    // OpenGL tangent-space directions supply local detail. Depth still
    // controls the broad shape and cast shadows.
    vec3 mapped = texture(uNormalMap, uv).rgb * 2.0 - 1.0;
    if (uClay) mapped.xy *= 1.35;
    normal = normalize(mix(normal, mapped, uClay ? 0.95 : 0.82));
  }
  vec2 stone = uv * vec2(800.,1000.);
  float grit = 0.;
  if (uClay) {
    vec2 chips = vec2(mineral(stone*.31), mineral(stone*.31+19.))-.5;
    vec2 pores = vec2(fleck(floor(stone)), fleck(floor(stone)+71.))-.5;
    normal = normalize(normal + vec3(chips*.16 + pores*.27, 0.));
    grit = pores.x + .6*chips.y + .45*(mineral(stone*.058)-.5);
  }
  if (uView == 2) {
    fragColor = vec4(normal * 0.5 + 0.5, 1.0);
    return;
  }
  vec3 surface = vec3((vUv - 0.5) * plane, (depth - 1.0) * uRelief.x);
  vec3 ray = uClay ? uLight : uLight - surface;
  float distanceToLight = max(length(ray), 0.001);
  vec3 dir = ray / distanceToLight;
  float shadow = uShadow.x > 0.0 && uRelief.x > 0.0
    ? occlusion(uv, depth, dir.xy / max(dir.z, 0.15) * uRelief.x / world)
    : 1.0;
  float diffuse = max(0.0, (dot(normal, dir) + 0.12) / 1.12);
  float energy = diffuse * shadow / pow(distanceToLight, uFalloff);
  vec3 opposing = normalize(vec3(-uLight.x - surface.x, 0.68 - uLight.y * 0.7, 0.45));
  float bounce = max(0.0, dot(normal, opposing));
  vec3 incident = uAmbient + uKey * energy + uBounce * bounce * bounce;
  vec3 black = min(uFloor, vec3(0.035));
  vec3 albedo = toLinear(max(vec3(0.0), photo.rgb - black) / (1.0 - black));
  incident = mix(incident, max(incident, vec3(0.5)), uPreserve);
  vec3 lit = uClay ? incident : albedo * incident;
  float peak = max(lit.r, max(lit.g, lit.b));
  if (peak > 0.5) lit *= (1.0 - 0.25 / peak) / peak;
  vec3 result = uFloor + (1.0 - uFloor) * toSrgb(lit);
  if (uUseNormals) {
    // Print screen anchored to the paper, so only tone changes as the light moves.
    vec2 pos = gl_FragCoord.xy;
    vec2 screen = mat2(.866, .5, -.5, .866) * pos * 1.97;
    float dots = sin(screen.x) * sin(screen.y);
    float grain = fract(52.982 * fract(dot(pos, vec2(.06711056, .00583715))));
    float exposure = dot(result, vec3(.299, .587, .114));
    float tone = smoothstep(.27,.87,exposure + .21*dots + .32*(grain-.5));
    if (uClay) {
      // Coarse mineral inclusions and a fine ink screen, strongest in half tones.
      float ink = exposure + .18*grit + .26*(grain-.5) + .092*dots;
      float stoneTone = smoothstep(.18, .94, ink);
      result = vec3(.035 + .95*stoneTone);
    } else {
      result = mix(vec3(.075,.067,.061),vec3(1.,.975,.918),tone);
    }
  }
  fragColor = vec4(mix(uMargin, result, photo.a), 1.0);
}
`;

const link = (gl: WebGL2RenderingContext, fragment: string) => {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexShader], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      gl.deleteProgram(program);
      return null;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
};

const locate = <T extends string>(gl: WebGL2RenderingContext, program: WebGLProgram, names: readonly T[]) =>
  Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)])) as Record<T, WebGLUniformLocation | null>;

const createDepthImage = (
  root: HTMLElement,
  canvas: HTMLCanvasElement,
  settingsRef: { current: Settings },
): Controller | null => {
  const doc = root.ownerDocument;
  const win = doc.defaultView ?? window;
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  const bake = link(gl, bakeShader);
  const lit = link(gl, litShader);
  if (!bake || !lit) {
    gl.deleteProgram(bake);
    gl.deleteProgram(lit);
    return null;
  }
  const b = locate(gl, bake, ["uSource", "uStep", "uFromLight", "uContrast", "uInvert", "uHasMap", "uPass"] as const);
  const u = locate(gl, lit, [
    "uImage", "uDepth", "uNormalMap", "uUseNormals", "uClay", "uScale", "uAspect", "uLight", "uKey", "uAmbient", "uBounce", "uFloor", "uMargin",
    "uRelief", "uShadow", "uFalloff", "uPreserve", "uView",
  ] as const);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
  const motion = win.matchMedia("(prefers-reduced-motion: reduce)");
  const scheme = win.matchMedia("(prefers-color-scheme: dark)");
  const swatch = doc.createElement("canvas");
  swatch.width = swatch.height = 1;
  const context = swatch.getContext("2d", { willReadFrequently: true });
  const color = (value: string, fallback: string): Rgb => {
    if (!context) return [0, 0, 0];
    context.fillStyle = fallback;
    if (value) context.fillStyle = value;
    context.clearRect(0, 0, 1, 1);
    context.fillRect(0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    return [r / 255, g / 255, b / 255];
  };

  let s = settingsRef.current;
  let visible = false;
  let raf = 0;
  let last = 0;
  let destroyed = false;
  let releaseTimer = 0;
  let fallback: Rgb = [0, 0, 0];
  const aim = { x: 0, y: 0, inside: false };
  let floor: Rgb = [0, 0, 0];
  let x = s.clay ? -0.85 : -0.4, y = s.clay ? 1 : 0.3;
  let orbit = Math.PI * 0.66;
  let dirty = true;

  const source = () => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    let current = "";
    let pending: HTMLImageElement | null = null;
    const cancel = () => {
      if (pending) pending.onload = pending.onerror = null;
      pending = null;
    };
    const photo = {
      texture,
      ready: false,
      width: 1,
      height: 1,
      set(url: string) {
        if (url === current) return;
        current = url;
        cancel();
        photo.ready = false;
        if (!url) return;
        const image = doc.createElement("img");
        pending = image;
        image.crossOrigin = "anonymous";
        image.decoding = "async";
        image.onload = () => {
          cancel();
          const scale = Math.min(1, maxTexture / Math.max(image.naturalWidth, image.naturalHeight));
          photo.width = Math.max(1, Math.round(image.naturalWidth * scale));
          photo.height = Math.max(1, Math.round(image.naturalHeight * scale));
          let pixels: TexImageSource = image;
          if (scale < 1) {
            const small = doc.createElement("canvas");
            small.width = photo.width;
            small.height = photo.height;
            small.getContext("2d")?.drawImage(image, 0, 0, photo.width, photo.height);
            pixels = small;
          }
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          gl.generateMipmap(gl.TEXTURE_2D);
          photo.ready = true;
          dirty = true;
          wake();
        };
        image.onerror = () => {
          cancel();
          wake();
        };
        image.src = url;
      },
      destroy() {
        cancel();
        gl.deleteTexture(texture);
      },
    };
    return photo;
  };
  const main = source();
  const second = source();
  const normals = source();

  const resize = () => {
    const ratio = Math.min(win.devicePixelRatio || 1, Math.max(0.5, s.dpr));
    const width = Math.max(1, Math.round(root.clientWidth * ratio));
    const height = Math.max(1, Math.round(root.clientHeight * ratio));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    wake();
  };

  const readColors = () => {
    const [r, g, b] = color(win.getComputedStyle(root).color, "#000000");
    const dark = s.theme === "dark" || (s.theme === "auto" && r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.5);
    fallback = color(s.fallbackColor, dark ? "#0A0A0A" : "#FFFFFF");
    const light = color(s.lightColor, dark ? "#FFFAF1" : "#FFF4E1");
    const fill = color(s.ambientColor, dark ? "#C1DAFF" : "#EEE3DB");
    const bounce = color(s.bounceColor, dark ? "#AFCFFF" : "#D1E6FF");
    floor = color(s.backgroundColor, "#0A0A0A");
    const illuminate = (rgb: Rgb, energy: number) => rgb.map((v) =>
      (v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * Math.max(0, energy),
    );
    gl.useProgram(lit);
    gl.uniform3fv(u.uKey, illuminate(light, s.lightIntensity));
    gl.uniform3fv(u.uAmbient, illuminate(fill, s.ambient));
    gl.uniform3fv(u.uBounce, illuminate(bounce, s.bounce));
    wake();
  };

  const target = () => {
    const texture = gl.createTexture();
    const buffer = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { texture, buffer };
  };
  const relief = target();
  const scratch = target();
  let width = 0, height = 0;
  const bakeDepth = () => {
    const ratio = main.width / main.height;
    const w = Math.max(1, Math.min(512, Math.round(1024 * ratio)));
    const h = clamp(Math.round(w / ratio), 1, 1024);
    gl.activeTexture(gl.TEXTURE0);
    if (width !== w || height !== h) {
      width = w;
      height = h;
      for (const { texture, buffer } of [relief, scratch]) {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, w, h, 0, gl.RG, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      }
    }
    gl.viewport(0, 0, w, h);
    gl.useProgram(bake);
    gl.uniform1i(b.uSource, 0);
    gl.uniform1f(b.uFromLight, clamp(s.depthFromLight, 0, 1));
    gl.uniform1f(b.uContrast, Math.max(0, s.depthContrast));
    gl.uniform1i(b.uInvert, s.invertDepth ? 1 : 0);
    gl.uniform1i(b.uHasMap, second.ready ? 1 : 0);
    const pass = (dest: typeof relief, src: typeof relief | typeof main, dx: number, dy: number) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dest.buffer);
      gl.bindTexture(gl.TEXTURE_2D, src.texture);
      gl.uniform2f(b.uStep, dx, dy);
      gl.uniform1i(b.uPass, dx || dy ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    pass(relief, second.ready ? second : main, 0, 0);
    const radius = Math.max(0, s.depthSmoothing) * 5;
    if (radius >= 0.5) {
      pass(scratch, relief, radius / w, 0);
      pass(relief, scratch, 0, radius / h);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    dirty = false;
  };

  const draw = () => {
    if (dirty) bakeDepth();
    const aspect = canvas.width / canvas.height;
    const ratio = aspect * main.height / main.width;
    const fit = s.fit === "contain" ? Math.max : Math.min;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(lit);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, main.texture);
    gl.uniform1i(u.uImage, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, relief.texture);
    gl.uniform1i(u.uDepth, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, normals.ready ? normals.texture : main.texture);
    gl.uniform1i(u.uNormalMap, 2);
    gl.uniform1i(u.uUseNormals, normals.ready || s.clay ? 1 : 0);
    gl.uniform1i(u.uClay, s.clay ? 1 : 0);
    gl.uniform2f(u.uScale, fit(1, ratio), fit(1, 1 / ratio));
    gl.uniform1f(u.uAspect, aspect);
    gl.uniform3f(u.uLight, x * aspect, y, Math.max(0.01, s.elevation));
    gl.uniform3f(u.uFloor, ...floor);
    gl.uniform3f(u.uMargin, ...fallback);
    gl.uniform3f(u.uRelief, Math.max(s.displacement, 0), Math.max(s.normalStrength, 0), Math.max(s.detail, 0));
    gl.uniform2f(u.uShadow, clamp(s.shadowIntensity, 0, 1), Math.max(s.shadowSoftness, 0.002));
    gl.uniform1f(u.uFalloff, Math.max(s.falloff, 0));
    gl.uniform1f(u.uPreserve, clamp(s.colorPreserve, 0, 1));
    gl.uniform1i(u.uView, s.view === "normal" ? 2 : s.view === "depth" ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const frame = (now: number) => {
    raf = 0;
    if (destroyed || !visible || doc.hidden) return;
    if (!main.ready || (s.clay && s.depthMap && !second.ready)) {
      gl.clearColor(...fallback, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      last = 0;
      return;
    }
    const dt = last ? clamp((now - last) / 1000, 0, 0.05) : 1 / 120;
    last = now;
    const orbiting = !aim.inside && s.autoOrbit && !s.paused && !motion.matches && s.view === "lit";
    if (orbiting) orbit += dt * Math.PI * 2 / Math.max(0.1, s.orbitDuration);
    const tx = aim.inside ? aim.x : orbiting ? Math.cos(orbit) * s.orbitRadius : x;
    const ty = aim.inside ? aim.y : orbiting ? Math.sin(orbit) * s.orbitRadius : y;
    const rate = clamp(s.follow, 0, 1);
    const ease = motion.matches || rate === 1 ? 1 : 1 - Math.pow(1 - rate, dt * 60);
    x += (tx - x) * ease;
    y += (ty - y) * ease;
    const settling = Math.abs(tx - x) + Math.abs(ty - y) > 0.0001;
    if (!settling) {
      x = tx;
      y = ty;
    }
    draw();
    if (!canvas.hasAttribute("data-painted")) canvas.setAttribute("data-painted", "");
    const busy = s.view === "lit" && rate > 0 && (settling || (orbiting && s.orbitRadius !== 0));
    if (busy) wake();
    else last = 0;
  };

  const wake = () => {
    if (!raf && !destroyed && visible && !doc.hidden) raf = win.requestAnimationFrame(frame);
  };

  const visibility = () => {
    if (!visible || doc.hidden) {
      win.cancelAnimationFrame(raf);
      raf = last = 0;
      aim.inside = false;
    } else wake();
  };

  const cancelRelease = () => {
    win.clearTimeout(releaseTimer);
    releaseTimer = 0;
  };
  const track = (event: PointerEvent) => {
    if (!event.isPrimary) return;
    cancelRelease();
    const rect = (event.pointerType === "mouse" ? lightArea : root).getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    aim.x = clamp(((event.clientX - rect.left) / rect.width * 2 - 1) * 1.35, -1.35, 1.35);
    aim.y = clamp(1 - (event.clientY - rect.top) / rect.height * 2, -1, 1);
    aim.inside = true;
    wake();
  };
  const leave = () => {
    cancelRelease();
    aim.inside = false;
    wake();
  };
  const release = (event: PointerEvent) => {
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    cancelRelease();
    releaseTimer = win.setTimeout(leave, 800);
  };
  const onLeave = () => {
    if (!releaseTimer) leave();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.target !== root || event.metaKey || event.ctrlKey || event.altKey) return;
    const step = event.shiftKey ? 0.25 : 0.08;
    if (event.key === "Escape") return leave();
    if (event.key === "Home") aim.x = aim.y = 0;
    else if (event.key === "ArrowLeft") aim.x = Math.max(-1, aim.x - step);
    else if (event.key === "ArrowRight") aim.x = Math.min(1, aim.x + step);
    else if (event.key === "ArrowUp") aim.y = Math.min(1, aim.y + step);
    else if (event.key === "ArrowDown") aim.y = Math.max(-1, aim.y - step);
    else return;
    event.preventDefault();
    cancelRelease();
    aim.inside = true;
    wake();
  };

  const sync = () => {
    const next = settingsRef.current;
    dirty ||= next.depthMap !== s.depthMap || next.depthFromLight !== s.depthFromLight ||
      next.depthSmoothing !== s.depthSmoothing || next.depthContrast !== s.depthContrast || next.invertDepth !== s.invertDepth;
    s = next;
    main.set(s.image);
    second.set(s.depthMap);
    normals.set(s.normalMap);
    readColors();
    resize();
  };

  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    visibility();
  });
  const size = new ResizeObserver(resize);
  const theme = new MutationObserver(readColors);
  for (let node: HTMLElement | null = root; node; node = node.parentElement) {
    theme.observe(node, { attributes: true, attributeFilter: ["class", "data-theme"] });
  }
  size.observe(root);
  intersection.observe(root);
  scheme.addEventListener("change", readColors);
  motion.addEventListener("change", wake);
  win.addEventListener("resize", resize);
  doc.addEventListener("visibilitychange", visibility);
  // Let the entire cover act as a softbox, including the space next to the bust.
  const lightArea = root.closest<HTMLElement>(".jacket") ?? root;
  lightArea.addEventListener("pointermove", track);
  lightArea.addEventListener("pointerdown", track);
  lightArea.addEventListener("pointerleave", onLeave);
  lightArea.addEventListener("pointercancel", leave);
  lightArea.addEventListener("pointerup", release);
  root.addEventListener("keydown", onKey);
  root.addEventListener("blur", leave);
  sync();

  return {
    sync,
    destroy: () => {
      destroyed = true;
      cancelRelease();
      win.cancelAnimationFrame(raf);
      size.disconnect();
      intersection.disconnect();
      theme.disconnect();
      scheme.removeEventListener("change", readColors);
      motion.removeEventListener("change", wake);
      win.removeEventListener("resize", resize);
      doc.removeEventListener("visibilitychange", visibility);
      lightArea.removeEventListener("pointermove", track);
      lightArea.removeEventListener("pointerdown", track);
      lightArea.removeEventListener("pointerleave", onLeave);
      lightArea.removeEventListener("pointercancel", leave);
      lightArea.removeEventListener("pointerup", release);
      root.removeEventListener("keydown", onKey);
      root.removeEventListener("blur", leave);
      main.destroy();
      second.destroy();
      normals.destroy();
      gl.deleteVertexArray(vao);
      for (const { texture, buffer } of [relief, scratch]) {
        gl.deleteTexture(texture);
        gl.deleteFramebuffer(buffer);
      }
      gl.deleteProgram(bake);
      gl.deleteProgram(lit);
    },
  };
};

export const DepthImage = ({
  image,
  depthMap = "",
  normalMap = "",
  clay = false,
  alt,
  theme = "auto",
  bounce = 0.38,
  bounceColor = "",
  fit = "cover",
  depthFromLight = 0.5,
  depthSmoothing = 5.5,
  depthContrast = 1.2,
  invertDepth = false,
  displacement = 1.5,
  normalStrength = 1.15,
  detail = 0.8,
  shadowIntensity = 0.7,
  shadowSoftness = 0.1,
  lightColor = "",
  lightIntensity = 7,
  falloff = 2.5,
  elevation = 1.2,
  ambient = 0.15,
  ambientColor = "",
  colorPreserve = 0,
  follow = 0.12,
  autoOrbit = true,
  orbitRadius = 0.6,
  orbitDuration = 32,
  view = "lit",
  backgroundColor = "#0A0A0A",
  fallbackColor = "",
  paused = false,
  dpr = 2,
  className,
  children,
}: DepthImageProps) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controller = useRef<Controller | null>(null);
  const settings: Settings = {
    image,
    depthMap,
    normalMap,
    clay,
    theme,
    bounce,
    bounceColor,
    fit,
    depthFromLight,
    depthSmoothing,
    depthContrast,
    invertDepth,
    displacement,
    normalStrength,
    detail,
    shadowIntensity,
    shadowSoftness,
    lightColor,
    lightIntensity,
    falloff,
    elevation,
    ambient,
    ambientColor,
    colorPreserve,
    follow,
    autoOrbit,
    orbitRadius,
    orbitDuration,
    view,
    backgroundColor,
    fallbackColor,
    paused,
    dpr,
  };
  const settingsRef = useRef(settings);

  useEffect(() => {
    settingsRef.current = settings;
    controller.current?.sync();
  });

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    const showPhoto = () => {
      canvas.style.backgroundImage = `url(${JSON.stringify(settingsRef.current.image)})`;
      canvas.style.filter = settingsRef.current.clay ? "grayscale(1) contrast(1.85)" : "";
      canvas.style.backgroundRepeat = "no-repeat";
      canvas.style.backgroundSize = settingsRef.current.fit;
      canvas.setAttribute("data-painted", "");
    };
    const start = () => {
      controller.current = createDepthImage(root, canvas, settingsRef);
      if (!controller.current) {
        controller.current = { sync: showPhoto, destroy: () => canvas.removeAttribute("style") };
        showPhoto();
      }
    };
    const stop = () => {
      controller.current?.destroy();
      controller.current = null;
    };
    const lost = (event: Event) => {
      event.preventDefault();
      stop();
    };
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", start);
    start();
    return () => {
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", start);
      stop();
    };
  }, []);

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={alt || "Relit photograph"}
      aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home Escape"
      tabIndex={0}
      className={["depth-image", className].filter(Boolean).join(" ")}
    >
      <canvas ref={canvasRef} aria-hidden="true" className="depth-image__canvas" />
      {children != null && <div className="depth-image__content">{children}</div>}
    </div>
  );
};

export default DepthImage;

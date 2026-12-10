/*
 * 심사위원 캐릭터를 움직이는 리그(브라우저 전용). 그림 한 장을 40×40 격자 메시에 입혀 WebGL로 휘게 그린다.
 * - 숨쉬기, 고개 돌림·갸웃(얼굴 가운데가 더 움직이는 입체 변형), 머리카락 흔들림, 몸 기울기·찌그러짐(스프링)
 * - 눈 깜빡임: 눈 영역만 눈 감은 그림으로 위에서부터 덮었다가 걷는다(2.5~6.5초마다)
 * - 팻말 들기: 같은 구도로 그린 12장을 평균 초당 약 30장으로 바꿔 가며 섞는다(lib/judge-rig/data.ts의 raiseTimeline)
 * - 팻말 원근: 심사석 자리마다 팻말 면을 카메라 원근에 맞게 줄이고 기울인다(skew)
 * - 표정(setMood): 팻말 점수에 따라 볼 홍조·들썩임(happy), 반쯤 감은 눈·처진 고개(bored), 붉은 기·고개 젓기(angry)
 * WebGL을 쓸 수 없으면 휘지 않는 2D 캔버스로 같은 그림을 바꿔 가며 그린다. 그리던 중 컨텍스트를 잃으면 멈추고 onFailure로 알린다
 * (복구를 기다리는 동안 심사위원과 점수가 사라지지 않도록 화면이 움직이지 않는 그림으로 바꾼다).
 * 연출 전용이라 점수와 저장 상태에는 영향이 없다.
 */
import type { JudgeId } from "../../../../lib/judge/judges";
import {
  eyeBox,
  framesFor,
  JUDGE_COLORS,
  JUDGE_INK,
  LOWER_STEP_MS,
  PADDLE_BOXES,
  RAISE_ANTICIPATION_MS,
  RAISE_SEQUENCE,
  raiseTimeline,
  rigFor,
  type Box,
  type JudgeMood,
  type JudgeSet,
  type Rig,
  type TimelineStep,
} from "../../../../lib/judge-rig/data";

export type JudgeRigMode = "jury" | "idle" | "ponder";
export type JudgeRigOptions = {
  set: JudgeSet;
  /** 그림에서 쓸 영역(0~1). */
  crop?: Box;
  /** 캔버스 여백(그림 좌표). */
  pad?: number;
  /** 위에서 비추는 조명 세기(0~1). */
  light?: number;
  mode?: JudgeRigMode;
  /** 팻말 원근 [가로 배율, 기울기]. 심사석 자리마다 다르다. */
  skew?: readonly [number, number];
  /** 숨쉬기·흔들림 위상(심사위원끼리 어긋나게). */
  phase?: number;
  /** 갸웃 위상(라디안). */
  ponderOffset?: number;
  /** 그리던 중 WebGL 컨텍스트를 잃었을 때. 리그는 스스로 멈추고, 화면은 움직이지 않는 그림으로 바꾼다. */
  onFailure?: () => void;
};

type Images = Readonly<Record<string, HTMLImageElement>>;
type Source = HTMLImageElement | HTMLCanvasElement;

const NO_RECT: Box = [-1, -1, -1, -1];
const GRID = 40;
const JUDGE_INDEX = { theme: 0, artist: 1, design: 2, story: 3, impact: 4 } satisfies Record<JudgeId, number>;

const VERT = `
attribute vec2 aUV;
uniform vec4 uCrop; uniform vec4 uView;
uniform mediump vec2 uHead; uniform mediump vec2 uHeadR; uniform float uNeck;
uniform mediump float uYaw; uniform mediump float uMix;
uniform float uBreath, uTilt, uNod, uLean, uSquash, uSway, uHairAmp;
uniform vec4 uProtA; uniform vec4 uProtB;
uniform vec4 uPadA; uniform vec4 uPadB; uniform vec2 uSkew;
varying vec2 vTex; varying float vHead;
float inRect(vec2 p, vec4 r) {
  vec2 a = smoothstep(r.xy - 0.05, r.xy, p) * (1.0 - smoothstep(r.zw, r.zw + 0.05, p));
  return a.x * a.y;
}
/* 팻말 원근 변형의 감쇠 폭. 0.02에서는 가장 먼 자리 '머리 위' 그림 모서리에서 격자 삼각형이 뒤집혔다. */
float inRectTight(vec2 p, vec4 r) {
  vec2 a = smoothstep(r.xy - 0.035, r.xy, p) * (1.0 - smoothstep(r.zw, r.zw + 0.035, p));
  return a.x * a.y;
}
/* 팻말 원근: 손잡이 위 가운데를 축으로 가로를 줄이고(uSkew.x) 살짝 기울이며(uSkew.y), 가까운 쪽 모서리를 조금 더 길게 만든다. */
vec2 paddleOffset(vec2 p, vec4 r) {
  if (r.x < 0.0) return vec2(0.0);
  vec2 c = vec2((r.x + r.z) * 0.5, r.w);
  float half_w = (r.z - r.x) * 0.5;
  float dx = p.x - c.x;
  vec2 n = vec2(c.x + uSkew.x * dx, c.y + (p.y - c.y) * (1.0 + 0.08 * dx / half_w) + uSkew.y * dx);
  return (n - p) * inRectTight(p, r);
}
vec2 rot(vec2 v, float a) { return vec2(v.x * cos(a) - v.y * sin(a), v.x * sin(a) + v.y * cos(a)); }
void main() {
  vec2 p = mix(uCrop.xy, uCrop.zw, aUV);
  vTex = p;
  vec2 d = (p - uHead) / uHeadR;
  float prot = mix(inRect(p, uProtA), inRect(p, uProtB), uMix);
  float wH = (1.0 - smoothstep(uNeck - 0.06, uNeck + 0.03, p.y)) * (1.0 - smoothstep(1.3, 2.0, abs(d.x))) * (1.0 - prot);
  vHead = wH;
  vec2 q = p + mix(paddleOffset(p, uPadA), paddleOffset(p, uPadB), uMix);
  vec2 pivot = vec2(uHead.x, uNeck);
  q = pivot + rot(q - pivot, uTilt * wH);
  q.x += uYaw * 0.022 * wH * max(0.0, 1.0 - d.x * d.x * 0.6);
  q.y += uNod * 0.014 * wH;
  float hair = smoothstep(0.55, 1.05, abs(d.x)) * smoothstep(uHead.y - 0.12, 1.0, p.y) * (1.0 - prot);
  q.x += uSway * uHairAmp * 0.013 * hair;
  float cx = uHead.x;
  q.x = cx + (q.x - cx) * (1.0 + 0.007 * uBreath * (1.0 - wH));
  q.y = 1.0 - (1.0 - q.y) * (1.0 + 0.010 * uBreath);
  q.x = cx + (q.x - cx) * (1.0 - 0.5 * uSquash);
  q.y = 1.0 - (1.0 - q.y) * (1.0 + uSquash);
  q = vec2(cx, 1.0) + rot(q - vec2(cx, 1.0), uLean);
  vec2 c = (q - uView.xy) / (uView.zw - uView.xy);
  gl_Position = vec4(c.x * 2.0 - 1.0, 1.0 - c.y * 2.0, 0.0, 1.0);
}`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTexA; uniform sampler2D uTexB; uniform mediump float uMix;
uniform mediump float uYaw; uniform mediump vec2 uHead; uniform mediump vec2 uHeadR; uniform float uLight;
uniform sampler2D uBlinkA; uniform sampler2D uBlinkB; uniform vec4 uEyeA; uniform vec4 uEyeB; uniform float uBlink;
uniform float uBlush; uniform float uAnger;
varying vec2 vTex; varying float vHead;
float eyeMask(vec2 p, vec4 r) {
  vec2 a = smoothstep(r.xy - 0.03, r.xy, p) * (1.0 - smoothstep(r.zw, r.zw + 0.03, p));
  return a.x * a.y;
}
/* 눈꺼풀: 눈 영역 위에서부터 감은 눈 그림이 내려오며 덮고 다시 걷힌다. 눈을 다 뜨면(0) 감은 눈 그림을 섞지 않는다. */
float lidMask(vec2 p, vec4 r, float amount) {
  float lid = mix(r.y - 0.02, r.w + 0.02, amount);
  return eyeMask(p, r) * (1.0 - smoothstep(lid - 0.018, lid + 0.018, p.y)) * smoothstep(0.0, 0.05, amount);
}
/* 볼 홍조: 눈 영역 아래 양쪽 볼에 부드러운 타원. 눈 영역이 없는 그림(팔을 올리는 사이 그림)에서는 0. */
float cheeks(vec2 p, vec4 r) {
  if (r.x < 0.0) return 0.0;
  float w = r.z - r.x;
  float y = r.w + 0.03;
  vec2 rad = vec2(w * 0.17, 0.034);
  vec2 d1 = (p - vec2(r.x + w * 0.2, y)) / rad;
  vec2 d2 = (p - vec2(r.z - w * 0.2, y)) / rad;
  return max(1.0 - smoothstep(0.25, 1.0, dot(d1, d1)), 1.0 - smoothstep(0.25, 1.0, dot(d2, d2)));
}
void main() {
  vec4 a = mix(texture2D(uTexA, vTex), texture2D(uBlinkA, vTex), lidMask(vTex, uEyeA, uBlink));
  vec4 b = mix(texture2D(uTexB, vTex), texture2D(uBlinkB, vTex), lidMask(vTex, uEyeB, uBlink));
  vec4 col = mix(a, b, uMix);
  vec2 up = vec2(0.006, -0.011);
  float above = mix(texture2D(uTexA, vTex + up).a, texture2D(uTexB, vTex + up).a, uMix);
  float rim = col.a * (1.0 - above);
  float side = (vTex.x - uHead.x) / uHeadR.x;
  float shade = 1.0 + uYaw * 0.07 * side * vHead;
  shade *= mix(1.0, 0.78, smoothstep(0.82, 0.99, vTex.y) * uLight);
  shade *= 1.0 + 0.06 * (0.45 - vTex.x) * uLight;
  col.rgb *= shade;
  float blush = uBlush * mix(cheeks(vTex, uEyeA), cheeks(vTex, uEyeB), uMix) * col.a;
  col.rgb = mix(col.rgb, vec3(1.0, 0.48, 0.55) * col.a, blush * 0.42);
  col.rgb *= mix(vec3(1.0), vec3(1.08, 0.86, 0.86), uAnger * vHead);
  col.rgb += vec3(1.0, 0.9, 0.74) * rim * 0.38 * uLight;
  gl_FragColor = col;
}`;

const UNIFORMS = [
  "uCrop", "uView", "uHead", "uHeadR", "uNeck", "uBreath", "uYaw", "uTilt", "uNod", "uLean", "uSquash", "uSway", "uHairAmp", "uMix",
  "uProtA", "uProtB", "uTexA", "uTexB", "uLight", "uBlinkA", "uBlinkB", "uEyeA", "uEyeB", "uBlink", "uPadA", "uPadB", "uSkew",
  "uBlush", "uAnger",
] as const;
type UniformName = (typeof UNIFORMS)[number];

/** 감쇠 스프링: 목표값 주위로 튕기며 멈춘다. */
class Spring {
  x = 0;
  v = 0;
  target = 0;
  constructor(private readonly k: number, private readonly c: number) {}
  step(dt: number, reduced: boolean) {
    if (reduced) {
      this.x = this.target;
      this.v = 0;
      return;
    }
    const a = -this.k * (this.x - this.target) - this.c * this.v;
    this.v += a * dt;
    this.x += this.v * dt;
  }
}

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("셰이더를 만들 수 없습니다.");
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "셰이더 컴파일 실패");
  return shader;
}

/**
 * 큰 그림을 절반씩 줄여 가며(브라우저 고품질 보간) 목표 크기로 만든 뒤, 불투명한 이웃끼리만 비교해 살짝 선명하게 한다.
 * GPU 밉맵(상자 평균)으로 줄이는 것보다 작은 자리의 얼굴 선이 덜 뭉개진다.
 */
function downscale(source: Source, size: number): HTMLCanvasElement {
  let current: Source = source;
  let w = source.width;
  while (w / 2 >= size * 1.0001 && w / 2 >= 64) {
    const next = document.createElement("canvas");
    next.width = next.height = Math.round(w / 2);
    const ctx = next.getContext("2d");
    if (!ctx) break;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(current, 0, 0, next.width, next.height);
    current = next;
    w = next.width;
  }
  const out = document.createElement("canvas");
  out.width = out.height = size;
  const ctx = out.getContext("2d", { willReadFrequently: true });
  if (!ctx) return out;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(current, 0, 0, size, size);
  const ratio = source.width / size;
  if (ratio > 1.4) {
    const img = ctx.getImageData(0, 0, size, size);
    const d = img.data;
    const src = new Uint8ClampedArray(d);
    const amount = Math.min(0.45, 0.15 * ratio);
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const i = (y * size + x) * 4;
        if (src[i + 3] < 250) continue;
        const n = [i - 4, i + 4, i - size * 4, i + size * 4];
        if (n.some((j) => src[j + 3] < 250)) continue;
        for (let c = 0; c < 3; c++) {
          const avg = (src[n[0] + c] + src[n[1] + c] + src[n[2] + c] + src[n[3] + c]) / 4;
          d[i + c] = src[i + c] + amount * (src[i + c] - avg);
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  return out;
}

/**
 * 같은 그림·같은 크기로 줄인 결과는 다시 쓴다. 심사석은 참가자마다 새로 그려지므로 매번 다시 줄이면 런웨이 연출 중에 끊길 수 있다.
 * 점수를 그려 넣는 캔버스는 내용이 바뀌므로 저장하지 않는다.
 */
const scaledCache = new WeakMap<HTMLImageElement, Map<number, HTMLCanvasElement>>();
function scaledImage(source: Source, size: number): HTMLCanvasElement {
  if (!(source instanceof HTMLImageElement)) return downscale(source, size);
  let bySize = scaledCache.get(source);
  if (!bySize) scaledCache.set(source, (bySize = new Map()));
  let scaled = bySize.get(size);
  if (!scaled) bySize.set(size, (scaled = downscale(source, size)));
  return scaled;
}

const isPot = (n: number) => n > 0 && (n & (n - 1)) === 0;
const ease = (x: number) => x * x * (3 - 2 * x);

// ───────────────── 모든 리그를 한 번에 그리는 애니메이션 루프 ─────────────────
const active = new Set<JudgeRig>();
let loopFrame = 0;
let lastFrame = 0;
function loop(now: number) {
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  for (const rig of active) {
    rig.update(now, dt);
    rig.draw(now);
  }
  loopFrame = active.size ? requestAnimationFrame(loop) : 0;
}
function register(rig: JudgeRig) {
  active.add(rig);
  if (!loopFrame) {
    lastFrame = performance.now();
    loopFrame = requestAnimationFrame(loop);
  }
}
function unregister(rig: JudgeRig) {
  active.delete(rig);
  if (!active.size && loopFrame) {
    cancelAnimationFrame(loopFrame);
    loopFrame = 0;
  }
}

export class JudgeRig {
  readonly id: JudgeId;
  readonly set: JudgeSet;
  private readonly canvas: HTMLCanvasElement;
  private readonly images: Images;
  private readonly rig: Rig;
  private readonly crop: Box;
  private readonly view: Box;
  private readonly light: number;
  private readonly mode: JudgeRigMode;
  private readonly phase: number;
  private readonly ponderOffset: number;
  private readonly skew: readonly [number, number];
  /** 동작 줄이기: 숨쉬기·흔들림·스프링을 멈추고 그림을 바로 바꾼다(깜빡임은 섞지 않고 바로). */
  private reduced = false;

  private readonly squash = new Spring(110, 10);
  private readonly lean = new Spring(80, 9);
  private readonly nod = new Spring(90, 9);
  private yawBias = 0;
  private yawBiasTarget = 0;
  /** 눈 깜빡임: 2.5~6.5초마다 한 번, 가끔 두 번 연달아. 감기 110ms → 감은 채 50ms → 뜨기 170ms. */
  private blinks: number[] = [];
  private nextBlinkAt: number;

  /** 표정: 바로 바꾸지 않고 정한 시각(팻말 점수가 보일 때)부터 부드럽게 바꾼다. */
  private mood: JudgeMood = "neutral";
  private pendingMood: { mood: JudgeMood; at: number } | null = null;
  private lid = 0;
  private blush = 0;
  private anger = 0;
  private tiltBias = 0;
  private shakeStart = -Infinity;

  private frameFrom = "rest";
  private frameTo = "rest";
  private mixStart = 0;
  private mixDur = 0;
  private queue: { at: number; fn: (t: number) => void }[] = [];
  private readonly timeline: TimelineStep[];

  private readonly sources: Record<string, Source> = {};
  private readonly scoreCanvas: HTMLCanvasElement;
  private texSize = 512;
  private destroyed = false;
  private readonly onFailure?: () => void;

  private gl: WebGLRenderingContext | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private u = {} as Record<UniformName, WebGLUniformLocation | null>;
  private tex: Record<string, WebGLTexture> = {};
  private cache2d: Record<string, HTMLCanvasElement> = {};
  private count = 0;

  private readonly onLost = () => {
    if (this.destroyed) return;
    this.destroy();
    this.onFailure?.();
  };

  constructor(canvas: HTMLCanvasElement, id: JudgeId, images: Images, opts: JudgeRigOptions) {
    this.canvas = canvas;
    this.id = id;
    this.images = images;
    this.set = opts.set;
    this.rig = rigFor(opts.set, id);
    this.crop = opts.crop ?? [0, 0, 1, 1];
    const pad = opts.pad ?? 0.06;
    this.view = [this.crop[0] - pad, this.crop[1] - pad, this.crop[2] + pad, this.crop[3] + pad];
    this.light = opts.light ?? 1;
    this.mode = opts.mode ?? "jury";
    this.phase = opts.phase ?? JUDGE_INDEX[id] * 1.7;
    this.ponderOffset = opts.ponderOffset ?? 0;
    this.skew = opts.skew ?? [1, 0];
    this.onFailure = opts.onFailure;
    this.nextBlinkAt = performance.now() + 1200 + Math.random() * 4000;
    this.timeline = this.set === "jury" ? raiseTimeline(id) : [];
    for (const [pose, file] of Object.entries(framesFor(this.set, id))) this.sources[pose] = images[file];
    this.scoreCanvas = document.createElement("canvas");
    this.scoreCanvas.width = this.scoreCanvas.height = 512;

    try {
      this.initGL();
    } catch (error) {
      // 셰이더·프로그램을 만들지 못했으면 만든 컨텍스트를 바로 돌려준다(브라우저당 컨텍스트 수 제한).
      this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
      this.gl = null;
      throw error;
    }
    canvas.addEventListener("webglcontextlost", this.onLost);
    register(this);
  }

  setReducedMotion(reduced: boolean) {
    this.reduced = reduced;
  }

  /** 화면에서 빠질 때: 루프에서 빼고 WebGL 컨텍스트를 바로 돌려준다(브라우저당 컨텍스트 수 제한). */
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    unregister(this);
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
    this.gl = null;
  }

  private initGL() {
    this.tex = {};
    const gl = this.canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: true });
    if (!gl) {
      // WebGL을 쓸 수 없으면 휘지 않는 2D 그리기로 대신한다.
      this.ctx2d = this.canvas.getContext("2d");
      return;
    }
    this.gl = gl;
    const prog = gl.createProgram();
    if (!prog) throw new Error("WebGL 프로그램을 만들 수 없습니다.");
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "WebGL 링크 실패");
    gl.useProgram(prog);
    const uv: number[] = [];
    const idx: number[] = [];
    for (let y = 0; y <= GRID; y++) for (let x = 0; x <= GRID; x++) uv.push(x / GRID, y / GRID);
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        const i = y * (GRID + 1) + x;
        idx.push(i, i + 1, i + GRID + 1, i + 1, i + GRID + 2, i + GRID + 1);
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uv), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aUV");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    this.count = idx.length;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const name of UNIFORMS) this.u[name] = gl.getUniformLocation(prog, name);
    for (const pose of Object.keys(this.sources)) this.upload(pose);
  }

  /** 원본(512)을 화면에 그려지는 크기로 단계적으로 줄이고 살짝 선명하게 한 뒤 올린다. */
  private upload(pose: string) {
    const source = this.sources[pose];
    const scaled = this.texSize >= source.width ? source : scaledImage(source, this.texSize);
    if (this.gl) this.tex[pose] = this.makeTexture(this.gl, scaled, this.tex[pose]);
    else if (scaled instanceof HTMLCanvasElement) this.cache2d[pose] = scaled;
    else delete this.cache2d[pose];
  }

  private makeTexture(gl: WebGLRenderingContext, source: Source, tex?: WebGLTexture): WebGLTexture {
    const texture = tex ?? gl.createTexture();
    if (!texture) throw new Error("텍스처를 만들 수 없습니다.");
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    // 2의 거듭제곱 크기(원본 512)일 때만 밉맵을 쓰고, 화면 크기로 줄인 텍스처는 그대로 선형 보간한다.
    const pot = isPot(source.width) && isPot(source.height);
    if (pot) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, pot ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  /** 캔버스 CSS 크기가 바뀌면 픽셀 크기와 텍스처 크기를 맞춘다. */
  resize(cssW: number, cssH: number) {
    if (cssW <= 0 || cssH <= 0) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    // 그림 한 변(그림 좌표 1.0)이 캔버스에서 차지하는 픽셀 수에 맞춰 텍스처를 만든다(조금 여유를 둔다).
    const size = Math.max(64, Math.min(512, Math.round((this.canvas.width / (this.view[2] - this.view[0])) * 1.15)));
    if (Math.abs(size - this.texSize) < 8) return;
    this.texSize = size;
    for (const pose of Object.keys(this.sources)) this.upload(pose);
  }

  /** 팻말 면에 점수를 그려 넣은 '든 그림'을 만든다(점수가 팻말과 함께 휘어진다). */
  setScore(score: number) {
    if (this.set !== "jury") return;
    const c = this.scoreCanvas;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 512, 512);
    ctx.drawImage(this.images.raise, 0, 0, 512, 512);
    const [x0, y0, x1, y1] = PADDLE_BOXES[this.id].raise.map((v) => v * 512);
    const w = x1 - x0;
    const h = y1 - y0;
    ctx.strokeStyle = JUDGE_COLORS[this.id];
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x0 + w * 0.08, y0 + h * 0.08, w * 0.84, h * 0.84, 10);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = JUDGE_INK[this.id];
    ctx.font = `900 ${Math.round(h * 0.62)}px Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(score), x0 + w / 2, y0 + h * 0.54);
    this.sources.raise = c;
    this.upload("raise");
  }

  private showFrame(pose: string, now: number, dur: number) {
    this.frameFrom = this.shownPose(now);
    this.frameTo = pose;
    this.mixStart = now;
    this.mixDur = this.reduced ? 0 : dur;
  }
  private mixValue(now: number) {
    return this.mixDur <= 0 ? 1 : Math.min(1, (now - this.mixStart) / this.mixDur);
  }
  /** 지금 화면에 더 많이 보이는 그림. */
  private shownPose(now: number) {
    return this.mixValue(now) >= 0.5 ? this.frameTo : this.frameFrom;
  }
  private schedule(at: number, fn: (t: number) => void) {
    this.queue.push({ at, fn });
    this.queue.sort((a, b) => a.at - b.at);
  }
  /** 동작이 바뀔 때 아직 시작하지 않은 깜빡임(두 번째 깜빡임 등)은 지운다. */
  private dropPendingBlinks(now: number) {
    this.blinks = this.blinks.filter((start) => start <= now);
  }

  /** 지금 팻말을 들고 있거나 드는 중인지. */
  get raised() {
    return this.frameTo !== "rest";
  }

  /**
   * 팻말 들기: 살짝 움츠렸다가(예비 동작) 팔이 12장의 그림을 지나며 올라가고, 몸은 팔을 따라 늘어났다가 출렁이며 멈춘다.
   * 내리던 중이거나 반쯤 든 상태면 예비 동작 없이 지금 그림 다음부터 이어 든다.
   */
  raise(now: number) {
    if (this.set !== "jury") return;
    this.queue = [];
    this.dropPendingBlinks(now);
    if (this.reduced) {
      this.showFrame("raise", now, 0);
      this.yawBiasTarget = this.yawBias = -0.6;
      return;
    }
    const kicks: Record<string, () => void> = {
      p1: () => { this.squash.target = 0; this.nod.target = 0; this.lean.target = 0; this.squash.v += 0.15; this.nod.v -= 1.0; },
      low: () => { this.squash.v += 0.1; this.nod.v -= 0.5; },
      p3: () => { this.squash.v += 0.12; this.lean.v -= 0.05; },
      mid: () => { this.squash.v += 0.13; this.lean.v -= 0.06; },
      p5: () => { this.squash.v += 0.15; this.lean.v -= 0.07; },
      high: () => { this.squash.v += 0.15; this.lean.v -= 0.08; this.yawBiasTarget = -0.6; },
      p7: () => { this.squash.v += 0.1; },
      raise: () => { this.squash.v += 0.08; },
    };
    const seq = RAISE_SEQUENCE[this.id];
    const idx = seq.indexOf(this.shownPose(now));
    if (idx <= 0) {
      this.squash.target = -0.025; this.nod.target = 0.5; this.lean.target = 0.01;
      for (const { pose, at, fade } of this.timeline) {
        this.schedule(now + RAISE_ANTICIPATION_MS + at, (t) => { kicks[pose]?.(); this.showFrame(pose, t, fade); });
      }
      return;
    }
    this.squash.target = 0; this.nod.target = 0; this.lean.target = 0;
    if (idx >= seq.indexOf("high")) this.yawBiasTarget = -0.6;
    const base = this.timeline[idx - 1].at;
    const rest = this.timeline.slice(idx);
    if (!rest.length) {
      if (this.frameTo !== "raise") this.showFrame("raise", now, 30);
      return;
    }
    for (const { pose, at, fade } of rest) {
      this.schedule(now + (at - base), (t) => { kicks[pose]?.(); this.showFrame(pose, t, fade); });
    }
  }

  /**
   * 표정을 at 시각부터 바꾼다(심사석: 팻말을 다 들어 점수가 보일 때). neutral은 바로 되돌린다.
   * 표정은 다음 lower()에서 자연스럽게 neutral로 돌아간다.
   */
  setMood(mood: JudgeMood, at: number) {
    if (mood === "neutral") {
      this.pendingMood = null;
      this.applyMood("neutral", at);
      return;
    }
    this.pendingMood = { mood, at };
  }

  private applyMood(mood: JudgeMood, now: number) {
    this.mood = mood;
    this.tiltBias = mood === "bored" ? 0.07 : 0;
    if (this.reduced) return;
    if (mood === "happy") {
      // 기뻐서 두세 번 들썩인다.
      for (let i = 0; i < 3; i++) {
        this.schedule(now + i * 320, () => { this.squash.v += 0.16; this.nod.v -= 0.6; });
      }
    } else if (mood === "bored") {
      this.nod.target = 0.55;
      this.lean.target = 0.012;
    } else if (mood === "angry") {
      this.nod.target = 0.3;
      this.shakeStart = now;
      this.squash.v -= 0.08;
    }
  }

  /** 팻말 내리기: 지금 보이는 그림 바로 아래부터 같은 그림을 거꾸로 지나 팔을 내린다. */
  lower(now: number) {
    this.queue = [];
    this.pendingMood = null;
    this.mood = "neutral";
    this.tiltBias = 0;
    // 예비 동작 중에 취소돼도 움츠림·끄덕임이 남지 않게 먼저 되돌린다.
    this.squash.target = 0; this.nod.target = 0; this.lean.target = 0; this.yawBiasTarget = 0;
    if (this.set !== "jury") return;
    this.dropPendingBlinks(now);
    if (this.frameTo === "rest") return;
    if (this.reduced) {
      this.showFrame("rest", now, 0);
      this.yawBias = 0;
      return;
    }
    const seq = RAISE_SEQUENCE[this.id];
    const idx = Math.max(1, seq.indexOf(this.shownPose(now)));
    seq.slice(0, idx).reverse().forEach((pose, i) =>
      this.schedule(now + i * LOWER_STEP_MS, (t) => {
        this.showFrame(pose, t, pose === "rest" ? 50 : 28);
        if (pose === "rest") this.squash.v -= 0.3;
      }),
    );
  }

  /** 팻말을 즉시 내린 상태로 되돌린다(화면 밖에서 다음 참가자를 준비할 때). */
  reset() {
    this.queue = [];
    this.blinks = [];
    this.pendingMood = null;
    this.mood = "neutral";
    this.lid = this.blush = this.anger = this.tiltBias = 0;
    this.shakeStart = -Infinity;
    this.frameFrom = this.frameTo = "rest";
    this.mixDur = 0;
    this.yawBias = this.yawBiasTarget = 0;
    for (const spring of [this.squash, this.lean, this.nod]) spring.x = spring.v = spring.target = 0;
  }

  update(now: number, dt: number) {
    // 밀린 예약은 예약 시각 기준으로 처리해, 프레임이 늦게 와도 지금 있어야 할 그림·섞임 정도에 맞춘다.
    while (this.queue.length && this.queue[0].at <= now) {
      const job = this.queue.shift()!;
      job.fn(job.at);
    }
    if (this.pendingMood && now >= this.pendingMood.at) {
      const { mood, at } = this.pendingMood;
      this.pendingMood = null;
      this.applyMood(mood, Math.max(at, now - 50));
    }
    const follow = this.reduced ? 1 : Math.min(1, dt * 5);
    this.lid += ((this.mood === "bored" ? 0.4 : this.mood === "angry" ? 0.2 : 0) - this.lid) * follow;
    this.blush += ((this.mood === "happy" ? 1 : 0) - this.blush) * follow;
    this.anger += ((this.mood === "angry" ? 1 : 0) - this.anger) * follow;
    this.squash.step(dt, this.reduced);
    this.lean.step(dt, this.reduced);
    this.nod.step(dt, this.reduced);
    this.yawBias += (this.yawBiasTarget - this.yawBias) * Math.min(1, dt * 4);
    if (now >= this.nextBlinkAt) {
      // 팔을 올리고 내리는 중에는 깜빡이지 않고 조금 미룬다.
      const busy = this.queue.length > 0 || this.mixValue(now) < 1 || (this.frameTo !== "rest" && this.frameTo !== "raise");
      if (busy) this.nextBlinkAt = now + 300;
      else {
        this.blinks.push(now);
        if (Math.random() < 0.1) this.blinks.push(now + 420);
        this.nextBlinkAt = now + 2500 + Math.random() * 4000;
      }
    }
    this.blinks = this.blinks.filter((start) => now - start < 600);
  }

  /** 지금 눈을 얼마나 감았는지(0~1). 빠르게 감고(110ms) 잠깐 멈췄다가(50ms) 천천히 뜬다(170ms). */
  private blinkAmount(now: number) {
    let amount = 0;
    for (const start of this.blinks) {
      const t = now - start;
      if (t < 0) continue;
      const v = this.reduced ? (t < 160 ? 1 : 0) : t < 110 ? ease(t / 110) : t < 160 ? 1 : t < 330 ? 1 - ease((t - 160) / 170) : 0;
      amount = Math.max(amount, v);
    }
    return amount;
  }

  private paddleBox(pose: string): Box | null {
    return this.set === "jury" && pose !== "rest" ? (PADDLE_BOXES[this.id][pose] ?? null) : null;
  }
  /** 원근을 줄 팻말 영역(크림색 면 + 금테). */
  private paddleRect(pose: string): Box {
    const box = this.paddleBox(pose);
    return box ? [box[0] - 0.03, box[1] - 0.03, box[2] + 0.03, box[3] + 0.03] : NO_RECT;
  }
  /** 팻말과 든 팔은 고개 움직임에 휘지 않도록 보호한다. */
  private protect(pose: string): Box {
    const box = this.paddleBox(pose);
    if (!box) return NO_RECT;
    const [x0, y0, x1] = box;
    return [x0 - 0.06, y0 - 0.04, Math.min(x1 + 0.02, 0.44), 0.8];
  }
  private blinkFrame(pose: string) {
    return pose === "raise" ? "raise-blink" : "rest-blink";
  }

  draw(now: number) {
    if (this.destroyed) return;
    if (!this.gl) {
      this.draw2d(now);
      return;
    }
    const gl = this.gl;
    const u = this.u;
    const r = this.rig;
    const t = now / 1000;
    const ph = this.phase;
    const idle = this.reduced ? 0 : 1;
    const breath = idle * Math.sin((t * 2 * Math.PI) / r.period + ph);
    const yawIdle = this.mood === "bored" ? 0.4 : 1;
    const yaw = this.yawBias + idle * yawIdle * (0.38 * Math.sin(t * 0.6 + ph) + 0.22 * Math.sin(t * 0.27 + ph * 2));
    // 갸웃: 얼굴만 휘지 않고 캐릭터 전체가 아래 가운데를 축으로 ±3도 기운다(2.2초 주기).
    const ponderLean = this.mode === "ponder" ? idle * ((3 * Math.PI) / 180) * Math.sin((t * 2 * Math.PI) / 2.2 + this.ponderOffset) : 0;
    const tilt = (this.mode === "ponder" ? 0 : idle * 0.02 * Math.sin(t * 0.45 + ph)) + this.tiltBias;
    // 화난 표정: 0.9초 동안 고개를 빠르게 젓다가 멈춘다.
    const shakeT = (now - this.shakeStart) / 1000;
    const shake = idle * (shakeT >= 0 && shakeT < 0.9 ? 0.55 * Math.sin(shakeT * 28) * (1 - shakeT / 0.9) : 0);
    // 머리카락은 몸이 기울 때 반대쪽으로 살짝 늦게 따라온다.
    const sway = idle * (0.75 * Math.sin(t * 1.3 + ph) + 0.25 * Math.sin(t * 2.3 + ph)) - this.lean.v * 0.9 + tilt * 6 - ponderLean * 4;

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex[this.frameFrom]);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex[this.frameTo]);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.tex[this.blinkFrame(this.frameFrom)]);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.tex[this.blinkFrame(this.frameTo)]);
    gl.uniform1i(u.uTexA, 0); gl.uniform1i(u.uTexB, 1); gl.uniform1i(u.uBlinkA, 2); gl.uniform1i(u.uBlinkB, 3);
    gl.uniform4fv(u.uEyeA, eyeBox(this.set, this.id, this.frameFrom) ?? NO_RECT);
    gl.uniform4fv(u.uEyeB, eyeBox(this.set, this.id, this.frameTo) ?? NO_RECT);
    gl.uniform1f(u.uBlink, Math.max(this.blinkAmount(now), this.lid));
    gl.uniform1f(u.uBlush, this.blush);
    gl.uniform1f(u.uAnger, this.anger);
    gl.uniform1f(u.uMix, this.mixValue(now));
    gl.uniform4fv(u.uCrop, this.crop); gl.uniform4fv(u.uView, this.view);
    gl.uniform2fv(u.uHead, r.head); gl.uniform2fv(u.uHeadR, r.headR); gl.uniform1f(u.uNeck, r.neck);
    gl.uniform1f(u.uBreath, breath); gl.uniform1f(u.uYaw, yaw + shake); gl.uniform1f(u.uTilt, tilt);
    gl.uniform1f(u.uNod, this.nod.x); gl.uniform1f(u.uLean, this.lean.x + ponderLean); gl.uniform1f(u.uSquash, this.squash.x);
    gl.uniform1f(u.uSway, sway); gl.uniform1f(u.uHairAmp, r.hair); gl.uniform1f(u.uLight, this.light);
    gl.uniform4fv(u.uProtA, this.protect(this.frameFrom)); gl.uniform4fv(u.uProtB, this.protect(this.frameTo));
    gl.uniform4fv(u.uPadA, this.paddleRect(this.frameFrom)); gl.uniform4fv(u.uPadB, this.paddleRect(this.frameTo));
    gl.uniform2fv(u.uSkew, this.skew);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
  }

  /** WebGL이 없을 때: 휘지 않는 그림을 섞어 그린다(팻말 원근·깜빡임 없음). */
  private draw2d(now: number) {
    const ctx = this.ctx2d;
    if (!ctx) return;
    const { width, height } = this.canvas;
    const [vx0, vy0, vx1, vy1] = this.view;
    const sx = width / (vx1 - vx0);
    const sy = height / (vy1 - vy0);
    ctx.clearRect(0, 0, width, height);
    const drawPose = (pose: string, alpha: number) => {
      const source = this.cache2d[pose] ?? this.sources[pose];
      if (!source || alpha <= 0) return;
      const [cx0, cy0, cx1, cy1] = this.crop;
      ctx.globalAlpha = alpha;
      ctx.drawImage(
        source,
        cx0 * source.width, cy0 * source.height, (cx1 - cx0) * source.width, (cy1 - cy0) * source.height,
        (cx0 - vx0) * sx, (cy0 - vy0) * sy, (cx1 - cx0) * sx, (cy1 - cy0) * sy,
      );
    };
    const mix = this.mixValue(now);
    drawPose(this.frameFrom, 1 - mix);
    drawPose(this.frameTo, mix);
    ctx.globalAlpha = 1;
  }
}

// ───────────────── 그림 불러오기(한 번 불러온 그림은 다시 쓴다) ─────────────────
const imageCache = new Map<string, Promise<HTMLImageElement>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  let promise = imageCache.get(src);
  if (!promise) {
    promise = new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => {
        imageCache.delete(src);
        reject(new Error(`심사위원 그림을 불러오지 못했습니다: ${src}`));
      };
      img.src = src;
    });
    imageCache.set(src, promise);
  }
  return promise;
}

/** 한 심사위원의 세트 그림을 모두 불러온다(파일 이름 → 그림). */
export async function loadJudgeImages(set: JudgeSet, id: JudgeId, srcOf: (id: JudgeId, file: string) => string): Promise<Images> {
  const files = Object.values(framesFor(set, id));
  const images = await Promise.all(files.map((file) => loadImage(srcOf(id, file))));
  return Object.fromEntries(files.map((file, i) => [file, images[i]]));
}

/** 다음 화면에서 쓸 그림을 미리 받아 둔다(실패는 무시하고, 실제로 쓸 때 다시 시도한다). */
export function preloadJudgeImages(sources: readonly string[]) {
  for (const src of sources) loadImage(src).catch(() => {});
}

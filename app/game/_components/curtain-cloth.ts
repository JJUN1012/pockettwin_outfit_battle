/*
 * 무대 커튼의 스웨이드 천(WebGL). stage-curtain.tsx가 주름 천 자리에 캔버스를 붙여 쓴다.
 * 그림 파일 없이 셰이더가 매 프레임 천과 아랫단 레이스를 그린다.
 * - 레이스(물결 띠·금색 줄·그림자)는 CSS 아랫단(.stage-curtain-hem, .velvet-valance)과 같은 모양·색이고,
 *   천 아랫자락의 흔들림을 그대로 이어받아(아래로 갈수록 조금 더) 천과 붙어 함께 움직인다. 내려앉을 때 살짝 출렁인다.
 * - 주름: 위(봉)로 갈수록 촘촘히 모이고 아래로 갈수록 넓어지며, 간격·깊이가 고르지 않고 살짝 구불거린다.
 * - 스웨이드 빛: 광택 없이 빛을 부드럽게 머금는다. 주름 비탈은 둥글게 밝고 골은 그늘지며,
 *   비스듬한 면은 아주 옅게 뿌옇게 밝아진다. 잔 털결과 얼룩을 옅게 더한다.
 * - 움직임: 위는 고정, 아래로 갈수록 늦고 크게 흔들린다(충격이 위에서 아래로 번진다). 움직이는 동안 잔물결.
 *   멈춰 있을 때도 아주 천천히 숨 쉬듯 흔들린다. 시간은 화면 시간 그대로 써서, 화면이 바뀌어 커튼이 새로
 *   그려져도 같은 순간에 같은 모양이다(충격도 모듈에 절대 시각으로 저장해 이어진다).
 * WebGL을 만들 수 없거나 컨텍스트를 잃으면 onFailure를 부른다(화면은 CSS 주름 천으로 돌아간다).
 */
import {
  clothCalm,
  clothEnvelope,
  clothKicksFor,
  clothPixelRatio,
  mergeClothKicks,
  removeFutureClothKicks,
  MAX_CLOTH_KICKS,
  type ClothKick,
  type ClothMode,
} from "../../../lib/game/curtain-motion";

let sharedKicks: ClothKick[] = [];

/** 커튼 움직임의 충격을 기록한다. 이 모듈의 모든 커튼이 같은 충격을 본다. */
export function addClothKicks(mode: ClothMode, startAt: number, endAt: number, now = performance.now()) {
  sharedKicks = mergeClothKicks(sharedKicks, clothKicksFor(mode, startAt, endAt), now);
}

/** 커튼 움직임이 끝나기 전에 화면을 떠나면 아직 오지 않은 충격을 지운다. */
export function cancelClothKicks(mode: ClothMode, startAt: number, endAt: number, now = performance.now()) {
  sharedKicks = removeFutureClothKicks(sharedKicks, clothKicksFor(mode, startAt, endAt), now);
}

const VERTEX = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uSize;     // 캔버스 CSS 크기(px): 천 폭(양옆 여유 포함) × (천 + 레이스 + 그림자 여유)
uniform float uClothH;  // 천(주름) 높이 px. 그 아래가 레이스
uniform float uRem;     // 1rem px
uniform float uDpr;     // 캔버스 픽셀 밀도(레이스 가장자리 부드럽게)
uniform float uCalm;    // 흔들림 세기(올라가 멈출 때 0으로)
uniform float uTime;
uniform vec3 uKick[${MAX_CLOTH_KICKS}];
uniform float uFlutter;
uniform float uDepth;
varying vec2 vUv;

const float TAU = 6.2831853;
const float FOLDS = 7.5;

/* 작은 배율만 쓰는 해시: 정밀도가 낮은(mediump) 휴대폰에서도 넘치지 않는다. */
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

/* 충격 하나의 흔들림: 무거운 천의 느린 감쇠 진동(약 1초 주기). age는 초.
   처음 0.3초 동안 부드럽게 붙는다: 멈춰 있던 천이 한 프레임 만에 빠르게 움직이기 시작하지 않는다. */
float kickWave(float age) {
  return age > 0.0 ? smoothstep(0.0, 0.3, age) * exp(-age / 0.9) * sin(age * 6.0) : 0.0;
}

/* 옆 흔들림(천 폭 비율). 위(v=0)는 봉에 걸려 움직이지 않고, 아래로 갈수록 크고 늦다. */
float sway(vec2 p) {
  float d = 0.0;
  for (int i = 0; i < ${MAX_CLOTH_KICKS}; i++) {
    vec3 k = uKick[i];
    d += k.y * kickWave(k.x - p.y * 0.22) * (1.0 + 0.35 * sin(TAU * (p.x * 1.3 + p.y * 0.4) + float(i) * 1.7));
  }
  d += 0.00225 * sin(uTime * 1.05 - p.y * 2.4 + p.x * 2.7) + 0.00125 * sin(uTime * 0.61 + p.x * 6.3 - p.y * 1.3);
  d += uFlutter * 0.007 * sin(uTime * 8.0 - p.y * 11.0 + p.x * 5.0);
  return uCalm * pow(p.y, 1.35) * d;
}

/* 내려앉을 때 아랫자락이 느슨해져 주름이 깊어지는 정도.
   위에서 아래로 번지는 맨 앞에서도 0에서 부드럽게 붙는다: 한 번에 붙으면 그 경계가 가로줄처럼 커튼을 훑고 내려가며 깨져 보인다. */
float slack(float v) {
  float s = 0.0;
  for (int i = 0; i < ${MAX_CLOTH_KICKS}; i++) {
    vec3 k = uKick[i];
    float age = k.x - v * 0.22;
    if (age > 0.0) s += k.z * smoothstep(0.0, 0.25, age) * exp(-age / 0.55) * (0.5 + 0.5 * cos(age * 6.0));
  }
  return s * v;
}

/* 천 좌표 q에서 주름 높이(앞으로 나온 정도, -1.2~1.2쯤). */
float folds(vec2 q) {
  // 가운데를 기준으로 위(봉)에서 조금 더 촘촘하다: 주름이 수직으로 내려오며 아래로 살짝 퍼진다.
  float n = FOLDS * (1.08 - 0.08 * q.y);
  float meander = 0.2 * sin(q.y * 2.6 + q.x * 1.9 + 0.9) + 0.12 * sin(q.y * 5.3 - q.x * 3.1)
    + uFlutter * 0.11 * smoothstep(0.15, 1.0, q.y) * sin(q.y * 7.0 - uTime * 7.0 + q.x * 3.0) + 0.05 * sin(uTime * 0.4 + q.x * 4.0);
  float th = TAU * ((q.x - 0.5) * n + 0.5 * FOLDS) + 0.55 * sin(TAU * q.x * 2.3 + 1.7) + meander;
  // 둥글고 넓은 마루, 좁게 접힌 골(천이 겹쳐 꺾이는 자리). 골 바닥도 매끄럽게 둥글린다:
  // 골이 뾰족하면(기울기가 끝없이 커지면) 1픽셀 선이 생겨 천이 조금만 움직여도 지직거린다.
  float h = 2.0 * (1.0 - exp(-1.4 * (1.0 + cos(th)))) / (1.0 - exp(-2.8)) - 1.0;
  return h * (0.78 + 0.22 * sin(th * 0.37 + 1.3));
}

float depthPx(float v) {
  return uSize.x / FOLDS * 0.36 * uDepth * (0.86 + 0.28 * v) * (1.0 + slack(v));
}

/* 화면 점 p의 주름 높이(px). 흔들림만큼 천 좌표를 옮겨 읽는다. */
float surface(vec2 p) {
  return depthPx(p.y) * folds(vec2(p.x - sway(p), p.y));
}

vec3 clothColor(vec2 uv) {
  vec2 px = 1.0 / vec2(uSize.x, uClothH);
  float h0 = surface(uv);
  float hx = surface(uv + vec2(1.5 * px.x, 0.0));
  float hy = surface(uv + vec2(0.0, 1.5 * px.y));
  vec3 n = normalize(vec3(-(hx - h0) / 1.5, -(hy - h0) / 1.5, 1.0));
  float hn = h0 / max(depthPx(uv.y), 0.001);

  // 왼쪽 위 앞에서 오는 조명: 주름마다 한쪽 비탈은 밝고 반대쪽은 그늘져 둥근 기둥처럼 보인다.
  vec3 light = normalize(vec3(-0.62, -0.42, 0.72));
  float diffuse = clamp((dot(n, light) + 0.6) / 1.6, 0.0, 1.0);
  float rim = pow(1.0 - n.z, 1.8);
  float ao = mix(0.5, 1.0, smoothstep(-1.0, 0.55, hn));
  // 오른쪽에서 약하게 받쳐 주는 빛: 그늘진 비탈도 검지 않고 깊은 붉은색으로 남는다.
  float fill = clamp(dot(n, normalize(vec3(0.7, -0.1, 0.7))), 0.0, 1.0);

  vec2 q = vec2(uv.x - sway(uv), uv.y);
  float mottle = vnoise(q * vec2(6.0, 9.0));
  // 잔 털결: 한 칸은 화면에서 약 8px 이상이고 세로로 조금 길다. 픽셀 크기 무늬는 흔들릴 때 지직거린다.
  vec2 napScale = vec2(uSize.x / 9.0, uClothH / 14.0);
  float nap = vnoise(q * napScale);

  vec3 base = vec3(0.62, 0.14, 0.20);
  vec3 col = base * (0.42 + 0.62 * diffuse + 0.16 * fill) * ao;
  // 스웨이드: 비스듬한 비탈에서 털끝이 빛을 머금어 아주 옅게 뿌옇게 밝아진다.
  vec3 dusty = mix(base, vec3(0.78, 0.62, 0.62), 0.5);
  col += dusty * rim * diffuse * ao * 0.07;
  col *= 0.95 + 0.06 * mottle + 0.04 * nap;

  vec2 fromSpot = vec2((uv.x - 0.5) * 1.7, (uv.y - 0.32) * 1.5 * uClothH / uSize.x * 0.5);
  col *= 0.88 + 0.17 * exp(-dot(fromSpot, fromSpot) * 3.0);
  col *= mix(0.7, 1.0, smoothstep(0.0, 0.14, uv.y));
  col *= mix(1.0, 0.84, smoothstep(0.8, 1.0, uv.y));
  // 아주 작은 고정 디더(±0.5/255): 매끈한 붉은 그라디언트에 띠가 생기지 않게 한다. 픽셀에 고정이라 움직여도 반짝이지 않는다.
  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  return col;
}

/* 내려앉을 때 레이스가 위아래로 살짝 늘었다 줄며 출렁이는 정도. */
float laceStretch() {
  float s = 0.0;
  for (int i = 0; i < ${MAX_CLOTH_KICKS}; i++) {
    vec3 k = uKick[i];
    s += k.z * 0.08 * kickWave(k.x - 0.24);
  }
  return 1.0 + uCalm * s;
}

/* 아랫단 레이스(미리 곱한 알파). p는 천 좌표(p.y > 1), yh는 천 아래 끝에서 잰 px.
   모양: 위 0.8rem 띠(#521222→#7a1f33) + 2rem마다 반지름 0.95rem 반원 물결 + 0.78rem 금색 줄 + 그림자(0 4px 6px, 0.45). */
vec4 lace(vec2 p, float yh) {
  float R = uRem;
  float aa = 1.0 / uDpr;
  float hemW = uSize.x - 3.0 * R;
  // 천 아랫자락의 흔들림을 그대로 이어받는다(같은 함수라 이음매에서 천과 정확히 같이 움직이고, 아래로 갈수록 조금 더).
  float xh = (p.x - sway(p)) * uSize.x - 1.5 * R;
  float y = yh / laceStretch();
  float tile = mod(xh, 2.0 * R) - R;

  vec3 dark = vec3(0.322, 0.071, 0.133);
  vec3 velvet = vec3(0.478, 0.122, 0.200);
  float bandA = 1.0 - smoothstep(0.8 * R - 0.5 * aa, 0.8 * R + 0.5 * aa, y);
  vec3 bandCol = mix(dark, velvet, clamp(y / (0.8 * R), 0.0, 1.0));
  float dy = y - 0.75 * R;
  float dDisc = length(vec2(tile, dy)) - 0.95 * R;
  float discA = (1.0 - smoothstep(-0.5 * aa, 0.05 * R + 0.5 * aa, dDisc)) * step(0.0, dy);
  float shapeA = discA + bandA * (1.0 - discA);
  vec3 premul = velvet * discA + bandCol * bandA * (1.0 - discA);
  // 움직이는 동안 천 아래 끝의 주름 명암이 레이스에도 옅게 이어진다(천에 모아 꿰맨 것처럼). 멈추면 CSS 아랫단과 같은 단색.
  float gather = folds(vec2(p.x - sway(vec2(p.x, 1.0)), 1.0));
  premul *= 1.0 + 0.1 * uCalm * clamp(gather, -1.0, 1.0);

  // 금색 줄: 가운데 70%는 불투명도가 일정하고 양 끝 15%에서 사라진다.
  float u = xh / hemW;
  float fade = clamp(u / 0.15, 0.0, 1.0) * clamp((1.0 - u) / 0.15, 0.0, 1.0);
  float lineTop = 0.78 * R;
  float lineA = 0.5 * fade * smoothstep(lineTop - 0.5 * aa, lineTop + 0.5 * aa, y) * (1.0 - smoothstep(lineTop + 2.0 - 0.5 * aa, lineTop + 2.0 + 0.5 * aa, y));
  premul = vec3(0.788, 0.639, 0.361) * lineA + premul * (1.0 - lineA);
  float alpha = lineA + shapeA * (1.0 - lineA);

  // 그림자: 레이스 모양을 4px 아래로 옮겨 흐리게(검정 0.45).
  float ys = y - 4.0;
  float dShadow = min(max(-ys, ys - 0.8 * R), length(vec2(tile, ys - 0.75 * R)) - 0.95 * R);
  float shadowA = 0.45 * (1.0 - smoothstep(-7.0, 7.0, dShadow));
  return vec4(premul, alpha + shadowA * (1.0 - alpha));
}

void main() {
  float yPx = vUv.y * uSize.y;
  float v = yPx / uClothH;
  if (v <= 1.0) {
    gl_FragColor = vec4(clothColor(vec2(vUv.x, v)), 1.0);
  } else {
    gl_FragColor = lace(vec2(vUv.x, v), yPx - uClothH);
  }
}`;

export type ClothMotion = { mode: ClothMode; startAt: number; endAt: number };

export class CurtainCloth {
  private gl: WebGLRenderingContext;
  private program: WebGLProgram;
  private buffer: WebGLBuffer;
  private uniforms: Record<string, WebGLUniformLocation | null>;
  private motion: ClothMotion = { mode: "closed", startAt: 0, endAt: 0 };
  private kicks = new Float32Array(MAX_CLOTH_KICKS * 3);
  private width = 1;
  private height = 1;
  private clothHeight = 1;
  private remPx = 16;
  private ratio = 1;
  private destroyed = false;
  private readonly onLost: (event: Event) => void;

  constructor(private canvas: HTMLCanvasElement, onFailure: () => void) {
    const gl = canvas.getContext("webgl", {
      // 레이스 물결 사이와 그림자는 비친다(미리 곱한 알파).
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: "low-power",
    });
    if (!gl) throw new Error("WebGL is not available for the curtain.");
    this.gl = gl;
    try {
      this.program = link(gl, compile(gl, gl.VERTEX_SHADER, VERTEX), compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
      const buffer = gl.createBuffer();
      if (!buffer) throw new Error("Could not create the curtain buffer.");
      this.buffer = buffer;
    } catch (error) {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      throw error;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.useProgram(this.program);
    const position = gl.getAttribLocation(this.program, "aPos");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    this.uniforms = Object.fromEntries(
      ["uSize", "uClothH", "uRem", "uDpr", "uCalm", "uTime", "uKick", "uFlutter", "uDepth"].map((name) => [name, gl.getUniformLocation(this.program, name)]),
    );
    this.onLost = (event: Event) => {
      event.preventDefault();
      if (!this.destroyed) onFailure();
    };
    canvas.addEventListener("webglcontextlost", this.onLost);
  }

  setMotion(motion: ClothMotion) {
    this.motion = motion;
  }

  /**
   * CSS 크기(px). width × height는 캔버스 전체(천 + 레이스 + 그림자 여유), clothHeight는 천(주름) 높이, remPx는 1rem.
   * 캔버스를 화면 픽셀에 맞춰 그린다(clothPixelRatio).
   */
  resize(width: number, height: number, clothHeight: number, remPx: number) {
    if (width <= 0 || height <= 0 || clothHeight <= 0) return;
    const ratio = clothPixelRatio(window.devicePixelRatio || 1);
    this.width = width;
    this.height = height;
    this.clothHeight = clothHeight;
    this.remPx = remPx;
    this.ratio = ratio;
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.canvas.width = Math.max(1, Math.round(width * ratio));
    this.canvas.height = Math.max(1, Math.round(height * ratio));
  }

  /** now: performance.now(). still이면 흔들림 없이 가만히 있는 천(동작 줄이기). */
  draw(now: number, still = false) {
    if (this.destroyed) return;
    const { gl, uniforms: u } = this;
    const { flutter, depth } = still ? { flutter: 0, depth: 1 } : clothEnvelope(this.motion.mode, now, this.motion.startAt, this.motion.endAt);
    this.kicks.fill(0);
    if (!still) {
      sharedKicks.forEach((kick, index) => {
        this.kicks[index * 3] = (now - kick.at) / 1000;
        this.kicks[index * 3 + 1] = kick.amp;
        this.kicks[index * 3 + 2] = kick.depth;
      });
    }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(u.uSize, this.width, this.height);
    gl.uniform1f(u.uClothH, this.clothHeight);
    gl.uniform1f(u.uRem, this.remPx);
    gl.uniform1f(u.uDpr, this.ratio);
    // 동작 줄이기(still)에서는 흔들림 없이 CSS 아랫단과 같은 자리에 둔다.
    gl.uniform1f(u.uCalm, still ? 0 : clothCalm(this.motion.mode, now, this.motion.endAt));
    // 화면 시간(초). 정밀도를 위해 한 시간마다 되감는다(되감는 순간에만 잔흔들림이 한 번 바뀐다).
    gl.uniform1f(u.uTime, still ? 0 : (now / 1000) % 3600);
    gl.uniform3fv(u.uKick, this.kicks);
    gl.uniform1f(u.uFlutter, flutter);
    gl.uniform1f(u.uDepth, depth);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    const { gl } = this;
    gl.deleteBuffer(this.buffer);
    gl.deleteProgram(this.program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Could not create a curtain shader.");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Curtain shader failed to compile: ${log}`);
  }
  return shader;
}

function link(gl: WebGLRenderingContext, vertex: WebGLShader, fragment: WebGLShader) {
  const program = gl.createProgram();
  if (!program) throw new Error("Could not create the curtain program.");
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`Curtain program failed to link: ${log}`);
  }
  return program;
}

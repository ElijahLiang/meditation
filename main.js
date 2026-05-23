const canvas = document.querySelector("#breath-canvas");
const gl = canvas.getContext("webgl", {
  antialias: false,
  alpha: false,
  powerPreference: "high-performance",
});

if (!gl) {
  document.body.innerHTML = "<p>当前浏览器不支持 WebGL。</p>";
  throw new Error("WebGL is not available");
}

const vertexSource = `
attribute vec2 aPosition;

void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const fragmentSource = `
precision highp float;

uniform vec2 iResolution;
uniform float iTime;
uniform vec2 uGaze;
uniform float uGazePresence;
uniform float uBreath;

#define PI 3.14159265359
#define TAU 6.28318530718

mat2 rot(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, s, -s, c);
}

vec2 pmod(vec2 p, float r) {
    float a = atan(p.x, p.y) + PI / r;
    float n = TAU / r;
    a = floor(a / n) * n;
    return p * rot(-a);
}

float box(vec3 p, vec3 b) {
    vec3 d = abs(p) - b;
    return min(max(d.x, max(d.y, d.z)), 0.0) + length(max(d, 0.0));
}

float ifsBox(vec3 p) {
    for (int i = 0; i < 5; i++) {
        p = abs(p) - 1.0;
        p.xy *= rot(iTime * 0.18);
        p.xz *= rot(iTime * 0.08);
    }

    p.xz *= rot(iTime * 0.25);

    return box(p, vec3(0.35, 0.75, 0.28));
}

float map(vec3 p) {
    vec3 p1 = p;

    p1.x = mod(p1.x - 5.0, 10.0) - 5.0;
    p1.y = mod(p1.y - 5.0, 10.0) - 5.0;
    p1.z = mod(p1.z, 16.0) - 8.0;

    p1.xy = pmod(p1.xy, 10.0);

    return ifsBox(p1);
}

vec3 colorRing(vec2 uv, float z) {
    vec3 c = vec3(0.0);

    for (int i = 0; i < 3; i++) {
        float fi = float(i);

        vec2 p = uv;

        p -= 0.5;
        p.x *= iResolution.x / iResolution.y;

        float t = iTime * 0.35 + fi * 0.7 + z * 0.08;

        p *= rot(t);

        float l = length(p);

        vec2 q = p;

        q += p / max(l, 0.001) * (
            sin(z + fi * 1.7) * 0.35 +
            abs(sin(l * 8.0 - z - fi)) * 0.25
        );

        float grid = length(mod(q * 9.0, 1.0) - 0.5);

        c[i] += 0.018 / max(grid, 0.01);
    }

    return c;
}

vec3 saturateColor(vec3 col, float amount) {
    float gray = dot(col, vec3(0.299, 0.587, 0.114));
    return mix(vec3(gray), col, amount);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
    vec2 screenUv = fragCoord.xy / iResolution.xy;

    vec2 p = (fragCoord.xy * 2.0 - iResolution.xy) / min(iResolution.x, iResolution.y);
    vec2 gaze = (uGaze - 0.5) * 2.0 * uGazePresence;

    vec3 cPos = vec3(gaze * 0.55, -3.0 * iTime * (0.88 + uBreath * 0.16));

    vec3 cDir = normalize(vec3(gaze * 0.10, -1.0));
    vec3 cUp = vec3(sin(iTime * 0.25 + gaze.x * 0.45) * 0.2, 1.0, 0.0);
    vec3 cSide = normalize(cross(cDir, cUp));

    vec3 ray = normalize(cSide * p.x + cUp * p.y + cDir);

    float acc = 0.0;
    float acc2 = 0.0;
    float t = 0.0;

    vec3 ringCol = vec3(0.0);

    for (int i = 0; i < 99; i++) {
        vec3 pos = cPos + ray * t;

        float dist = map(pos);

        dist = max(abs(dist), 0.025);

        float a = exp(-dist * 3.0);

        if (mod(length(pos) + 24.0 * iTime, 30.0) < 3.0) {
            a *= 2.0;
            acc2 += a;
        }

        acc += a;

        vec2 projectedUv = screenUv + pos.xy * 0.015 + gaze * 0.025;

        vec3 spectral = 0.5 + 0.5 * cos(
            TAU * (
                vec3(0.00, 0.33, 0.67)
                + pos.z * 0.035
                + float(i) * 0.015
            )
        );

        ringCol += colorRing(projectedUv, pos.z + float(i) * 0.02)
                 * spectral
                 * a
                 * 0.065;

        t += dist * 0.5;
    }

    vec3 baseCol = vec3(
        acc * 0.010 + acc2 * 0.020,
        acc * 0.007 + acc2 * 0.014,
        acc * 0.018 + acc2 * 0.026
    );

    vec3 tintA = vec3(1.00, 0.18, 0.08);
    vec3 tintB = vec3(0.05, 0.95, 0.75);
    vec3 tintC = vec3(0.25, 0.25, 1.00);

    baseCol = baseCol.r * tintA
            + baseCol.g * tintB
            + baseCol.b * tintC;

    ringCol *= vec3(1.45, 1.15, 1.75);

    vec2 centerUv = screenUv - 0.5 - gaze * 0.09;
    centerUv.x *= iResolution.x / iResolution.y;

    float centerDist = length(centerUv);

    vec3 glow = vec3(
        0.020 / max(centerDist, 0.035),
        0.018 / max(abs(centerDist - 0.12), 0.050),
        0.024 / max(abs(centerDist - 0.22), 0.060)
    );

    vec3 glowColor = vec3(1.00, 0.32, 0.08) * glow.r
                   + vec3(0.00, 0.75, 1.00) * glow.g
                   + vec3(0.80, 0.12, 1.00) * glow.b;

    vec3 col = baseCol + ringCol * (1.35 + uBreath * 0.12) + glowColor * (0.14 + uBreath * 0.08);

    float vignette = smoothstep(1.25, 0.10, length(p));
    col *= vignette;

    col = col / (1.0 + col);

    col = saturateColor(col, 3.2);
    col *= vec3(1.08, 1.04, 1.16);

    col = pow(col, vec3(0.70));

    fragColor = vec4(col, 1.0);
}

void main() {
  mainImage(gl_FragColor, gl_FragCoord.xy);
}
`;

function createShader(type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const error = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(error);
  }

  return shader;
}

function createProgram(vertex, fragment) {
  const program = gl.createProgram();
  gl.attachShader(program, createShader(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, createShader(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const error = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(error);
  }

  return program;
}

const program = createProgram(vertexSource, fragmentSource);
const positionBuffer = gl.createBuffer();
const positions = new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);

gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
gl.useProgram(program);

const positionLocation = gl.getAttribLocation(program, "aPosition");
const uniforms = {
  resolution: gl.getUniformLocation(program, "iResolution"),
  time: gl.getUniformLocation(program, "iTime"),
  gaze: gl.getUniformLocation(program, "uGaze"),
  gazePresence: gl.getUniformLocation(program, "uGazePresence"),
  breath: gl.getUniformLocation(program, "uBreath"),
};

gl.enableVertexAttribArray(positionLocation);
gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

const state = {
  mode: "idle",
  targetBreath: 0,
  breath: 0,
  previousBreath: 0,
  pointer: [0.5, 0.5],
  holding: false,
  micLevel: 0,
  gaze: [0.5, 0.5],
  targetGaze: [0.5, 0.5],
  gazePresence: 0,
  targetGazePresence: 0,
  calibrationCenter: [0.5, 0.5],
  calibrationSamples: 0,
  calibrationStartedAt: 0,
};

let faceLandmarker;
let gazeStream;
let lastGazeInference = 0;
let lastVideoTime = -1;
let micContext;
let micAnalyser;
let micData;
let micEnabled = false;
const video = document.querySelector("#gaze-video");
const introPanel = document.querySelector('[data-panel="intro"]');
const sessionPanel = document.querySelector('[data-panel="session"]');
const calibrationPanel = document.querySelector('[data-panel="calibration"]');
const sessionStatus = document.querySelector("#session-status");
const calibrationStatus = document.querySelector("#calibration-status");
const startGazeButton = document.querySelector("#start-gaze");
const fallbackButton = document.querySelector("#fallback-mode");
const micToggle = document.querySelector("#mic-toggle");

setMode("idle");

function resize() {
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
  const width = Math.floor(window.innerWidth * pixelRatio);
  const height = Math.floor(window.innerHeight * pixelRatio);

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
  }
}

const MEDIAPIPE_VERSION = "0.10.21";
const MEDIAPIPE_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}`;
const CAMERA_TIMEOUT_MS = 15000;

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      window.setTimeout(() => reject(new Error("timeout")), ms);
    }),
  ]);
}

function setMode(mode, message = "") {
  state.mode = mode;
  setPanelVisible(introPanel, mode === "idle");
  setPanelVisible(sessionPanel, mode === "session" || mode === "fallback");
  setPanelVisible(calibrationPanel, mode === "permission" || mode === "calibrating");

  if (message) {
    if (mode === "session" || mode === "fallback") {
      sessionStatus.textContent = message;
    }
    if (mode === "permission" || mode === "calibrating") {
      calibrationStatus.textContent = message;
    }
  }
}

function setPanelVisible(panel, isVisible) {
  panel.hidden = !isVisible;
  panel.setAttribute("aria-hidden", String(!isVisible));
  panel.inert = !isVisible;
}

function setHolding(isHolding) {
  state.holding = isHolding;
  sessionPanel.classList.toggle("is-quiet", isHolding);
}

function updatePointer(event) {
  const touch = event.touches?.[0] ?? event;
  state.pointer = [
    touch.clientX / Math.max(window.innerWidth, 1),
    touch.clientY / Math.max(window.innerHeight, 1),
  ];
}

window.addEventListener("resize", resize);
window.addEventListener("pointerdown", (event) => {
  if (event.target.closest("button")) {
    return;
  }

  updatePointer(event);
  setHolding(true);
});
window.addEventListener("pointermove", updatePointer);
window.addEventListener("pointerup", () => setHolding(false));
window.addEventListener("pointercancel", () => setHolding(false));
window.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    setHolding(true);
  }
});
window.addEventListener("keyup", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    setHolding(false);
  }
});

async function loadFaceLandmarker() {
  if (faceLandmarker) {
    return faceLandmarker;
  }

  const vision = await import(`${MEDIAPIPE_BASE}/vision_bundle.mjs`);
  const fileset = await vision.FilesetResolver.forVisionTasks(`${MEDIAPIPE_BASE}/wasm`);

  faceLandmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath:
        "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task",
      delegate: "GPU",
    },
    runningMode: "VIDEO",
    numFaces: 1,
  });

  return faceLandmarker;
}

async function startGazeSession() {
  let stream;

  try {
    setMode("permission", "正在请求前置摄像头权限...");

    [stream, faceLandmarker] = await Promise.all([
      withTimeout(
        navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        }),
        CAMERA_TIMEOUT_MS
      ),
      loadFaceLandmarker(),
    ]);

    gazeStream = stream;
    video.srcObject = stream;
    await video.play();

    state.calibrationCenter = [0.5, 0.5];
    state.calibrationSamples = 0;
    state.calibrationStartedAt = performance.now();
    setMode("calibrating", "请自然看向屏幕中心");
  } catch {
    stream?.getTracks().forEach((track) => track.stop());
    startFallbackMode("摄像头或模型不可用，已切换为触控体验。");
  }
}

function startFallbackMode(message = "触控模式已开启。轻按屏幕或拖动目光点来影响画面。") {
  gazeStream?.getTracks().forEach((track) => track.stop());
  gazeStream = undefined;
  state.targetGazePresence = 0.45;
  setMode("fallback", message);
}

function estimateRawGaze(landmarks) {
  const leftEyeOuter = landmarks[33];
  const rightEyeOuter = landmarks[263];
  const nose = landmarks[1];
  const forehead = landmarks[10];
  const chin = landmarks[152];

  if (!leftEyeOuter || !rightEyeOuter || !nose || !forehead || !chin) {
    return null;
  }

  const eyeCenter = [
    (leftEyeOuter.x + rightEyeOuter.x) * 0.5,
    (leftEyeOuter.y + rightEyeOuter.y) * 0.5,
  ];
  const faceHeight = Math.max(Math.abs(chin.y - forehead.y), 0.001);
  const yaw = (nose.x - eyeCenter[0]) / Math.max(Math.abs(rightEyeOuter.x - leftEyeOuter.x), 0.001);
  const pitch = (nose.y - eyeCenter[1]) / faceHeight;

  return [
    clamp(0.5 - yaw * 1.5, 0, 1),
    clamp(0.5 + (pitch - 0.18) * 1.8, 0, 1),
  ];
}

function updateCameraGaze(now) {
  if (!faceLandmarker || !video.srcObject || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
    return;
  }

  if (now - lastGazeInference < 80 || video.currentTime === lastVideoTime) {
    return;
  }

  lastGazeInference = now;
  lastVideoTime = video.currentTime;

  const result = faceLandmarker.detectForVideo(video, now);
  const landmarks = result.faceLandmarks?.[0];

  if (!landmarks) {
    state.targetGazePresence = 0;
    if (state.mode === "session") {
      sessionStatus.textContent = "没有检测到面部，画面回到安静中心。";
    }
    return;
  }

  const rawGaze = estimateRawGaze(landmarks);
  if (!rawGaze) {
    return;
  }

  if (state.mode === "calibrating") {
    state.calibrationSamples += 1;
    const t = 1 / state.calibrationSamples;
    state.calibrationCenter[0] += (rawGaze[0] - state.calibrationCenter[0]) * t;
    state.calibrationCenter[1] += (rawGaze[1] - state.calibrationCenter[1]) * t;
    state.targetGaze = [0.5, 0.5];
    state.targetGazePresence = 0.7;

    if (now - state.calibrationStartedAt > 3000) {
      setMode("session", "眼动已开启。慢慢看向画面的不同区域。");
    }
    return;
  }

  const calibrated = [
    clamp(0.5 + (rawGaze[0] - state.calibrationCenter[0]) * 2.2, 0, 1),
    clamp(0.5 + (rawGaze[1] - state.calibrationCenter[1]) * 2.2, 0, 1),
  ];

  state.targetGaze = calibrated;
  state.targetGazePresence = 1;
}

function updateFallbackGaze() {
  if (state.mode !== "fallback") {
    return;
  }

  state.targetGaze = state.pointer;
  state.targetGazePresence = state.holding ? 0.9 : 0.35;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

startGazeButton.addEventListener("click", startGazeSession);
fallbackButton.addEventListener("click", () => startFallbackMode());

async function toggleMic() {
  if (micEnabled) {
    await micContext?.close();
    micEnabled = false;
    micToggle.textContent = "开启呼吸感应";
    state.micLevel = 0;
    return;
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: false,
      },
    });

    micContext = new AudioContext();
    micAnalyser = micContext.createAnalyser();
    micAnalyser.fftSize = 1024;
    micData = new Uint8Array(micAnalyser.frequencyBinCount);

    const source = micContext.createMediaStreamSource(stream);
    source.connect(micAnalyser);

    micEnabled = true;
    micToggle.textContent = "关闭呼吸感应";
  } catch (error) {
    micToggle.textContent = "麦克风不可用";
    console.warn(error);
  }
}

micToggle.addEventListener("pointerdown", (event) => event.stopPropagation());
micToggle.addEventListener("click", toggleMic);

function readMicLevel() {
  if (!micEnabled || !micAnalyser) {
    return 0;
  }

  micAnalyser.getByteFrequencyData(micData);

  let sum = 0;
  const bins = Math.min(18, micData.length);
  for (let i = 2; i < bins; i++) {
    sum += micData[i];
  }

  const average = sum / Math.max(bins - 2, 1);
  return Math.min(Math.max((average - 18) / 58, 0), 1);
}

function render(now) {
  resize();

  const time = now * 0.00038;
  updateCameraGaze(now);
  updateFallbackGaze();

  state.micLevel = state.micLevel * 0.94 + readMicLevel() * 0.06;
  state.targetBreath = Math.max(
    state.holding ? 0.72 : 0.08,
    state.micLevel * 0.76,
    state.targetGazePresence * 0.28
  );
  state.previousBreath = state.breath;
  state.breath += (state.targetBreath - state.breath) * (state.targetBreath > state.breath ? 0.012 : 0.009);
  state.gaze[0] += (state.targetGaze[0] - state.gaze[0]) * 0.045;
  state.gaze[1] += (state.targetGaze[1] - state.gaze[1]) * 0.045;
  state.gazePresence += (state.targetGazePresence - state.gazePresence) * 0.055;

  document.documentElement.style.setProperty("--breath", state.breath.toFixed(3));
  document.documentElement.style.setProperty("--gaze-x", state.gaze[0].toFixed(3));
  document.documentElement.style.setProperty("--gaze-y", state.gaze[1].toFixed(3));
  document.documentElement.style.setProperty("--gaze-presence", state.gazePresence.toFixed(3));

  gl.uniform2f(uniforms.resolution, canvas.width, canvas.height);
  gl.uniform1f(uniforms.time, time);
  gl.uniform2f(uniforms.gaze, state.gaze[0], state.gaze[1]);
  gl.uniform1f(uniforms.gazePresence, state.gazePresence);
  gl.uniform1f(uniforms.breath, state.breath);
  gl.drawArrays(gl.TRIANGLES, 0, 6);

  requestAnimationFrame(render);
}

resize();
requestAnimationFrame(render);

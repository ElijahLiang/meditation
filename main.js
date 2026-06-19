const canvas = document.querySelector("#breath-canvas");
const isRecordingMode = new URLSearchParams(window.location.search).has("record");
const rayMarchSteps = isRecordingMode ? 68 : 84;
const rayMarchGain = (99 / rayMarchSteps).toFixed(4);
const gazeInferenceInterval = isRecordingMode ? 140 : 80;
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
#define STEP_GAIN ${rayMarchGain}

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

    for (int i = 0; i < ${rayMarchSteps}; i++) {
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

    acc *= STEP_GAIN;
    acc2 *= STEP_GAIN;
    ringCol *= STEP_GAIN;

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
  sessionStartedAt: 0,
  elapsedBeforePause: 0,
  pausedFromMode: "fallback",
};

let faceLandmarker;
let gazeStream;
let lastGazeInference = 0;
let lastVideoTime = -1;
let micContext;
let micAnalyser;
let micData;
let micEnabled = false;
let micStream;
let gazeRequestToken = 0;
let musicEnabled = true;
let musicFadeFrame;
const video = document.querySelector("#gaze-video");
const sessionMusic = document.querySelector("#session-music");
const introPanel = document.querySelector('[data-panel="intro"]');
const sessionPanel = document.querySelector('[data-panel="session"]');
const calibrationPanel = document.querySelector('[data-panel="calibration"]');
const pausePanel = document.querySelector('[data-panel="pause"]');
const summaryPanel = document.querySelector('[data-panel="summary"]');
const sessionStatus = document.querySelector("#session-status");
const calibrationStatus = document.querySelector("#calibration-status");
const calibrationRing = document.querySelector(".calibration-ring");
const sessionTimer = document.querySelector("#session-timer");
const breathCue = document.querySelector("#breath-cue");
const interactionHint = document.querySelector("#interaction-hint");
const summaryDuration = document.querySelector("#summary-duration");
const startGazeButton = document.querySelector("#start-gaze");
const fallbackButton = document.querySelector("#fallback-mode");
const musicToggle = document.querySelector("#music-toggle");
const micToggle = document.querySelector("#mic-toggle");
const modeToggle = document.querySelector("#mode-toggle");
const pauseSessionButton = document.querySelector("#pause-session");
const endSessionButton = document.querySelector("#end-session");
const resumeSessionButton = document.querySelector("#resume-session");
const pauseEndSessionButton = document.querySelector("#pause-end-session");
const cancelCalibrationButton = document.querySelector("#cancel-calibration");
const restartSessionButton = document.querySelector("#restart-session");
const returnHomeButton = document.querySelector("#return-home");

setMode("idle");

function resize() {
  const viewportPixels = window.innerWidth * window.innerHeight;
  const dprLimit = isRecordingMode ? 1 : viewportPixels > 2_000_000 ? 1.1 : 1.35;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, dprLimit);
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
const MUSIC_VOLUME = 0.34;

sessionMusic.volume = 0;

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
  setPanelVisible(pausePanel, mode === "paused");
  setPanelVisible(summaryPanel, mode === "summary");
  document.body.classList.toggle("is-session-active", mode === "session" || mode === "fallback");

  if (message) {
    if (mode === "session" || mode === "fallback") {
      sessionStatus.textContent = message;
    }
    if (mode === "permission" || mode === "calibrating") {
      calibrationStatus.textContent = message;
    }
  }

  modeToggle.hidden = mode !== "session";
}

function setPanelVisible(panel, isVisible) {
  panel.hidden = !isVisible;
  panel.setAttribute("aria-hidden", String(!isVisible));
  panel.inert = !isVisible;
}

function setHolding(isHolding) {
  if (state.mode !== "session" && state.mode !== "fallback") {
    isHolding = false;
  }

  state.holding = isHolding;
  sessionPanel.classList.toggle("is-quiet", isHolding);
  document.body.classList.toggle("is-holding", isHolding);
  breathCue.textContent = isHolding
    ? "保持轻柔，不必吸得更深；准备好时松开"
    : "轻触并按住画面，跟随光场缓慢吸气";
  interactionHint.textContent = isHolding ? "松开 · 呼气" : "按住 · 吸气";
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
    if (event.target.closest?.("button, input, textarea, select")) {
      return;
    }
    event.preventDefault();
    setHolding(true);
  }
  if (event.code === "Escape" && (state.mode === "session" || state.mode === "fallback")) {
    pauseSession();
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
  const requestToken = ++gazeRequestToken;

  try {
    setButtonLoading(startGazeButton, true, "正在开启...");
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

    if (requestToken !== gazeRequestToken) {
      stream?.getTracks().forEach((track) => track.stop());
      return;
    }

    gazeStream = stream;
    video.srcObject = stream;
    await video.play();

    state.calibrationCenter = [0.5, 0.5];
    state.calibrationSamples = 0;
    state.calibrationStartedAt = performance.now();
    calibrationRing.style.setProperty("--calibration-progress", "0");
    setMode("calibrating", "请自然看向屏幕中心");
  } catch {
    stream?.getTracks().forEach((track) => track.stop());
    if (requestToken === gazeRequestToken) {
      startFallbackMode("摄像头或模型不可用，已切换为触控体验。");
    }
  } finally {
    setButtonLoading(startGazeButton, false);
  }
}

function startFallbackMode(message = "触控模式已开启。轻按屏幕或拖动目光点来影响画面。") {
  gazeRequestToken += 1;
  gazeStream?.getTracks().forEach((track) => track.stop());
  gazeStream = undefined;
  state.targetGazePresence = 0.45;
  beginSession();
  setMode("fallback", message);
}

function setButtonLoading(button, isLoading, loadingLabel = "") {
  if (!button.dataset.label) {
    button.dataset.label = button.textContent;
  }
  button.disabled = isLoading;
  button.textContent = isLoading ? loadingLabel : button.dataset.label;
  button.setAttribute("aria-busy", String(isLoading));
}

function updateMusicButton() {
  musicToggle.textContent = musicEnabled ? "音乐 · 开" : "音乐 · 关";
  musicToggle.setAttribute("aria-pressed", String(musicEnabled));
  musicToggle.setAttribute("aria-label", musicEnabled ? "关闭背景音乐" : "开启背景音乐");
}

function fadeMusic(targetVolume, duration = 900, pauseAfter = false) {
  cancelAnimationFrame(musicFadeFrame);
  const initialVolume = sessionMusic.volume;
  const startedAt = performance.now();

  function step(now) {
    const progress = clamp((now - startedAt) / duration, 0, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    sessionMusic.volume = initialVolume + (targetVolume - initialVolume) * eased;

    if (progress < 1) {
      musicFadeFrame = requestAnimationFrame(step);
      return;
    }

    if (pauseAfter && targetVolume === 0) {
      sessionMusic.pause();
    }
  }

  musicFadeFrame = requestAnimationFrame(step);
}

async function startMusic() {
  if (!musicEnabled) {
    return;
  }

  try {
    await sessionMusic.play();
    fadeMusic(MUSIC_VOLUME, 1400);
  } catch {
    musicEnabled = false;
    updateMusicButton();
  }
}

function pauseMusic() {
  fadeMusic(0, 500, true);
}

function stopMusic() {
  cancelAnimationFrame(musicFadeFrame);
  sessionMusic.pause();
  sessionMusic.currentTime = 0;
  sessionMusic.volume = 0;
}

function toggleMusic() {
  musicEnabled = !musicEnabled;
  updateMusicButton();

  if (!musicEnabled) {
    pauseMusic();
    return;
  }

  if (state.mode === "session" || state.mode === "fallback") {
    startMusic();
  }
}

function beginSession() {
  if (!state.sessionStartedAt) {
    state.sessionStartedAt = performance.now();
    state.elapsedBeforePause = 0;
  }
}

function getElapsedMs(now = performance.now()) {
  if (!state.sessionStartedAt) {
    return state.elapsedBeforePause;
  }
  return state.elapsedBeforePause + now - state.sessionStartedAt;
}

function formatTimer(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function pauseSession() {
  if (state.mode !== "session" && state.mode !== "fallback") {
    return;
  }

  state.pausedFromMode = state.mode;
  state.elapsedBeforePause = getElapsedMs();
  state.sessionStartedAt = 0;
  setHolding(false);
  pauseMusic();
  setMode("paused");
}

function resumeSession() {
  state.sessionStartedAt = performance.now();
  startMusic();
  setMode(
    state.pausedFromMode,
    state.pausedFromMode === "session"
      ? "眼动已恢复。让视线自然移动。"
      : "触控已恢复。按住吸气，松开呼气。"
  );
}

async function stopMic() {
  micStream?.getTracks().forEach((track) => track.stop());
  micStream = undefined;
  await micContext?.close();
  micContext = undefined;
  micAnalyser = undefined;
  micEnabled = false;
  micToggle.textContent = "开启呼吸感应";
  state.micLevel = 0;
}

async function endSession() {
  const elapsed = getElapsedMs();
  state.elapsedBeforePause = elapsed;
  state.sessionStartedAt = 0;
  setHolding(false);
  pauseMusic();
  gazeStream?.getTracks().forEach((track) => track.stop());
  gazeStream = undefined;
  video.srcObject = null;
  await stopMic();
  state.targetGaze = [0.5, 0.5];
  state.targetGazePresence = 0;
  const totalSeconds = Math.max(1, Math.round(elapsed / 1000));
  summaryDuration.textContent =
    totalSeconds < 60 ? `${totalSeconds} 秒` : `${Math.max(1, Math.round(totalSeconds / 60))} 分钟`;
  setMode("summary");
}

function resetSession() {
  state.sessionStartedAt = 0;
  state.elapsedBeforePause = 0;
  state.targetGaze = [0.5, 0.5];
  state.targetGazePresence = 0;
  sessionTimer.textContent = "00:00";
  stopMusic();
  setHolding(false);
  setMode("idle");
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

  if (now - lastGazeInference < gazeInferenceInterval || video.currentTime === lastVideoTime) {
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
    const calibrationProgress = clamp((now - state.calibrationStartedAt) / 3000, 0, 1);
    calibrationRing.style.setProperty("--calibration-progress", calibrationProgress.toFixed(3));
    calibrationStatus.textContent =
      calibrationProgress < 0.34
        ? "请自然看向屏幕中心"
        : calibrationProgress < 0.78
          ? "很好，保持放松"
          : "即将完成";

    if (now - state.calibrationStartedAt > 3000) {
      beginSession();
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

startGazeButton.addEventListener("click", () => {
  startMusic();
  startGazeSession();
});
fallbackButton.addEventListener("click", () => {
  startMusic();
  startFallbackMode();
});
cancelCalibrationButton.addEventListener("click", () =>
  startFallbackMode("已切换为触控模式。按住吸气，松开呼气。")
);
modeToggle.addEventListener("click", () =>
  startFallbackMode("已切换为触控模式。按住吸气，松开呼气。")
);
pauseSessionButton.addEventListener("click", pauseSession);
musicToggle.addEventListener("click", toggleMusic);
resumeSessionButton.addEventListener("click", resumeSession);
endSessionButton.addEventListener("click", endSession);
pauseEndSessionButton.addEventListener("click", endSession);
restartSessionButton.addEventListener("click", () => {
  resetSession();
  startMusic();
  startFallbackMode();
});
returnHomeButton.addEventListener("click", resetSession);

function failMic(buttonLabel, statusMessage, error) {
  micToggle.textContent = buttonLabel;
  if (statusMessage) {
    sessionStatus.textContent = statusMessage;
  }
  if (error) {
    console.warn("[mic]", error);
  }
}

async function toggleMic() {
  if (micEnabled) {
    await stopMic();
    return;
  }

  // getUserMedia 只在安全上下文中可用：HTTPS 或 localhost/127.0.0.1。
  // 通过局域网 IP 或 0.0.0.0 访问时 navigator.mediaDevices 为 undefined。
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    failMic("麦克风需 HTTPS", "麦克风只能在 HTTPS 或 localhost / 127.0.0.1 下使用");
    return;
  }

  try {
    setButtonLoading(micToggle, true, "正在开启...");
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: false,
      },
    });

    micContext = new AudioContext();
    // 自动播放策略下新建的 AudioContext 可能处于 suspended，需在用户手势中恢复。
    if (micContext.state === "suspended") {
      await micContext.resume();
    }
    micAnalyser = micContext.createAnalyser();
    micAnalyser.fftSize = 1024;
    micData = new Uint8Array(micAnalyser.frequencyBinCount);

    const source = micContext.createMediaStreamSource(micStream);
    source.connect(micAnalyser);

    micEnabled = true;
    micToggle.textContent = "关闭呼吸感应";
    sessionStatus.textContent = "呼吸感应已开启，缓慢深呼吸即可驱动光场";
  } catch (error) {
    // 失败时清理可能已部分创建的资源，避免下次重试时状态残留。
    micStream?.getTracks().forEach((track) => track.stop());
    micStream = undefined;
    await micContext?.close().catch(() => {});
    micContext = undefined;
    micAnalyser = undefined;
    micEnabled = false;

    switch (error?.name) {
      case "NotAllowedError":
      case "SecurityError":
        failMic("麦克风被拒绝", "麦克风权限被拒绝，请在浏览器与系统设置中允许后重试", error);
        break;
      case "NotFoundError":
      case "OverconstrainedError":
        failMic("未找到麦克风", "未检测到可用的麦克风设备", error);
        break;
      case "NotReadableError":
        failMic("麦克风被占用", "麦克风被其他应用占用，请关闭后重试", error);
        break;
      default:
        failMic("麦克风不可用", "麦克风开启失败，请重试", error);
    }
  } finally {
    micToggle.disabled = false;
    micToggle.setAttribute("aria-busy", "false");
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

  if (state.mode === "session" || state.mode === "fallback") {
    sessionTimer.textContent = formatTimer(getElapsedMs(now));
  }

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

export const DEFAULT_FOCUS_CONFIG = {
  // ── CDN defaults (no local asset dependency) ─────────────────────────────────
  MODEL_PATH: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
  WASM_PATH: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/wasm",

  // ── Time thresholds (milliseconds) ───────────────────────────────────────────
  focusLossThresholdMs: 1000,
  focusRegainDelayMs: 500,

  // ── MediaPipe confidence ──────────────────────────────────────────────────────
  minDetectionConfidence: 0.9,
  minTrackingConfidence: 0.9,

  // ── Webcam settings ───────────────────────────────────────────────────────────
  webcamWidth: 640,
  webcamHeight: 480,

  // ── Focus detection thresholds ────────────────────────────────────────────────
  eyeClosedThreshold: 0.15,
  yawThreshold: 5,            // Horizontal head turn (degrees)
  pitchDownThreshold: 15,     // Looking DOWN
  pitchUpThreshold: 5,        // Looking UP
  rollThreshold: 30,          // Head tilt side-to-side (degrees)

  // ── Legacy UPPER_CASE aliases (backward compat) ───────────────────────────────
  FOCUS_LOSS_THRESHOLD: 1000,
  FOCUS_REGAIN_DELAY: 500,
  CHECK_INTERVAL: 100,
  MIN_DETECTION_CONFIDENCE: 0.9,
  MIN_TRACKING_CONFIDENCE: 0.9,
  WEBCAM_WIDTH: 640,
  WEBCAM_HEIGHT: 480,
  PREVIEW_WIDTH: 320,
  PREVIEW_HEIGHT: 240,
  EYE_CLOSED_THRESHOLD: 0.15,
  YAW_THRESHOLD: 5,
  PITCH_DOWN_THRESHOLD: 15,
  PITCH_UP_THRESHOLD: 5,
  ROLL_THRESHOLD: 30,
};

// Backward-compat alias
export const FACE_DETECTION_CONFIG = DEFAULT_FOCUS_CONFIG;

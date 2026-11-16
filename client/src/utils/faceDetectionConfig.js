export const FACE_DETECTION_CONFIG = {
  // Time thresholds (in milliseconds)
  FOCUS_LOSS_THRESHOLD: 1000,
  FOCUS_REGAIN_DELAY: 500,
  CHECK_INTERVAL: 100,

  // MediaPipe assets — served locally (no CDN dependency, works in incognito)
  // Files live in client/public/models/ and client/public/wasm/
  MODEL_PATH: "/models/face_landmarker.task",
  WASM_PATH: "/wasm",

  MIN_DETECTION_CONFIDENCE: 0.9,
  MIN_TRACKING_CONFIDENCE: 0.9,

  // Webcam settings
  WEBCAM_WIDTH: 640,
  WEBCAM_HEIGHT: 480,
  PREVIEW_WIDTH: 320,
  PREVIEW_HEIGHT: 240,

  // Focus detection thresholds — pitch is asymmetric (Y-down coordinate system)
  EYE_CLOSED_THRESHOLD: 0.2,
  YAW_THRESHOLD: 5,           // Horizontal head turn (degrees)
  PITCH_DOWN_THRESHOLD: 15,    // Looking DOWN  — pitch > 20 → distracted
  PITCH_UP_THRESHOLD: 5,       // Looking UP    — pitch < 3  → distracted
  ROLL_THRESHOLD: 30,          // Head tilt side-to-side (degrees)
};

export const COGNITIVE_CONFIG = {
  START_GRACE_SECONDS: 2,      // Seconds at start of lecture before cognitive checks engage
  END_BUFFER_SECONDS: 8,       // Seconds before video ends to suppress assists

  CONFUSION: {
    ENABLED: true,
    BROW_DOWN_THRESHOLD: 0.2, // MediaPipe blendshape score (0.0 to 1.0)(less is more sensitive)
    SUSTAINED_TIME_MS: 3000,  // Brow furrowing must span across at least 10 seconds
    CONFIDENCE_RATIO: 0.5,    // Must be furrowed in >= 65% of sampled frames
    COOLDOWN_MS: 30000,        // 30s cooldown before another confusion prompt
    REWIND_SECONDS: 15,        // Backward seek duration
  },

  DROWSINESS: {
    ENABLED: true,
    JAW_OPEN_THRESHOLD: 0.4,  // Mouth opening score (0.0 to 1.0)
    SUSTAINED_HOLD_MS: 2500,   // Continuous hold duration (2.5 seconds)
    JITTER_TOLERANCE_MS: 300,  // Allow brief 300ms tracking drop without resetting timer
    COOLDOWN_MS: 30000,        // 30s cooldown before another stretch prompt
    STRETCH_TIMER_SECONDS: 45, // Duration of stretch break countdown
  },
};

export const TELEMETRY_CONFIG = {
  // Grace period (seconds) at start of lecture before distraction tracking engages
  START_GRACE_SECONDS: 2,

  // Distraction noise filter: Student must be distracted >= 3000ms to register
  MIN_FOCUS_LOSS_MS: 3000,

  // Rewind noise filter: Backward jump must be >= 2 seconds to register
  MIN_REWIND_SECONDS: 2,

  // Heatmap aggregation bucket resolution (seconds)
  HEATMAP_BUCKET_SECONDS: 5,

  // Cooldowns to prevent spamming
  CONFUSION_COOLDOWN_MS: 30000,
  DROWSINESS_COOLDOWN_MS: 30000,
  REWIND_DEBOUNCE_MS: 1000,
};


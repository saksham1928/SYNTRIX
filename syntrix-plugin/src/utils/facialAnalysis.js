import { DEFAULT_FOCUS_CONFIG } from './faceDetectionConfig';

export function calculateEyeAspectRatio(eyeLandmarks) {
  // Eye landmarks (6 points per eye)
  // For left eye: points [33, 160, 158, 133, 153, 144]
  // For right eye: points [362, 385, 387, 263, 373, 380]
  
  const p1 = eyeLandmarks[1]; // Top
  const p2 = eyeLandmarks[5]; // Bottom
  const p3 = eyeLandmarks[0]; // Left corner
  const p4 = eyeLandmarks[3]; // Right corner

  // Vertical distances
  const v1 = distance(p1, p2);
  
  // Horizontal distance
  const h1 = distance(p3, p4);

  // EAR formula
  const ear = v1 / h1;
  
  return ear;
}

/**
 * Calculate head pose angles (yaw, pitch, roll)
 * to detect if user is looking away
 */
export function calculateHeadPose(faceLandmarks) {
  // Key face points for pose estimation
  const noseTip = faceLandmarks[1];      // Nose tip
  const chin = faceLandmarks[152];       // Chin
  const leftEye = faceLandmarks[33];     // Left eye
  const rightEye = faceLandmarks[263];   // Right eye
  const leftMouth = faceLandmarks[61];   // Left mouth corner
  const rightMouth = faceLandmarks[291]; // Right mouth corner

  // Calculate yaw (horizontal head rotation: left/right)
  const eyeCenterX = (leftEye.x + rightEye.x) / 2;
  const mouthCenterX = (leftMouth.x + rightMouth.x) / 2;
  const noseTipX = noseTip.x;
  
  // If nose is far from center, head is turned
  const yaw = (noseTipX - eyeCenterX) * 100; // Scale to degrees (approximate)

  // Calculate pitch (vertical head rotation: up/down)
  const eyeCenterY = (leftEye.y + rightEye.y) / 2;
  const noseTipY = noseTip.y;
  
  const pitch = (noseTipY - eyeCenterY) * 100; // Scale to degrees (approximate)

  // Calculate roll (head tilt: side to side)
  const eyeSlope = (rightEye.y - leftEye.y) / (rightEye.x - leftEye.x);
  const roll = Math.atan(eyeSlope) * (180 / Math.PI);

  return { yaw, pitch, roll };
}

/**
 * Helper function to calculate Euclidean distance
 */
function distance(p1, p2) {
  return Math.sqrt(
    Math.pow(p1.x - p2.x, 2) + 
    Math.pow(p1.y - p2.y, 2) + 
    Math.pow(p1.z - p2.z, 2)
  );
}

/**
 * Main focus detection function
 * Accepts an optional config to allow runtime threshold overrides.
 */
export function detectFocus(faceLandmarks, config = DEFAULT_FOCUS_CONFIG) {
  // Support both camelCase (new) and UPPER_CASE (legacy) threshold keys
  const EYE_CLOSED_THRESHOLD = config.eyeClosedThreshold    ?? config.EYE_CLOSED_THRESHOLD    ?? 0.15;
  const YAW_THRESHOLD        = config.yawThreshold           ?? config.YAW_THRESHOLD           ?? 5;
  const PITCH_DOWN_THRESHOLD = config.pitchDownThreshold     ?? config.PITCH_DOWN_THRESHOLD    ?? 15;
  const PITCH_UP_THRESHOLD   = config.pitchUpThreshold       ?? config.PITCH_UP_THRESHOLD      ?? 5;
  const ROLL_THRESHOLD       = config.rollThreshold          ?? config.ROLL_THRESHOLD          ?? 30;

  // Extract eye landmarks
  const leftEyeLandmarks = [
    faceLandmarks[33],  // Left corner
    faceLandmarks[160], // Top
    faceLandmarks[158], // Top-right
    faceLandmarks[133], // Right corner
    faceLandmarks[153], // Bottom-right
    faceLandmarks[144], // Bottom
  ];

  const rightEyeLandmarks = [
    faceLandmarks[362], // Right corner
    faceLandmarks[385], // Top
    faceLandmarks[387], // Top-left
    faceLandmarks[263], // Left corner
    faceLandmarks[373], // Bottom-left
    faceLandmarks[380], // Bottom
  ];

  // Calculate eye openness
  const leftEAR = calculateEyeAspectRatio(leftEyeLandmarks);
  const rightEAR = calculateEyeAspectRatio(rightEyeLandmarks);
  const avgEAR = (leftEAR + rightEAR) / 2;

  // Calculate head pose
  const { yaw, pitch, roll } = calculateHeadPose(faceLandmarks);

  // Determine focus status
  const eyesClosed = avgEAR < EYE_CLOSED_THRESHOLD;
  // Asymmetric pitch: Y-axis goes DOWN on screen, so nose is always below eyes
  // at baseline (pitch ≈ 15–20). Looking up reduces pitch; looking down increases it.
  const lookingAway =
    Math.abs(yaw) > YAW_THRESHOLD ||
    pitch > PITCH_DOWN_THRESHOLD ||   // looking down
    pitch < PITCH_UP_THRESHOLD;       // looking up
  const headTilted = Math.abs(roll) > ROLL_THRESHOLD;

  const isFocused = !eyesClosed && !lookingAway && !headTilted;

  return {
    isFocused,
    details: {
      eyeAspectRatio: avgEAR.toFixed(3),
      eyesClosed,
      yaw: yaw.toFixed(1),
      pitch: pitch.toFixed(1),
      pitchDownThreshold: PITCH_DOWN_THRESHOLD,
      pitchUpThreshold: PITCH_UP_THRESHOLD,
      roll: roll.toFixed(1),
      lookingAway,
      headTilted,
    },
  };
}

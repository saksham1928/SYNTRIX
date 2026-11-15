import { useRef, useEffect, useState, useCallback } from "react";
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { detectFocus, extractCognitiveScores } from "../utils/facialAnalysis";
import { FACE_DETECTION_CONFIG, COGNITIVE_CONFIG } from "../utils/faceDetectionConfig";

export function useFaceMeshDetection(webcamRef, options = {}) {
  const {
    onFocusLost,
    onFocusRegained,
    onConfusion,
    onDrowsiness,
    focusLossThreshold = FACE_DETECTION_CONFIG.FOCUS_LOSS_THRESHOLD,
    // Set enabled=false to skip initialization entirely (deferred mode)
    enabled = true,
    isAssistActive = false,
  } = options;

  const faceLandmarkerRef = useRef(null);
  const animationRef = useRef(null);
  const lastFocusTimeRef = useRef(Date.now());
  const wasFocusedRef = useRef(true);

  const callbacksRef = useRef({ onFocusLost, onFocusRegained, onConfusion, onDrowsiness });
  callbacksRef.current = { onFocusLost, onFocusRegained, onConfusion, onDrowsiness };

  const isAssistActiveRef = useRef(isAssistActive);
  isAssistActiveRef.current = isAssistActive;

  const lastTimestampRef = useRef(0);
  const lastSampleTimeRef = useRef(0);
  const confusionBufferRef = useRef([]); // [{ timestamp, score }]
  const yawnStartRef = useRef(null);
  const lastYawnLossRef = useRef(null);
  const lastConfusionTriggerRef = useRef(0);
  const lastDrowsinessTriggerRef = useRef(0);

  const [isInitialized, setIsInitialized] = useState(false);
  const [isFocused, setIsFocused] = useState(true);
  const [error, setError] = useState(null);
  const [debugInfo, setDebugInfo] = useState("");

  // Initialize MediaPipe Face Landmarker — only when `enabled` is true
  useEffect(() => {
    if (!enabled) return;

    let isMounted = true;
    // Holds a reference so we can close the landmarker even if it was
    // created after the cleanup (unmount-during-init race fix)
    let localLandmarker = null;

    const initializeFaceLandmarker = async () => {
      try {
        console.log("Loading MediaPipe Face Mesh model...");

        const vision = await FilesetResolver.forVisionTasks(
          FACE_DETECTION_CONFIG.WASM_PATH
        );

        // Try GPU first; fall back to CPU if GPU is unavailable (incognito, no WebGL, etc.)
        let landmarker;
        try {
          landmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: FACE_DETECTION_CONFIG.MODEL_PATH,
              delegate: "GPU",
            },
            runningMode: "VIDEO",
            numFaces: 1,
            outputFaceBlendshapes: true,
            minFaceDetectionConfidence: FACE_DETECTION_CONFIG.MIN_DETECTION_CONFIDENCE,
            minFacePresenceConfidence: FACE_DETECTION_CONFIG.MIN_DETECTION_CONFIDENCE,
            minTrackingConfidence: FACE_DETECTION_CONFIG.MIN_TRACKING_CONFIDENCE,
          });
          console.log("Face Mesh model loaded (GPU delegate)");
        } catch (gpuErr) {
          console.warn("GPU delegate failed, retrying with CPU:", gpuErr.message);
          landmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: FACE_DETECTION_CONFIG.MODEL_PATH,
              delegate: "CPU",
            },
            runningMode: "VIDEO",
            numFaces: 1,
            outputFaceBlendshapes: true,
            minFaceDetectionConfidence: FACE_DETECTION_CONFIG.MIN_DETECTION_CONFIDENCE,
            minFacePresenceConfidence: FACE_DETECTION_CONFIG.MIN_DETECTION_CONFIDENCE,
            minTrackingConfidence: FACE_DETECTION_CONFIG.MIN_TRACKING_CONFIDENCE,
          });
          console.log("Face Mesh model loaded (CPU delegate)");
        }

        localLandmarker = landmarker;

        if (isMounted) {
          faceLandmarkerRef.current = landmarker;
          setIsInitialized(true);
        } else {
          // Component unmounted while the model was loading — free GPU resources
          console.log("Unmounted before model finished — closing landmarker immediately");
          landmarker.close();
        }
      } catch (err) {
        console.error("Error initializing face landmarker:", err);
        if (isMounted) {
          setError(err.message);
        }
      }
    };


    initializeFaceLandmarker();

    return () => {
      isMounted = false;

      // Cancel animation frame first — stops the GPU detection loop immediately
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }

      // Close the landmarker stored on the ref (normal path)
      if (faceLandmarkerRef.current) {
        faceLandmarkerRef.current.close();
        faceLandmarkerRef.current = null;
      }

      // Safety net: if localLandmarker was set but faceLandmarkerRef wasn't
      // (e.g. unmount happened between the two assignments), close it too
      if (localLandmarker && localLandmarker !== faceLandmarkerRef.current) {
        localLandmarker.close();
      }

      confusionBufferRef.current = [];
      yawnStartRef.current = null;
      lastYawnLossRef.current = null;

      setIsInitialized(false);
    };
  }, [enabled]); // re-run when enabled changes (deferred init)

  // Detection loop with facial analysis
  const detectFaceAndFocus = useCallback(async () => {
    if (
      !webcamRef.current ||
      !webcamRef.current.video ||
      webcamRef.current.video.readyState !== 4 ||
      !faceLandmarkerRef.current
    ) {
      animationRef.current = requestAnimationFrame(detectFaceAndFocus);
      return;
    }

    const video = webcamRef.current.video;
    let nowInMs = Date.now();
    if (nowInMs <= lastTimestampRef.current) {
      nowInMs = lastTimestampRef.current + 1;
    }
    lastTimestampRef.current = nowInMs;

    try {
      // Detect face landmarks (478 points)
      const results = faceLandmarkerRef.current.detectForVideo(video, nowInMs);

      if (results.faceLandmarks && results.faceLandmarks.length > 0) {
        // Analyze first face for focus
        const landmarks = results.faceLandmarks[0];
        const focusResult = detectFocus(landmarks);

        // Cognitive & Fatigue Evaluation
        const categories = results.faceBlendshapes?.[0]?.categories || [];
        const { browDownScore, jawOpenScore } = extractCognitiveScores(categories, landmarks);

        // Throttled Sampling every 200ms
        if (nowInMs - lastSampleTimeRef.current >= 200) {
          lastSampleTimeRef.current = nowInMs;

          // 1. Confusion Sliding Window
          if (COGNITIVE_CONFIG.CONFUSION.ENABLED) {
            confusionBufferRef.current.push({ timestamp: nowInMs, score: browDownScore });
            const cutoff = nowInMs - COGNITIVE_CONFIG.CONFUSION.SUSTAINED_TIME_MS;
            confusionBufferRef.current = confusionBufferRef.current.filter((s) => s.timestamp >= cutoff);

            // Guard: Must span at least the full sustained window to prevent false short-buffer triggers
            const buffer = confusionBufferRef.current;
            if (buffer.length > 0) {
              const timeSpan = buffer[buffer.length - 1].timestamp - buffer[0].timestamp;
              if (timeSpan >= COGNITIVE_CONFIG.CONFUSION.SUSTAINED_TIME_MS * 0.8) {
                const furrowedCount = buffer.filter(
                  (s) => s.score >= COGNITIVE_CONFIG.CONFUSION.BROW_DOWN_THRESHOLD
                ).length;
                const ratio = furrowedCount / buffer.length;

                if (
                  ratio >= COGNITIVE_CONFIG.CONFUSION.CONFIDENCE_RATIO &&
                  nowInMs - lastConfusionTriggerRef.current >= COGNITIVE_CONFIG.CONFUSION.COOLDOWN_MS
                ) {
                  lastConfusionTriggerRef.current = nowInMs;
                  confusionBufferRef.current = []; // Clear buffer after trigger
                  callbacksRef.current.onConfusion?.();
                }
              }
            }
          }

          // 2. Drowsiness / Yawn Detection
          if (COGNITIVE_CONFIG.DROWSINESS.ENABLED) {
            if (jawOpenScore >= COGNITIVE_CONFIG.DROWSINESS.JAW_OPEN_THRESHOLD) {
              lastYawnLossRef.current = null;
              if (!yawnStartRef.current) {
                yawnStartRef.current = nowInMs;
              } else {
                const yawnDuration = nowInMs - yawnStartRef.current;
                if (
                  yawnDuration >= COGNITIVE_CONFIG.DROWSINESS.SUSTAINED_HOLD_MS &&
                  nowInMs - lastDrowsinessTriggerRef.current >= COGNITIVE_CONFIG.DROWSINESS.COOLDOWN_MS
                ) {
                  lastDrowsinessTriggerRef.current = nowInMs;
                  yawnStartRef.current = null;
                  callbacksRef.current.onDrowsiness?.();
                }
              }
            } else {
              // 300ms jitter buffer for 1-frame camera tracking drops
              if (yawnStartRef.current) {
                if (!lastYawnLossRef.current) {
                  lastYawnLossRef.current = nowInMs;
                } else if (nowInMs - lastYawnLossRef.current > COGNITIVE_CONFIG.DROWSINESS.JITTER_TOLERANCE_MS) {
                  yawnStartRef.current = null;
                  lastYawnLossRef.current = null;
                }
              }
            }
          }
        }

        setIsFocused(focusResult.isFocused);

        if (isAssistActiveRef.current) {
          // Assist modal is active: keep timestamps fresh and mute focus changes
          lastFocusTimeRef.current = nowInMs;
          wasFocusedRef.current = true;
          setDebugInfo("Assist active - focus paused");
        } else if (focusResult.isFocused) {
          // User is focused
          lastFocusTimeRef.current = nowInMs;

          if (!wasFocusedRef.current) {
            wasFocusedRef.current = true;
            callbacksRef.current.onFocusRegained?.();
          }

          setDebugInfo(
            `Focused | Eyes: ${focusResult.details.eyeAspectRatio} | ` +
            `Yaw: ${focusResult.details.yaw}° |Roll: ${focusResult.details.roll}° |Pitch: ${focusResult.details.pitch}°`
          );
        } else {
          // User lost focus
          const timeSinceFocus = nowInMs - lastFocusTimeRef.current;

          const reasons = [];
          if (focusResult.details.eyesClosed) reasons.push("Eyes closed");
          if (focusResult.details.lookingAway) reasons.push("Looking away");
          if (focusResult.details.headTilted) reasons.push("Head tilted");

          setDebugInfo(
            ` Not Focused (${timeSinceFocus}ms) | Reason: ${reasons.join(", ")} | ` +
            `EAR: ${focusResult.details.eyeAspectRatio} | ` +
            `Yaw: ${focusResult.details.yaw}° |Roll: ${focusResult.details.roll}° | Pitch: ${focusResult.details.pitch}°`
          );

          if (timeSinceFocus > focusLossThreshold && wasFocusedRef.current) {
            wasFocusedRef.current = false;
            callbacksRef.current.onFocusLost?.();
          }
        }
      } else {
        // No face detected at all
        if (isAssistActiveRef.current) {
          lastFocusTimeRef.current = nowInMs;
          wasFocusedRef.current = true;
          setDebugInfo("Assist active - camera paused");
        } else {
          setIsFocused(false);
          const timeSinceFocus = nowInMs - lastFocusTimeRef.current;

          setDebugInfo(` No face detected (${timeSinceFocus}ms)`);

          if (timeSinceFocus > focusLossThreshold && wasFocusedRef.current) {
            wasFocusedRef.current = false;
            callbacksRef.current.onFocusLost?.();
          }
        }
      }
    } catch (err) {
      console.error("Detection error:", err);
      setDebugInfo(`Error: ${err.message}`);
    }

    animationRef.current = requestAnimationFrame(detectFaceAndFocus);
  }, [webcamRef, focusLossThreshold]);

  // Start detection loop only after model is fully initialized
  useEffect(() => {
    if (isInitialized) {
      detectFaceAndFocus();
    }

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }
    };
  }, [isInitialized, detectFaceAndFocus]);

  return {
    isInitialized,
    isFocused,
    error,
    debugInfo,
  };
}
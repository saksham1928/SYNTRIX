import { useRef, useEffect, useState, useCallback } from "react";
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { detectFocus } from "../utils/facialAnalysis";
import { DEFAULT_FOCUS_CONFIG } from "../utils/faceDetectionConfig";

export function useFaceMeshDetection(webcamRef, options = {}) {
  const {
    onFocusLost,
    onFocusRegained,
    focusConfig = {},
    mediaPipeConfig = {},
    enabled = true,
  } = options;

  // Merge caller-supplied focusConfig over defaults
  const mergedConfig = { ...DEFAULT_FOCUS_CONFIG, ...focusConfig };

  const faceLandmarkerRef = useRef(null);
  const animationRef = useRef(null);
  const lastFocusTimeRef = useRef(Date.now());
  const wasFocusedRef = useRef(true);

  const [isInitialized, setIsInitialized] = useState(false);
  const [isFocused, setIsFocused] = useState(true);
  const [error, setError] = useState(null);
  const [debugInfo, setDebugInfo] = useState("");

  // Keep a stable ref to mergedConfig so the detection loop always reads
  // the latest thresholds without needing to restart.
  const mergedConfigRef = useRef(mergedConfig);
  useEffect(() => {
    mergedConfigRef.current = { ...DEFAULT_FOCUS_CONFIG, ...focusConfig };
  }, [focusConfig]);

  // Initialize MediaPipe Face Landmarker — only when `enabled` is true
  useEffect(() => {
    if (!enabled) return;

    let isMounted = true;
    let localLandmarker = null;

    const initializeFaceLandmarker = async () => {
      try {
        console.log("Loading MediaPipe Face Mesh model...");

        const wasmPath = mediaPipeConfig.wasmPath || mergedConfigRef.current.WASM_PATH;
        const modelPath = mediaPipeConfig.modelPath || mergedConfigRef.current.MODEL_PATH;

        const vision = await FilesetResolver.forVisionTasks(wasmPath);

        // Try GPU first; fall back to CPU if GPU is unavailable
        let landmarker;
        try {
          landmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: modelPath,
              delegate: "GPU",
            },
            runningMode: "VIDEO",
            numFaces: 1,
            minFaceDetectionConfidence: mergedConfigRef.current.minDetectionConfidence,
            minFacePresenceConfidence: mergedConfigRef.current.minDetectionConfidence,
            minTrackingConfidence: mergedConfigRef.current.minTrackingConfidence,
          });
          console.log("Face Mesh model loaded (GPU delegate)");
        } catch (gpuErr) {
          console.warn("GPU delegate failed, retrying with CPU:", gpuErr.message);
          landmarker = await FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: modelPath,
              delegate: "CPU",
            },
            runningMode: "VIDEO",
            numFaces: 1,
            minFaceDetectionConfidence: mergedConfigRef.current.minDetectionConfidence,
            minFacePresenceConfidence: mergedConfigRef.current.minDetectionConfidence,
            minTrackingConfidence: mergedConfigRef.current.minTrackingConfidence,
          });
          console.log("Face Mesh model loaded (CPU delegate)");
        }

        localLandmarker = landmarker;

        if (isMounted) {
          faceLandmarkerRef.current = landmarker;
          setIsInitialized(true);
        } else {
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

      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
        animationRef.current = null;
      }

      if (faceLandmarkerRef.current) {
        faceLandmarkerRef.current.close();
        faceLandmarkerRef.current = null;
      }

      if (localLandmarker && localLandmarker !== faceLandmarkerRef.current) {
        localLandmarker.close();
      }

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

    const cfg = mergedConfigRef.current;
    const focusLossThreshold = cfg.focusLossThresholdMs || cfg.FOCUS_LOSS_THRESHOLD || 1000;

    const video = webcamRef.current.video;
    const nowInMs = Date.now();

    try {
      const results = faceLandmarkerRef.current.detectForVideo(video, nowInMs);

      if (results.faceLandmarks && results.faceLandmarks.length > 0) {
        const landmarks = results.faceLandmarks[0];
        const focusResult = detectFocus(landmarks, cfg);

        setIsFocused(focusResult.isFocused);

        if (focusResult.isFocused) {
          lastFocusTimeRef.current = nowInMs;

          if (!wasFocusedRef.current) {
            wasFocusedRef.current = true;
            onFocusRegained?.();
          }

          setDebugInfo(
            `Focused | Eyes: ${focusResult.details.eyeAspectRatio} | ` +
            `Yaw: ${focusResult.details.yaw}° |Roll: ${focusResult.details.roll}° |Pitch: ${focusResult.details.pitch}°`
          );
        } else {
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
            onFocusLost?.();
          }
        }
      } else {
        // No face detected at all
        setIsFocused(false);
        const timeSinceFocus = nowInMs - lastFocusTimeRef.current;

        setDebugInfo(` No face detected (${timeSinceFocus}ms)`);

        if (timeSinceFocus > focusLossThreshold && wasFocusedRef.current) {
          wasFocusedRef.current = false;
          onFocusLost?.();
        }
      }
    } catch (err) {
      console.error("Detection error:", err);
      setDebugInfo(`Error: ${err.message}`);
    }

    animationRef.current = requestAnimationFrame(detectFaceAndFocus);
  }, [webcamRef, onFocusLost, onFocusRegained]);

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

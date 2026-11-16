import { useRef, useState, useEffect, useCallback } from "react";
import CustomVideoPlayer from "../CustomVideoPlayer/CustomVideoPlayer";
import LectureQuiz from "../LectureQuiz/LectureQuiz";
import { useFaceMeshDetection } from "../../hooks/useFaceMeshDetection";
import WebcamMonitor from "../WebcamMonitor/WebcamMonitor";
import { Row, Col, Card, Badge, Alert } from "react-bootstrap";
import { COGNITIVE_CONFIG, TELEMETRY_CONFIG } from "../../utils/faceDetectionConfig";
const API_BASE = "http://localhost:5000";
const TOKEN_KEY = "stryx_token";

/**
 * AutoControlledVideo
 *
 * Left col  -> Custom video player OR LectureQuiz (after video ends)
 * Right col -> Webcam (paused during quiz) + lectureListSlot
 *
 * Props:
 *   videoId            - YouTube 11-char ID
 *   courseId           - MongoDB ObjectId of the course
 *   lectureId          - MongoDB ObjectId of the current lecture
 *   lecture            - Full lecture object (questions, completed, videoWatched)
 *   isLastLecture      - Boolean
 *   onLectureCompleted - callback(lectureId, { courseCompleted })
 *   lectureListSlot    - React node below the webcam
 */
function AutoControlledVideo({
  videoId,
  courseId,
  lectureId,
  lecture,
  isLastLecture = false,
  onLectureCompleted,
  lectureListSlot,
}) {
  const playerRef = useRef(null);
  const webcamRef = useRef(null);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [submittingWatched, setSubmittingWatched] = useState(false);
  const [activeAssist, setActiveAssist] = useState(null); // null | 'confusion' | 'drowsiness'

  // First-attempt rule: only capture telemetry if the lecture has not been completed
  const isFirstAttempt = !lecture?.completed;

  // Telemetry buffer & tracking refs
  const telemetryEventsRef = useRef([]);
  const videoDurationRef = useRef(0);
  const activeDistractionRef = useRef(null); // { startTime, videoTimestamp }
  const lastRewindTimestampRef = useRef(0);
  const hasSubmittedTelemetryRef = useRef(false);

  // If the student already has videoWatched:true but completed:false
  // (e.g. they reloaded mid-quiz) start straight on the quiz view.
  const [viewMode, setViewMode] = useState(() =>
    lecture?.videoWatched && !lecture?.completed ? "quiz" : "video"
  );

  // Re-evaluate when navigating to a different lecture
  useEffect(() => {
    if (lecture?.videoWatched && !lecture?.completed) {
      setViewMode("quiz");
    } else {
      setViewMode("video");
    }
    setActiveAssist(null);

    // Initialize telemetry draft from sessionStorage if recovering mid-quiz
    try {
      const draft = sessionStorage.getItem(`telemetry_draft_${lectureId}`);
      telemetryEventsRef.current = draft ? JSON.parse(draft) : [];
    } catch {
      telemetryEventsRef.current = [];
    }
    activeDistractionRef.current = null;
    lastRewindTimestampRef.current = 0;
    hasSubmittedTelemetryRef.current = false;
    videoDurationRef.current = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lectureId]);

  // Helper to append a telemetry event and update sessionStorage backup draft
  const recordTelemetryEvent = useCallback((event) => {
    if (!isFirstAttempt || hasSubmittedTelemetryRef.current) return;
    telemetryEventsRef.current.push(event);
    try {
      sessionStorage.setItem(
        `telemetry_draft_${lectureId}`,
        JSON.stringify(telemetryEventsRef.current)
      );
    } catch (err) {
      console.warn("Could not cache telemetry draft:", err);
    }
  }, [isFirstAttempt, lectureId]);

  // Focus callbacks with Start Grace Period and >= 3s noise filter
  const handleFocusLost = useCallback(() => {
    if (activeAssist) return;
    playerRef.current?.pauseVideo();
    setIsVideoPlaying(false);

    if (isFirstAttempt && !hasSubmittedTelemetryRef.current) {
      const currentTime = playerRef.current?.getCurrentTime?.() ?? 0;
      // Gated by START_GRACE_SECONDS: ignore settling-in glances in first N seconds
      if (currentTime >= TELEMETRY_CONFIG.START_GRACE_SECONDS) {
        activeDistractionRef.current = {
          startTime: Date.now(),
          videoTimestamp: currentTime,
        };
      }
    }
  }, [activeAssist, isFirstAttempt]);

  const handleFocusRegained = useCallback(() => {
    if (activeAssist) return; // Mute auto-resume while stretch/confusion modal is open
    playerRef.current?.playVideo();
    setIsVideoPlaying(true);

    if (isFirstAttempt && activeDistractionRef.current) {
      const durationMs = Date.now() - activeDistractionRef.current.startTime;
      const durationSec = durationMs / 1000;
      // Gated by MIN_FOCUS_LOSS_MS (>= 3s)
      if (durationMs >= TELEMETRY_CONFIG.MIN_FOCUS_LOSS_MS) {
        recordTelemetryEvent({
          eventType: 'focus_loss',
          videoTimestamp: Math.max(0, Math.round(activeDistractionRef.current.videoTimestamp * 10) / 10),
          durationSeconds: Math.round(durationSec * 10) / 10,
          createdAt: new Date().toISOString(),
        });
      }
      activeDistractionRef.current = null;
    }
  }, [activeAssist, isFirstAttempt, recordTelemetryEvent]);

  const handleConfusion = useCallback(() => {
    if (!isVideoPlaying || activeAssist) return;
    const currentTime = playerRef.current?.getCurrentTime?.() ?? 0;
    const duration = playerRef.current?.getDuration?.() ?? 0;

    // Grace periods
    if (currentTime < COGNITIVE_CONFIG.START_GRACE_SECONDS) return;
    if (duration > 0 && duration - currentTime <= COGNITIVE_CONFIG.END_BUFFER_SECONDS) return;

    playerRef.current?.pauseVideo();
    setIsVideoPlaying(false);
    setActiveAssist("confusion");

    if (isFirstAttempt && !hasSubmittedTelemetryRef.current) {
      recordTelemetryEvent({
        eventType: 'confusion',
        videoTimestamp: Math.max(0, Math.round(currentTime * 10) / 10),
        createdAt: new Date().toISOString(),
      });
    }
  }, [isVideoPlaying, activeAssist, isFirstAttempt, recordTelemetryEvent]);

  const handleDrowsiness = useCallback(() => {
    if (!isVideoPlaying || activeAssist) return;
    const currentTime = playerRef.current?.getCurrentTime?.() ?? 0;
    const duration = playerRef.current?.getDuration?.() ?? 0;

    // Grace periods
    if (currentTime < COGNITIVE_CONFIG.START_GRACE_SECONDS) return;
    if (duration > 0 && duration - currentTime <= COGNITIVE_CONFIG.END_BUFFER_SECONDS) return;

    playerRef.current?.pauseVideo();
    setIsVideoPlaying(false);
    setActiveAssist("drowsiness");

    if (isFirstAttempt && !hasSubmittedTelemetryRef.current) {
      recordTelemetryEvent({
        eventType: 'drowsiness',
        videoTimestamp: Math.max(0, Math.round(currentTime * 10) / 10),
        createdAt: new Date().toISOString(),
      });
    }
  }, [isVideoPlaying, activeAssist, isFirstAttempt, recordTelemetryEvent]);

  const handleRewind = useCallback((fromTime, toTime) => {
    if (!isFirstAttempt || hasSubmittedTelemetryRef.current) return;
    const now = Date.now();
    // Debounce rewinds (1s) to prevent double-firing from button + scrubber
    if (now - lastRewindTimestampRef.current < TELEMETRY_CONFIG.REWIND_DEBOUNCE_MS) return;
    lastRewindTimestampRef.current = now;

    const safeFrom = Math.max(0, Math.round(fromTime * 10) / 10);
    const safeTo = Math.max(0, Math.round(toTime * 10) / 10);
    const distance = Math.max(0, Math.round((safeFrom - safeTo) * 10) / 10);

    if (distance >= TELEMETRY_CONFIG.MIN_REWIND_SECONDS) {
      recordTelemetryEvent({
        eventType: 'rewind',
        videoTimestamp: safeFrom,
        rewindTo: safeTo,
        metadata: { distanceSeconds: distance },
        createdAt: new Date().toISOString(),
      });
    }
  }, [isFirstAttempt, recordTelemetryEvent]);

  const handleAssistRewind = useCallback(() => {
    playerRef.current?.rewind(COGNITIVE_CONFIG.CONFUSION.REWIND_SECONDS);
    playerRef.current?.playVideo();
    setIsVideoPlaying(true);
    setActiveAssist(null);
  }, []);

  const handleAssistResume = useCallback(() => {
    playerRef.current?.playVideo();
    setIsVideoPlaying(true);
    setActiveAssist(null);
  }, []);

  const { isInitialized, isFocused, error: faceError, debugInfo } = useFaceMeshDetection(
    webcamRef,
    {
      onFocusLost: handleFocusLost,
      onFocusRegained: handleFocusRegained,
      onConfusion: handleConfusion,
      onDrowsiness: handleDrowsiness,
      enabled: viewMode === "video",
      isAssistActive: !!activeAssist,
    }
  );

  // Once face detection finishes initializing, start the video for the first time.
  // This ensures the player never plays before the AI focus monitor is ready.
  useEffect(() => {
    if (isInitialized && viewMode === "video" && !faceError) {
      playerRef.current?.playVideo();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInitialized]);

  // Video ENDED
  const handleVideoEnded = useCallback(async () => {
    if (!courseId || !lectureId) return;

    // Cache duration before video component unmounts
    const d = playerRef.current?.getDuration?.() ?? 0;
    if (d > 0) videoDurationRef.current = d;

    // Clamp and finalize any active distraction that hit the video cutoff
    if (isFirstAttempt && activeDistractionRef.current) {
      const durationMs = Date.now() - activeDistractionRef.current.startTime;
      if (durationMs >= TELEMETRY_CONFIG.MIN_FOCUS_LOSS_MS) {
        recordTelemetryEvent({
          eventType: 'focus_loss',
          videoTimestamp: Math.max(0, Math.round(activeDistractionRef.current.videoTimestamp * 10) / 10),
          durationSeconds: Math.round((durationMs / 1000) * 10) / 10,
          createdAt: new Date().toISOString(),
        });
      }
      activeDistractionRef.current = null;
    }

    // Rewatch scenario: lecture already completed - advance without quiz
    if (lecture?.completed) {
      onLectureCompleted?.(lectureId);
      return;
    }

    if (submittingWatched) return;
    setSubmittingWatched(true);
    try {
      const token = localStorage.getItem(TOKEN_KEY);
      await fetch(
        `${API_BASE}/api/courses/${courseId}/lectures/${lectureId}/video-watched`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );
    } catch (err) {
      console.error("Network error marking video watched:", err);
    } finally {
      setSubmittingWatched(false);
    }

    setViewMode("quiz");
    setActiveAssist(null);
  }, [courseId, lectureId, lecture, submittingWatched, onLectureCompleted, isFirstAttempt, recordTelemetryEvent]);

  // Quiz callbacks
  const handleQuizPassed = useCallback(({ courseCompleted } = {}) => {
    onLectureCompleted?.(lectureId, { courseCompleted });
    setViewMode("video");
  }, [lectureId, onLectureCompleted]);

  const handleQuizEvaluated = useCallback(async (evaluation) => {
    if (!isFirstAttempt || hasSubmittedTelemetryRef.current) return;
    hasSubmittedTelemetryRef.current = true;

    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return;

    const payload = {
      courseId,
      lectureId,
      videoDuration: Math.round(videoDurationRef.current || 0),
      quizPassed: Boolean(evaluation.passed),
      quizScore: Number(evaluation.quizScore) || 0,
      totalScore: Number(evaluation.totalScore) || 0,
      questionResults: Array.isArray(evaluation.questionResults) ? evaluation.questionResults : [],
      events: [...telemetryEventsRef.current],
    };

    try {
      // keepalive: true guarantees delivery even if the user immediately navigates away
      await fetch(`${API_BASE}/api/telemetry/submit`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
        keepalive: true,
      });

      // Clear draft storage upon submission
      sessionStorage.removeItem(`telemetry_draft_${lectureId}`);
    } catch (err) {
      console.error("Telemetry dispatch error:", err);
    }
  }, [courseId, lectureId, isFirstAttempt]);

  const handleRewatchRequested = useCallback(() => {
    playerRef.current?.resetPlayer();
    setViewMode("video");
    setActiveAssist(null);
  }, []);

  const isQuizActive = viewMode === "quiz";

  return (
    <Row className="g-3">
      {/* Left col: video OR quiz */}
      <Col lg={8}>
        {viewMode === "video" && (
          <>
            {!isInitialized && !faceError && (
              <Alert variant="info" className="py-2 d-flex align-items-center mb-2">
                <div className="spinner-border spinner-border-sm me-2" role="status" />
                <small>Initialising AI focus monitor... please allow camera access if prompted.</small>
              </Alert>
            )}

            {faceError && (
              <div
                className="d-flex flex-column align-items-center justify-content-center text-center p-5"
                style={{
                  minHeight: 320,
                  background: "rgba(220,53,69,0.08)",
                  borderRadius: 12,
                  border: "1px solid rgba(220,53,69,0.35)",
                }}
              >
                <div style={{ fontSize: "3rem" }}>🎥</div>
                <h5 className="text-danger fw-bold mt-3 mb-2">Camera Required</h5>
                <p className="text-secondary mb-3" style={{ maxWidth: 360 }}>
                  SYNTRIX uses AI focus monitoring to ensure you stay engaged while learning.
                  The video cannot play until the camera is active and the model is loaded.
                </p>
                <p className="text-danger small font-monospace">{faceError}</p>
                <small className="text-secondary mt-2">
                  Allow camera access in your browser and reload the page.
                </small>
              </div>
            )}

            {!faceError && (
              <div style={{ borderRadius: 8, overflow: "hidden", opacity: isInitialized ? 1 : 0.4, pointerEvents: isInitialized ? "auto" : "none" }}>
                <CustomVideoPlayer
                  ref={playerRef}
                  videoId={videoId}
                  onPlayStateChange={setIsVideoPlaying}
                  onVideoEnded={handleVideoEnded}
                  onRewind={handleRewind}
                  activeAssist={activeAssist}
                  onAssistRewind={handleAssistRewind}
                  onAssistResume={handleAssistResume}
                  stretchDuration={COGNITIVE_CONFIG.DROWSINESS.STRETCH_TIMER_SECONDS}
                  rewindSeconds={COGNITIVE_CONFIG.CONFUSION.REWIND_SECONDS}
                />
              </div>
            )}

            {isInitialized && !faceError && (
              <div className="d-flex align-items-center gap-2 mt-2 px-1">
                <Badge bg={isVideoPlaying ? "success" : "secondary"} pill>
                  {isVideoPlaying ? "Playing" : "Paused"}
                </Badge>
                <Badge bg={isFocused ? "success" : "danger"} pill>
                  {isFocused ? "Focused" : "Distracted - video paused"}
                </Badge>
                {submittingWatched && (
                  <Badge bg="warning" text="dark" pill>Saving progress...</Badge>
                )}
              </div>
            )}
          </>
        )}

        {viewMode === "quiz" && (
          <LectureQuiz
            courseId={courseId}
            lectureId={lectureId}
            questions={lecture?.questions || []}
            isLastLecture={isLastLecture}
            onQuizPassed={handleQuizPassed}
            onRewatchRequested={handleRewatchRequested}
            onQuizEvaluated={handleQuizEvaluated}
          />
        )}
      </Col>

      {/* Right col: webcam + lecture list */}
      <Col lg={4} className="d-flex flex-column gap-3">
        <WebcamMonitor
          ref={webcamRef}
          isFocused={isFocused}
          debugInfo={debugInfo}
          showPreview={true}
          isPaused={isQuizActive || !!activeAssist}
          activeAssist={activeAssist}
        />

        {lectureListSlot && (
          <Card className="bg-dark border border-secondary">
            <Card.Body
              className="p-2"
              style={isQuizActive ? { pointerEvents: "none", opacity: 0.6 } : {}}
            >
              {lectureListSlot}
            </Card.Body>
          </Card>
        )}
      </Col>
    </Row>
  );
}

export default AutoControlledVideo;

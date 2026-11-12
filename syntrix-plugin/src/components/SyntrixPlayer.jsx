import React, { useRef, useState, useEffect, useCallback } from "react";
import CustomVideoPlayer from "./CustomVideoPlayer";
import LectureQuiz from "./LectureQuiz";
import WebcamMonitor from "./WebcamMonitor";
import { useFaceMeshDetection } from "../hooks/useFaceMeshDetection";
import { Row, Col, Card, Badge, Alert } from "react-bootstrap";

/**
 * SyntrixPlayer — fully decoupled, CDN-ready plugin component.
 *
 * Easy Mode  : omit onCheckAnswer / onQuizFinalize → quiz graded locally.
 * Strict Mode: provide onCheckAnswer + onQuizFinalize → host app owns grading.
 *
 * Props:
 *   videoUrl              — YouTube URL or 11-char video ID
 *   questions             — Array of question objects
 *   initialVideoWatched   — Resume to quiz view if already watched
 *   initialCompleted      — Revision rewatch: skip quiz on video end
 *   isLastLecture         — Flag for final lecture / course completion
 *   passThreshold         — Fraction to pass quiz (default 0.5)
 *   questionTimeSeconds   — Seconds per question (default 30)
 *   focusConfig           — Partial focus threshold overrides
 *   mediaPipeConfig       — { wasmPath, modelPath } CDN overrides
 *   showCameraPreview     — Show webcam card (default true)
 *   rewatchOnFail         — Reset player to 00:00 on quiz fail (default true)
 *   brandName             — Branding label (default "SYNTRIX")
 *   sidebarSlot           — React node rendered below the webcam panel
 *   onVideoWatched        — async () => void — called when video ends (pre-quiz)
 *   onCheckAnswer         — async (questionId, selectedOptionIndex) => { isCorrect, correctOptionIndex }
 *   onQuizFinalize        — async ({ quizScore, totalScore, passed, percentage }) => finalResultData
 *   onComplete            — (report) => void — called when lecture is fully completed
 *   onRewatchRequested    — () => void — called when student requests rewatch
 *   onError               — (err: string) => void — called on face detection errors
 */
function SyntrixPlayer({
  videoUrl,
  questions = [],
  initialVideoWatched = false,
  initialCompleted = false,
  isLastLecture = false,
  passThreshold = 0.5,
  questionTimeSeconds = 30,
  focusConfig = {},
  mediaPipeConfig = {},
  showCameraPreview = true,
  rewatchOnFail = true,
  brandName = "SYNTRIX",
  sidebarSlot = null,
  onVideoWatched,
  onCheckAnswer,
  onQuizFinalize,
  onComplete,
  onRewatchRequested,
  onError,
}) {
  const playerRef = useRef(null);
  const webcamRef = useRef(null);

  const [isVideoPlaying, setIsVideoPlaying] = useState(false);

  // Resume to quiz if student has already watched but not completed
  const [viewMode, setViewMode] = useState(() =>
    initialVideoWatched && !initialCompleted && questions.length > 0 ? "quiz" : "video"
  );

  // ── Focus callbacks ───────────────────────────────────────────────────────────
  const handleFocusLost = useCallback(() => {
    playerRef.current?.pauseVideo();
    setIsVideoPlaying(false);
  }, []);

  const handleFocusRegained = useCallback(() => {
    playerRef.current?.playVideo();
    setIsVideoPlaying(true);
  }, []);

  // Face detection — disabled while quiz is active
  const { isInitialized, isFocused, error: faceError, debugInfo } = useFaceMeshDetection(
    webcamRef,
    {
      onFocusLost: handleFocusLost,
      onFocusRegained: handleFocusRegained,
      focusConfig,
      mediaPipeConfig,
      enabled: viewMode === "video",
    }
  );

  // Forward face detection errors to host app
  useEffect(() => {
    if (faceError) {
      onError?.(faceError);
    }
  }, [faceError, onError]);

  // Start video once AI focus monitor is initialized
  useEffect(() => {
    if (isInitialized && viewMode === "video" && !faceError) {
      playerRef.current?.playVideo();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInitialized]);

  // ── Video ended ───────────────────────────────────────────────────────────────
  const handleVideoEnded = useCallback(async () => {
    // Revision rewatch: lecture already completed — just fire onComplete and return
    if (initialCompleted) {
      onComplete?.({ passed: true, skippedQuiz: true });
      return;
    }

    // Notify host app that video was watched
    await onVideoWatched?.();

    // No questions — mark complete immediately
    if (questions.length === 0) {
      onComplete?.({ passed: true, skippedQuiz: true, quizScore: 0, totalScore: 0, percentage: 100 });
      return;
    }

    setViewMode("quiz");
  }, [initialCompleted, questions.length, onVideoWatched, onComplete]);

  // ── Quiz callbacks ────────────────────────────────────────────────────────────
  const handleQuizPassed = useCallback((report) => {
    onComplete?.({ ...report, passed: true });
  }, [onComplete]);

  const handleRewatchRequested = useCallback(() => {
    if (rewatchOnFail) {
      playerRef.current?.resetPlayer();
    }
    onRewatchRequested?.();
    setViewMode("video");
  }, [rewatchOnFail, onRewatchRequested]);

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
                <small>Initialising {brandName} AI focus monitor... please allow camera access if prompted.</small>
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
                  {brandName} uses AI focus monitoring to ensure you stay engaged while learning.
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
                  videoId={videoUrl}
                  onPlayStateChange={setIsVideoPlaying}
                  onVideoEnded={handleVideoEnded}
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
              </div>
            )}
          </>
        )}

        {viewMode === "quiz" && (
          <LectureQuiz
            key={videoUrl}
            questions={questions}
            isLastLecture={isLastLecture}
            passThreshold={passThreshold}
            questionTimeSeconds={questionTimeSeconds}
            onCheckAnswer={onCheckAnswer}
            onQuizFinalize={onQuizFinalize}
            onQuizPassed={handleQuizPassed}
            onRewatchRequested={handleRewatchRequested}
          />
        )}
      </Col>

      {/* Right col: webcam + sidebar slot */}
      <Col lg={4} className="d-flex flex-column gap-3">
        <WebcamMonitor
          ref={webcamRef}
          isFocused={isFocused}
          debugInfo={debugInfo}
          showPreview={showCameraPreview}
          isPaused={isQuizActive}
        />

        {sidebarSlot && (
          <Card className="bg-dark border border-secondary">
            <Card.Body
              className="p-2"
              style={isQuizActive ? { pointerEvents: "none", opacity: 0.6 } : {}}
            >
              {sidebarSlot}
            </Card.Body>
          </Card>
        )}
      </Col>
    </Row>
  );
}

export default SyntrixPlayer;

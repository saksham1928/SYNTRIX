import { forwardRef } from "react";
import Webcam from "react-webcam";
import { FACE_DETECTION_CONFIG } from "../../utils/faceDetectionConfig";
import { Card, Badge } from "react-bootstrap";

const WebcamMonitor = forwardRef(({ isFocused, debugInfo, showPreview = true, isPaused = false, activeAssist = null }, ref) => {
  if (!showPreview) {
    return (
      <Webcam
        ref={ref}
        audio={false}
        mirrored={true}
        width={FACE_DETECTION_CONFIG.WEBCAM_WIDTH}
        height={FACE_DETECTION_CONFIG.WEBCAM_HEIGHT}
        screenshotFormat="image/jpeg"
        videoConstraints={{
          width: FACE_DETECTION_CONFIG.WEBCAM_WIDTH,
          height: FACE_DETECTION_CONFIG.WEBCAM_HEIGHT,
          facingMode: "user",
        }}
        style={{ display: "none" }}
      />
    );
  }

  // Assist active (stretch break or review) overrides normal alert colors with neutral badge
  if (activeAssist) {
    const isStretch = activeAssist === 'drowsiness';
    return (
      <Card className="shadow-sm border-2 border-info">
        <Card.Header className="d-flex justify-content-between align-items-center bg-white">
          <h6 className="mb-0 fw-bold text-dark">Camera Feed</h6>
          <Badge bg="info" text="dark" pill className="px-3">
            {isStretch ? "☕ Stretch Break" : "💡 Review Paused"}
          </Badge>
        </Card.Header>
        <Card.Body className="p-2 text-center bg-dark">
          <Webcam
            ref={ref}
            audio={false}
            mirrored={true}
            width="100%"
            screenshotFormat="image/jpeg"
            videoConstraints={{
              width: FACE_DETECTION_CONFIG.WEBCAM_WIDTH,
              height: FACE_DETECTION_CONFIG.WEBCAM_HEIGHT,
              facingMode: "user",
            }}
            style={{ borderRadius: "4px", objectFit: "cover", maxHeight: "240px" }}
          />
        </Card.Body>
        <Card.Footer className="bg-info text-dark bg-opacity-10 py-2">
          <small className="font-monospace d-block text-truncate" style={{ fontSize: '0.75rem' }}>
            {isStretch ? "Distraction alarms paused during stretch" : "Video paused for review"}
          </small>
        </Card.Footer>
      </Card>
    );
  }

  // Paused state (quiz in progress) overrides focus colours
  if (isPaused) {
    return (
      <Card className="shadow-sm border-2 border-secondary">
        <Card.Header className="d-flex justify-content-between align-items-center bg-white">
          <h6 className="mb-0 fw-bold text-dark">Camera Feed</h6>
          <Badge bg="secondary" pill className="px-3">? Paused for Quiz</Badge>
        </Card.Header>
        <Card.Body className="p-2 text-center bg-dark">
          <Webcam
            ref={ref}
            audio={false}
            mirrored={true}
            width="100%"
            screenshotFormat="image/jpeg"
            videoConstraints={{
              width: FACE_DETECTION_CONFIG.WEBCAM_WIDTH,
              height: FACE_DETECTION_CONFIG.WEBCAM_HEIGHT,
              facingMode: "user",
            }}
            style={{ borderRadius: "4px", objectFit: "cover", maxHeight: "240px" }}
          />
        </Card.Body>
        <Card.Footer className="bg-secondary text-white bg-opacity-10 py-2">
          <small className="font-monospace text-dark d-block text-truncate" style={{ fontSize: '0.75rem' }}>
            Focus monitoring paused during quiz
          </small>
        </Card.Footer>
      </Card>
    );
  }

  // Determine colors based on focus state
  const borderColor = isFocused ? "border-success" : "border-danger";
  const badgeColor = isFocused ? "success" : "danger";
  const bgColor = isFocused ? "bg-success" : "bg-danger";

  return (
    <Card className={`shadow-sm border-2 ${borderColor}`}>
      <Card.Header className="d-flex justify-content-between align-items-center bg-white">
        <h6 className="mb-0 fw-bold text-dark">Camera Feed</h6>
        <Badge bg={badgeColor} pill className="px-3">
          {isFocused ? "Focused" : "Distracted"}
        </Badge>
      </Card.Header>
      
      <Card.Body className="p-2 text-center bg-dark">
        <Webcam
          ref={ref}
          audio={false}
          mirrored={true}
          width="100%" // Make it fill the card width dynamically
          screenshotFormat="image/jpeg"
          videoConstraints={{
            width: FACE_DETECTION_CONFIG.WEBCAM_WIDTH,
            height: FACE_DETECTION_CONFIG.WEBCAM_HEIGHT,
            facingMode: "user",
          }}
          style={{
            borderRadius: "4px",
            objectFit: "cover",
            maxHeight: "240px" // Keep it from getting too tall
          }}
        />
      </Card.Body>
      
      <Card.Footer className={`${bgColor} text-white bg-opacity-10 py-2`}>
        <small className="font-monospace text-dark d-block text-truncate" style={{ fontSize: '0.75rem' }}>
          {debugInfo || "Waiting for detection..."}
        </small>
      </Card.Footer>
    </Card>
  );
});

WebcamMonitor.displayName = "WebcamMonitor";

export default WebcamMonitor;
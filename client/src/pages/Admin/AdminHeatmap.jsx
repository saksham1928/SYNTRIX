import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Container, Card, Button, Badge, Alert, Spinner, Row, Col, Form } from 'react-bootstrap';
import { useAuth } from '../../context/AuthContext';

const API_BASE = 'http://localhost:5000';
const TOKEN_KEY = 'stryx_token';

// Format seconds into MM:SS
const formatTime = (totalSeconds) => {
  const secs = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};

function AdminHeatmap() {
  const { courseId, lectureId } = useParams();
  const navigate = useNavigate();
  const { logout } = useAuth();

  const [course, setCourse] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Active layer toggles
  const [showFocus, setShowFocus] = useState(true);
  const [showConfusion, setShowConfusion] = useState(true);
  const [showRewinds, setShowRewinds] = useState(true);
  const [showDrowsiness, setShowDrowsiness] = useState(true);

  // SVG hover state
  const svgRef = useRef(null);
  const [hoverIndex, setHoverIndex] = useState(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0, ratio: 0 });

  // Fetch course details & heatmap data with race condition protection (Trap 16)
  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError('');
    setHoverIndex(null);

    const loadData = async () => {
      try {
        const token = localStorage.getItem(TOKEN_KEY);
        const headers = {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        };

        // Parallel fetch of course curriculum (for lecture selector) and heatmap analytics
        const [courseRes, heatmapRes] = await Promise.all([
          fetch(`${API_BASE}/api/courses/${courseId}`, { headers }),
          fetch(`${API_BASE}/api/telemetry/courses/${courseId}/lectures/${lectureId}/heatmap`, { headers }),
        ]);

        if (courseRes.status === 401 || heatmapRes.status === 401) {
          logout();
          navigate('/login');
          return;
        }

        if (!courseRes.ok) {
          const errData = await courseRes.json().catch(() => ({}));
          throw new Error(errData.message || 'Course not found.');
        }

        if (!heatmapRes.ok) {
          const errData = await heatmapRes.json().catch(() => ({}));
          throw new Error(errData.message || 'Lecture telemetry could not be loaded.');
        }

        const courseJson = await courseRes.json();
        const heatmapJson = await heatmapRes.json();

        if (!isMounted) return;
        setCourse(courseJson);
        setData(heatmapJson);
      } catch (err) {
        if (isMounted) {
          setError(err.message || 'Failed to load heatmap data.');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    if (courseId && lectureId) {
      loadData();
    } else {
      setError('Invalid course or lecture parameters.');
      setLoading(false);
    }

    return () => {
      isMounted = false;
    };
  }, [courseId, lectureId, logout, navigate]);

  // Sorted lectures for the lecture selector dropdown (Trap 14)
  const sortedLectures = useMemo(() => {
    if (!course || !Array.isArray(course.lectures)) return [];
    return [...course.lectures].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [course]);

  // Timeline & SVG plot dimensions
  const timeline = useMemo(() => data?.timeline || [], [data?.timeline]);
  const duration = data?.videoDuration || 0;

  const viewBoxWidth = 1000;
  const viewBoxHeight = 260;
  const xMin = 50;
  const xMax = 970;
  const yMin = 20;  // 100% focus
  const yMax = 210; // 0% focus
  const plotWidth = xMax - xMin;
  const plotHeight = yMax - yMin;

  // Single-bucket X-coordinate safety (Trap 10)
  const getX = useCallback(
    (index) => {
      if (timeline.length <= 1) return xMin + plotWidth / 2;
      return xMin + (index / (timeline.length - 1)) * plotWidth;
    },
    [timeline.length, xMin, plotWidth]
  );

  const getYFocus = useCallback(
    (focusScore) => {
      const clamped = Math.max(0, Math.min(100, focusScore));
      return yMin + (1 - clamped / 100) * plotHeight;
    },
    [yMin, plotHeight]
  );

  // Peak scales with non-zero denominators (Trap 7)
  const maxConfusion = useMemo(
    () => Math.max(1, ...timeline.map((b) => b.confusionCount || 0)),
    [timeline]
  );
  const maxRewinds = useMemo(
    () => Math.max(1, ...timeline.map((b) => b.rewindCount || 0)),
    [timeline]
  );
  const maxDrowsiness = useMemo(
    () => Math.max(1, ...timeline.map((b) => b.drowsinessCount || 0)),
    [timeline]
  );

  // SVG Focus Curve Path and Gradient Area Path
  const { curvePath, areaPath } = useMemo(() => {
    if (timeline.length === 0) return { curvePath: '', areaPath: '' };
    const points = timeline.map((b, i) => `${getX(i).toFixed(1)},${getYFocus(b.focusScore).toFixed(1)}`);
    const cPath = `M ${points.join(' L ')}`;
    const firstX = getX(0).toFixed(1);
    const lastX = getX(timeline.length - 1).toFixed(1);
    const aPath = `${cPath} L ${lastX},${yMax} L ${firstX},${yMax} Z`;
    return { curvePath: cPath, areaPath: aPath };
  }, [timeline, getX, getYFocus, yMax]);

  // 6 Normalized Time-Axis Ticks (Trap 11)
  const timeTicks = useMemo(() => {
    if (duration <= 0) return [];
    const TICK_COUNT = 6;
    return Array.from({ length: TICK_COUNT }, (_, i) => {
      const fraction = i / (TICK_COUNT - 1);
      const timeSec = Math.round(fraction * duration);
      const x = xMin + fraction * plotWidth;
      return { timeSec, x };
    });
  }, [duration, plotWidth, xMin]);

  // Mouse move on SVG canvas with root getBoundingClientRect (Trap 8)
  const handleMouseMove = (e) => {
    if (!svgRef.current || timeline.length === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    const mouseX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const mouseY = Math.max(0, Math.min(rect.height, e.clientY - rect.top));

    // Convert screen mouseX to SVG units
    const svgX = (mouseX / rect.width) * viewBoxWidth;
    if (svgX < xMin || svgX > xMax) {
      setHoverIndex(null);
      return;
    }

    const ratio = (svgX - xMin) / plotWidth;
    const index = Math.min(Math.max(0, Math.floor(ratio * timeline.length)), timeline.length - 1);
    setHoverIndex(index);
    setTooltipPos({ x: mouseX, y: mouseY, ratio });
  };

  const handleMouseLeave = () => {
    setHoverIndex(null);
  };

  if (loading) {
    return (
      <Container className="py-5 text-center" style={{ minHeight: '60vh' }}>
        <div className="d-flex flex-column align-items-center justify-content-center h-100 mt-5">
          <Spinner animation="border" variant="warning" className="mb-3" />
          <p className="text-secondary fw-semibold">Loading cognitive heatmap analytics...</p>
        </div>
      </Container>
    );
  }

  if (error || !data) {
    return (
      <Container className="py-5" style={{ maxWidth: '800px' }}>
        <Alert variant="danger" className="mb-4">
          <strong>Error:</strong> {error || 'Analytics could not be loaded.'}
        </Alert>
        <Button variant="outline-light" onClick={() => navigate('/admin/courses')} className="fw-semibold">
          Return to Course Management
        </Button>
      </Container>
    );
  }

  const isStandby = data.totalStudents === 0 || timeline.length === 0;
  const currentBucket = hoverIndex !== null ? timeline[hoverIndex] : null;

  return (
    <Container className="py-4" style={{ maxWidth: '1200px' }}>
      {/* Top Header & Lecture Switcher */}
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
        <div>
          <div className="d-flex align-items-center gap-2 mb-2">
            <Button
              variant="outline-secondary"
              size="sm"
              onClick={() => navigate('/admin/courses')}
              className="text-light"
            >
              Return to Courses
            </Button>
            {data.isCourseArchived && (
              <Badge bg="secondary" pill className="px-2 py-1">
                Archived Course
              </Badge>
            )}
          </div>
          <h2 className="fw-bold text-white mb-1">{data.lectureTitle}</h2>
          <span className="text-secondary small">
            Course: <span className="text-light fw-semibold">{data.courseTitle}</span>
          </span>
        </div>

        {/* Chronological Lecture Dropdown (Trap 14) */}
        {sortedLectures.length > 1 && (
          <div className="d-flex align-items-center gap-2">
            <span className="text-secondary small text-nowrap">Switch Lecture:</span>
            <Form.Select
              size="sm"
              className="bg-dark text-white border-secondary"
              style={{ minWidth: '220px' }}
              value={lectureId}
              onChange={(e) => navigate(`/admin/courses/${courseId}/lectures/${e.target.value}/heatmap`)}
            >
              {sortedLectures.map((lec, idx) => (
                <option key={lec._id} value={lec._id}>
                  {idx + 1}. {lec.title}
                </option>
              ))}
            </Form.Select>
          </div>
        )}
      </div>

      {/* KPI Summary Cards */}
      <Row className="g-3 mb-4">
        <Col xs={6} md={4} lg={2}>
          <Card className="bg-dark border-secondary h-100">
            <Card.Body className="p-3 text-center">
              <span className="text-secondary small d-block mb-1">Submissions</span>
              <div className="fs-3 fw-bold text-white">{data.totalStudents}</div>
              <span className="text-secondary small">Enrolled Students</span>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={6} md={4} lg={2}>
          <Card className="bg-dark border-secondary h-100">
            <Card.Body className="p-3 text-center">
              <span className="text-secondary small d-block mb-1">Average Focus</span>
              <div className="fs-3 fw-bold text-success">{data.avgFocus}%</div>
              <span className="text-secondary small">Retention Score</span>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={6} md={4} lg={3}>
          <Card className="bg-dark border-secondary h-100">
            <Card.Body className="p-3 text-center">
              <span className="text-secondary small d-block mb-1">Confusion Spikes</span>
              <div className="fs-3 fw-bold text-warning">{data.confusionSpikeCount}</div>
              <span className="text-secondary small">Sustained Brow Furrows</span>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={6} md={4} lg={2}>
          <Card className="bg-dark border-secondary h-100">
            <Card.Body className="p-3 text-center">
              <span className="text-secondary small d-block mb-1">15s Rewinds</span>
              <div className="fs-3 fw-bold text-danger">{data.totalRewinds}</div>
              <span className="text-secondary small">Hotspot Seeks</span>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12} md={4} lg={3}>
          <Card className="bg-dark border-secondary h-100">
            <Card.Body className="p-3 text-center">
              <span className="text-secondary small d-block mb-1">Drowsiness Alerts</span>
              <div className="fs-3 fw-bold text-info">{data.totalDrowsiness}</div>
              <span className="text-secondary small">Yawn / Fatigue Prompts</span>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Main Heatmap Container */}
      <Card className="bg-dark border-secondary mb-4 shadow-lg">
        <Card.Header className="bg-black border-secondary py-3 d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3">
          <div>
            <span className="fw-semibold text-white small tracking-wide text-uppercase">
              Cognitive Attention & Friction Timeline
            </span>
            <span className="text-secondary small ms-2">
              (Duration: {formatTime(data.videoDuration)})
            </span>
          </div>

          {/* Interactive Metric Layer Toggles */}
          <div className="d-flex flex-wrap align-items-center gap-2">
            <Button
              size="sm"
              variant={showFocus ? 'outline-success' : 'outline-secondary'}
              className="py-1 px-2 fw-semibold small"
              onClick={() => setShowFocus(!showFocus)}
            >
              [● Focus]
            </Button>
            <Button
              size="sm"
              variant={showConfusion ? 'outline-warning' : 'outline-secondary'}
              className="py-1 px-2 fw-semibold small"
              onClick={() => setShowConfusion(!showConfusion)}
            >
              [■ Confusion]
            </Button>
            <Button
              size="sm"
              variant={showRewinds ? 'outline-danger' : 'outline-secondary'}
              className="py-1 px-2 fw-semibold small"
              onClick={() => setShowRewinds(!showRewinds)}
            >
              [▲ Rewinds]
            </Button>
            <Button
              size="sm"
              variant={showDrowsiness ? 'outline-info' : 'outline-secondary'}
              className="py-1 px-2 fw-semibold small"
              onClick={() => setShowDrowsiness(!showDrowsiness)}
            >
              [◆ Drowsiness]
            </Button>
          </div>
        </Card.Header>

        <Card.Body className="p-3 position-relative" style={{ minHeight: '320px' }}>
          {isStandby ? (
            /* Standby State Card (Trap 6) */
            <div className="text-center py-5">
              <div className="text-secondary mb-3 fs-1">[ Standby ]</div>
              <h5 className="text-white fw-bold mb-2">Awaiting Student Telemetry</h5>
              <p className="text-secondary mx-auto mb-0" style={{ maxWidth: '520px' }}>
                No student telemetry has been recorded for this lecture yet. The cognitive retention curve,
                confusion spikes, and rewind hotspots will populate automatically as enrolled students watch this lecture.
              </p>
            </div>
          ) : (
            /* Native Responsive SVG Canvas */
            <div className="position-relative w-100">
              <svg
                ref={svgRef}
                viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
                className="w-100 h-auto"
                style={{ display: 'block', cursor: 'crosshair' }}
                onMouseMove={handleMouseMove}
                onMouseLeave={handleMouseLeave}
              >
                <defs>
                  {/* Focus Area Translucent Fill */}
                  <linearGradient id="focusFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Y-Axis Grid Lines & Percentage Labels */}
                {[100, 75, 50, 25, 0].map((pct) => {
                  const y = getYFocus(pct);
                  return (
                    <g key={pct}>
                      <line
                        x1={xMin}
                        y1={y}
                        x2={xMax}
                        y2={y}
                        stroke="#2d3748"
                        strokeDasharray="4 4"
                        strokeWidth="1"
                      />
                      <text
                        x={xMin - 8}
                        y={y + 4}
                        fill="#64748b"
                        fontSize="10"
                        fontFamily="monospace"
                        textAnchor="end"
                      >
                        {pct}%
                      </text>
                    </g>
                  );
                })}

                {/* X-Axis Baseline */}
                <line x1={xMin} y1={yMax} x2={xMax} y2={yMax} stroke="#475569" strokeWidth="1" />

                {/* 6 Normalized X-Axis Ticks (Trap 11) */}
                {timeTicks.map((tick, i) => (
                  <g key={i}>
                    <line x1={tick.x} y1={yMax} x2={tick.x} y2={yMax + 5} stroke="#475569" strokeWidth="1" />
                    <text
                      x={tick.x}
                      y={yMax + 18}
                      fill="#94a3b8"
                      fontSize="10"
                      fontFamily="monospace"
                      textAnchor="middle"
                    >
                      {formatTime(tick.timeSec)}
                    </text>
                  </g>
                ))}

                {/* Neutral Label when All Layers Toggled Off */}
                {!showFocus && !showConfusion && !showRewinds && !showDrowsiness && (
                  <text
                    x={viewBoxWidth / 2}
                    y={plotHeight / 2 + yMin}
                    fill="#64748b"
                    fontSize="13"
                    textAnchor="middle"
                  >
                    All metric layers toggled off. Select a layer above to display telemetry.
                  </text>
                )}

                {/* Layer 1: Focus Curve & Area Fill */}
                {showFocus && curvePath && (
                  <>
                    <path d={areaPath} fill="url(#focusFill)" />
                    <path d={curvePath} fill="none" stroke="#10b981" strokeWidth="2.5" />
                  </>
                )}

                {/* Layer 2: Confusion Spike Stem Bars (Trap 7) */}
                {showConfusion &&
                  timeline.map((b, i) => {
                    if (!b.confusionCount) return null;
                    const x = getX(i);
                    const barH = (b.confusionCount / maxConfusion) * (plotHeight * 0.75);
                    const y = yMax - barH;
                    return (
                      <g key={`conf-${i}`}>
                        <line x1={x} y1={yMax} x2={x} y2={y} stroke="#f59e0b" strokeWidth="3" opacity="0.85" />
                        <rect x={x - 3} y={y - 3} width="6" height="6" fill="#f59e0b" />
                      </g>
                    );
                  })}

                {/* Layer 3: Rewind Hotspot Markers (▲) */}
                {showRewinds &&
                  timeline.map((b, i) => {
                    if (!b.rewindCount) return null;
                    const x = getX(i);
                    const size = Math.min(8 + (b.rewindCount / maxRewinds) * 8, 16);
                    return (
                      <polygon
                        key={`rew-${i}`}
                        points={`${x},${yMax - size} ${x - size / 2},${yMax} ${x + size / 2},${yMax}`}
                        fill="#ef4444"
                        opacity="0.9"
                      />
                    );
                  })}

                {/* Layer 4: Drowsiness Alert Points (◆) */}
                {showDrowsiness &&
                  timeline.map((b, i) => {
                    if (!b.drowsinessCount) return null;
                    const x = getX(i);
                    const y = getYFocus(b.focusScore);
                    const size = Math.min(6 + (b.drowsinessCount / maxDrowsiness) * 6, 14);
                    return (
                      <polygon
                        key={`drow-${i}`}
                        points={`${x},${y - size} ${x + size},${y} ${x},${y + size} ${x - size},${y}`}
                        fill="#06b6d4"
                        opacity="0.9"
                      />
                    );
                  })}

                {/* Interactive Crosshair Tracking Line */}
                {hoverIndex !== null && (
                  <line
                    x1={getX(hoverIndex)}
                    y1={yMin}
                    x2={getX(hoverIndex)}
                    y2={yMax}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                    strokeDasharray="2 2"
                    opacity="0.8"
                  />
                )}
              </svg>

              {/* Floating Glass Tooltip with Viewport Edge Inversion (Trap 9) */}
              {hoverIndex !== null && currentBucket && (
                <div
                  className="position-absolute p-3 rounded shadow-lg border border-secondary"
                  style={{
                    top: '20px',
                    ...(tooltipPos.ratio > 0.65
                      ? { right: `${svgRef.current ? svgRef.current.clientWidth - tooltipPos.x + 15 : 20}px` }
                      : { left: `${tooltipPos.x + 15}px` }),
                    background: 'rgba(18, 18, 18, 0.95)',
                    backdropFilter: 'blur(8px)',
                    zIndex: 10,
                    pointerEvents: 'none',
                    minWidth: '220px',
                  }}
                >
                  <div className="fw-bold text-white mb-2 border-bottom border-secondary pb-1 small">
                    Interval: {formatTime(currentBucket.startTime)} – {formatTime(currentBucket.endTime)}
                  </div>
                  <div className="d-flex justify-content-between text-success small mb-1">
                    <span>● Focus Retention:</span>
                    <strong className="font-monospace">{currentBucket.focusScore}%</strong>
                  </div>
                  <div className="d-flex justify-content-between text-warning small mb-1">
                    <span>■ Confusion Spikes:</span>
                    <strong className="font-monospace">{currentBucket.confusionCount}</strong>
                  </div>
                  <div className="d-flex justify-content-between text-danger small mb-1">
                    <span>▲ Rewind Seeks:</span>
                    <strong className="font-monospace">{currentBucket.rewindCount}</strong>
                  </div>
                  <div className="d-flex justify-content-between text-info small">
                    <span>◆ Drowsiness Prompts:</span>
                    <strong className="font-monospace">{currentBucket.drowsinessCount}</strong>
                  </div>
                </div>
              )}
            </div>
          )}
        </Card.Body>
      </Card>

      {/* Checkpoint Pass/Fail Performance Table */}
      <Card className="bg-dark border-secondary shadow-lg">
        <Card.Header className="bg-black border-secondary py-3">
          <span className="fw-semibold text-white small tracking-wide text-uppercase">
            Checkpoint Assessment Performance (First-Attempt Submissions)
          </span>
        </Card.Header>
        <Card.Body className="p-3">
          {(!data.questionStats || data.questionStats.length === 0) ? (
            <p className="text-secondary small mb-0">No quiz questions configured for this lecture.</p>
          ) : (
            <div className="d-flex flex-column gap-3">
              {data.questionStats.map((q, idx) => {
                const passRate = q.passRate;
                let badgeVariant = 'secondary';
                if (passRate !== null) {
                  if (passRate >= 70) badgeVariant = 'success';
                  else if (passRate >= 50) badgeVariant = 'warning';
                  else badgeVariant = 'danger';
                }

                return (
                  <div
                    key={q.questionId}
                    className="p-3 rounded border border-secondary"
                    style={{ background: 'rgba(255, 255, 255, 0.02)' }}
                  >
                    <div className="d-flex flex-column flex-sm-row justify-content-between align-items-sm-start gap-2 mb-2">
                      <div>
                        <span className="text-secondary small fw-bold me-2">CHECKPOINT {idx + 1}</span>
                        <span className="text-white fw-semibold">{q.questionText}</span>
                      </div>
                      <Badge
                        bg={badgeVariant}
                        text={badgeVariant === 'warning' ? 'dark' : 'white'}
                        pill
                        className="px-3 py-2 text-nowrap"
                      >
                        {passRate !== null ? `${passRate}% First-Attempt Pass` : 'Standby — No Attempts'}
                      </Badge>
                    </div>

                    <div className="d-flex align-items-center justify-content-between text-secondary small mb-2">
                      <span>Total Submissions: {q.totalAttempts}</span>
                      <span>
                        Passed: <strong className="text-success">{q.correctCount}</strong> | Failed:{' '}
                        <strong className="text-danger">{q.incorrectCount}</strong>
                      </span>
                    </div>

                    {/* Progress Breakdown Bar */}
                    <div
                      className="w-100 rounded overflow-hidden d-flex"
                      style={{ height: '6px', background: '#334155' }}
                    >
                      {q.totalAttempts > 0 ? (
                        <>
                          <div
                            style={{
                              width: `${(q.correctCount / q.totalAttempts) * 100}%`,
                              background: '#10b981',
                            }}
                          />
                          <div
                            style={{
                              width: `${(q.incorrectCount / q.totalAttempts) * 100}%`,
                              background: '#ef4444',
                            }}
                          />
                        </>
                      ) : (
                        <div style={{ width: '100%', background: '#475569' }} />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card.Body>
      </Card>
    </Container>
  );
}

export default AdminHeatmap;

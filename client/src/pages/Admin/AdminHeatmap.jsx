import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Container, Card, Button, Badge, Alert, Spinner, Row, Col } from 'react-bootstrap';
import { useAuth } from '../../context/AuthContext';

const API_BASE = 'http://localhost:5000';
const TOKEN_KEY = 'stryx_token';

function AdminHeatmap() {
  const { courseId, lectureId } = useParams();
  const navigate = useNavigate();
  const { logout } = useAuth();

  const [course, setCourse] = useState(null);
  const [lecture, setLecture] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isMounted = true;

    const fetchCourseAndLecture = async () => {
      setLoading(true);
      setError('');

      try {
        const token = localStorage.getItem(TOKEN_KEY);
        const res = await fetch(`${API_BASE}/api/courses/${courseId}`, {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });

        if (res.status === 401) {
          logout();
          navigate('/login');
          return;
        }

        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.message || 'Course not found.');
        }

        const courseData = await res.json();
        if (!isMounted) return;

        setCourse(courseData);

        // Find specific lecture in the course
        const targetLecture = (courseData.lectures || []).find(
          (lec) => String(lec._id) === String(lectureId)
        );

        if (!targetLecture) {
          throw new Error('Lecture not found in this course.');
        }

        setLecture(targetLecture);
      } catch (err) {
        if (isMounted) {
          setError(err.message || 'Failed to load lecture details.');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    if (courseId && lectureId) {
      fetchCourseAndLecture();
    } else {
      setError('Invalid course or lecture identifier.');
      setLoading(false);
    }

    return () => {
      isMounted = false;
    };
  }, [courseId, lectureId, logout, navigate]);

  if (loading) {
    return (
      <Container className="py-5 text-center" style={{ minHeight: '60vh' }}>
        <div className="d-flex flex-column align-items-center justify-content-center h-100 mt-5">
          <Spinner animation="border" variant="warning" className="mb-3" />
          <p className="text-secondary fw-semibold">Loading lecture analytics...</p>
        </div>
      </Container>
    );
  }

  if (error || !lecture) {
    return (
      <Container className="py-5" style={{ maxWidth: '800px' }}>
        <Alert variant="danger" className="mb-4">
          <strong>Error:</strong> {error || 'Lecture details could not be found.'}
        </Alert>
        <Button
          variant="outline-light"
          onClick={() => navigate('/admin/courses')}
          className="fw-semibold"
        >
          ← Back to Courses
        </Button>
      </Container>
    );
  }

  return (
    <Container className="py-4" style={{ maxWidth: '1100px' }}>
      {/* Top navigation & breadcrumb */}
      <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 mb-4">
        <div>
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => navigate('/admin/courses')}
            className="mb-2 text-light"
          >
            ← Back to Courses
          </Button>
          <h2 className="fw-bold text-white mb-0">
            {lecture.title}
          </h2>
          <span className="text-secondary small">
            Course: <span className="text-light fw-semibold">{course?.title}</span>
          </span>
        </div>
        <div className="d-flex align-items-center gap-2">
          <Badge bg="warning" text="dark" pill className="px-3 py-2 fw-semibold">
            Instructor Heatmap
          </Badge>
        </div>
      </div>

      {/* Lecture Metadata Preview */}
      <Row className="g-3 mb-4">
        <Col xs={12} md={4}>
          <Card className="bg-dark border-secondary h-100">
            <Card.Body className="d-flex flex-column justify-content-center text-center p-3">
              <span className="text-secondary small mb-1">Video Reference</span>
              <div className="fw-bold text-white font-monospace small text-truncate">
                ID: {lecture.videoUrl || 'N/A'}
              </div>
              {lecture.videoUrl && (
                <div className="mt-2 rounded overflow-hidden border border-secondary" style={{ maxHeight: 110 }}>
                  <img
                    src={`https://img.youtube.com/vi/${lecture.videoUrl}/hqdefault.jpg`}
                    alt="Lecture Thumbnail"
                    className="img-fluid w-100 object-fit-cover"
                    onError={(e) => { e.target.style.display = 'none'; }}
                  />
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>

        <Col xs={6} md={4}>
          <Card className="bg-dark border-secondary h-100">
            <Card.Body className="d-flex flex-column justify-content-center text-center p-3">
              <span className="text-secondary small mb-1">Quiz Questions</span>
              <div className="fs-3 fw-bold text-warning">
                {lecture.questions?.length ?? 0}
              </div>
              <span className="text-secondary small">Checkpoints</span>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={6} md={4}>
          <Card className="bg-dark border-secondary h-100">
            <Card.Body className="d-flex flex-column justify-content-center text-center p-3">
              <span className="text-secondary small mb-1">Telemetry Status</span>
              <div className="fs-4 fw-bold text-info">
                Standby
              </div>
              <span className="text-secondary small">Awaiting Stage 2 Pings</span>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Interactive Heatmap Canvas Placeholder (Stage 3 Integration Point) */}
      <Card className="bg-dark border-secondary shadow-lg">
        <Card.Header className="bg-black border-secondary py-3 d-flex align-items-center justify-content-between">
          <span className="fw-semibold text-warning small tracking-wide">
            ATTENTION & COGNITIVE FRICTION TIMELINE
          </span>
          <Badge bg="info" text="dark" pill>Stage 3 Ready</Badge>
        </Card.Header>
        <Card.Body className="p-5 text-center">
          <div style={{ fontSize: '3.5rem' }} className="mb-3">
            📊
          </div>
          <h4 className="text-white fw-bold mb-2">Attention & Confusion Heatmap Canvas</h4>
          <p className="text-secondary mb-4 mx-auto" style={{ maxWidth: '600px' }}>
            This canvas is wired and waiting for the <strong>Student Telemetry Pipeline (Stage 2)</strong>. 
            Once active, it will visualize real-time focus retention curves, confusion spike intervals, and student 15-second rewinds across this lecture.
          </p>
          <div className="d-flex flex-wrap justify-content-center gap-3">
            <Badge bg="dark" className="border border-secondary px-3 py-2 text-secondary">
              🟢 Collective Focus Curve (0-100%)
            </Badge>
            <Badge bg="dark" className="border border-secondary px-3 py-2 text-secondary">
              🔴 Confusion Brow Furrows
            </Badge>
            <Badge bg="dark" className="border border-secondary px-3 py-2 text-secondary">
              ☕ Stretch Break Counts
            </Badge>
            <Badge bg="dark" className="border border-secondary px-3 py-2 text-secondary">
              ⏪ 15s Rewind Hotspots
            </Badge>
          </div>
        </Card.Body>
      </Card>
    </Container>
  );
}

export default AdminHeatmap;

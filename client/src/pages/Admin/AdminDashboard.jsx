import { useState, useEffect } from 'react';
import { Container, Row, Col, Card, Button, Badge, Spinner, Alert } from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const API_BASE = 'http://localhost:5000';
const TOKEN_KEY = 'stryx_token';

function AdminDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [stats, setStats] = useState({ totalCourses: 0, totalStudents: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isMounted = true;

    const fetchStats = async () => {
      try {
        const token = localStorage.getItem(TOKEN_KEY);
        const res = await fetch(`${API_BASE}/api/courses/admin-stats`, {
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

        if (!res.ok) throw new Error('Could not load admin stats.');
        const data = await res.json();
        if (isMounted) {
          setStats({
            totalCourses: data.totalCourses ?? 0,
            totalStudents: data.totalStudents ?? 0,
          });
        }
      } catch (err) {
        if (isMounted) setError(err.message || 'Error fetching stats.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchStats();
    return () => { isMounted = false; };
  }, [logout, navigate]);

  return (
    <Container className="py-4">
      <div className="d-flex align-items-center justify-content-between mb-4">
        <div>
          <h1 className="fw-bold text-white mb-1">Admin Dashboard</h1>
          <p className="text-secondary mb-0">
            Welcome back, <span className="text-warning fw-semibold">{user?.name || 'Administrator'}</span>.
          </p>
        </div>
        <Badge bg="warning" text="dark" pill className="px-3 py-2 fw-semibold">
          Instructor Portal
        </Badge>
      </div>

      {error && <Alert variant="danger" onClose={() => setError('')} dismissible className="mb-4">{error}</Alert>}

      <Row className="g-4 mb-5">
        <Col xs={12} sm={6} lg={4}>
          <Card className="bg-dark border border-secondary shadow-sm h-100">
            <Card.Body className="p-4 d-flex flex-column justify-content-between">
              <div>
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <span className="text-secondary small fw-semibold text-uppercase">Published Courses</span>
                  <span style={{ fontSize: '1.4rem' }}>📚</span>
                </div>
                <div className="fs-1 fw-bold text-white mb-1">
                  {loading ? <Spinner animation="border" size="sm" variant="warning" /> : stats.totalCourses}
                </div>
              </div>
              <div className="mt-3">
                <Button as={Link} to="/admin/courses" variant="outline-warning" size="sm" className="w-100 fw-semibold">
                  Manage Courses →
                </Button>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12} sm={6} lg={4}>
          <Card className="bg-dark border border-secondary shadow-sm h-100">
            <Card.Body className="p-4 d-flex flex-column justify-content-between">
              <div>
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <span className="text-secondary small fw-semibold text-uppercase">Enrolled Students</span>
                  <span style={{ fontSize: '1.4rem' }}>👥</span>
                </div>
                <div className="fs-1 fw-bold text-white mb-1">
                  {loading ? <Spinner animation="border" size="sm" variant="warning" /> : stats.totalStudents}
                </div>
              </div>
              <div className="mt-3">
                <Button as={Link} to="/admin/students" variant="outline-secondary" size="sm" className="w-100 fw-semibold text-light">
                  Student Management →
                </Button>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12} lg={4}>
          <Card className="bg-dark border border-secondary shadow-sm h-100">
            <Card.Body className="p-4 d-flex flex-column justify-content-between">
              <div>
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <span className="text-secondary small fw-semibold text-uppercase">Cognitive Analytics</span>
                  <span style={{ fontSize: '1.4rem' }}>📊</span>
                </div>
                <div className="fs-4 fw-bold text-warning mb-1">Heatmap Ready</div>
                <p className="text-secondary small mb-0">
                  Inspect confusion spikes and collective focus across all lectures.
                </p>
              </div>
              <div className="mt-3">
                <Button as={Link} to="/admin/courses" variant="warning" size="sm" className="w-100 fw-bold" style={{ color: '#000' }}>
                  Open Heatmap Explorer →
                </Button>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}

export default AdminDashboard;

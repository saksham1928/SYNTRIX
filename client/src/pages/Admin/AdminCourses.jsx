import { useState, useEffect, useCallback } from 'react';
import { Container, Card, Button, Badge, Spinner, Alert, Accordion, Modal } from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const API_BASE = 'http://localhost:5000';
const TOKEN_KEY = 'stryx_token';

function AdminCourses() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const [courses, setCourses] = useState([]);
  const [courseDetailsMap, setCourseDetailsMap] = useState({});
  const [loadingDetails, setLoadingDetails] = useState({});
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Delete modal state
  const [courseToDelete, setCourseToDelete] = useState(null);

  const fetchCourses = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem(TOKEN_KEY);
      const res = await fetch(`${API_BASE}/api/courses`, {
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

      if (!res.ok) throw new Error('Failed to load courses.');
      const data = await res.json();
      setCourses(data);
    } catch (err) {
      setError(err.message || 'Could not connect to server.');
    } finally {
      setLoading(false);
    }
  }, [logout, navigate]);

  useEffect(() => {
    fetchCourses();
  }, [fetchCourses]);

  const handleAccordionToggle = async (courseId) => {
    if (courseDetailsMap[courseId] || loadingDetails[courseId]) return;

    setLoadingDetails((prev) => ({ ...prev, [courseId]: true }));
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

      if (res.ok) {
        const fullCourse = await res.json();
        setCourseDetailsMap((prev) => ({ ...prev, [courseId]: fullCourse }));
      }
    } catch (err) {
      console.error('Error fetching lecture details:', err);
    } finally {
      setLoadingDetails((prev) => ({ ...prev, [courseId]: false }));
    }
  };

  const handleToggleArchive = async (courseId, e) => {
    e.stopPropagation();
    setActionLoading(true);
    setError('');
    try {
      const token = localStorage.getItem(TOKEN_KEY);
      const res = await fetch(`${API_BASE}/api/courses/${courseId}/archive`, {
        method: 'PATCH',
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

      const data = await res.json();
      if (res.ok) {
        setSuccessMsg(data.message || 'Course archive status updated.');
        setCourses((prev) =>
          prev.map((c) => (c._id === courseId ? { ...c, isArchived: data.isArchived } : c))
        );
      } else {
        setError(data.message || 'Failed to update archive status.');
      }
    } catch (err) {
      setError(err.message || 'Network error updating course.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteCourse = async () => {
    if (!courseToDelete) return;
    setActionLoading(true);
    setError('');
    try {
      const token = localStorage.getItem(TOKEN_KEY);
      const res = await fetch(`${API_BASE}/api/courses/${courseToDelete._id}`, {
        method: 'DELETE',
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

      const data = await res.json();
      if (res.ok) {
        setSuccessMsg(data.message || 'Course deleted successfully.');
        setCourses((prev) => prev.filter((c) => c._id !== courseToDelete._id));
        setCourseToDelete(null);
      } else {
        setError(data.message || 'Failed to delete course.');
      }
    } catch (err) {
      setError(err.message || 'Network error deleting course.');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <Container className="py-5 text-center" style={{ minHeight: '60vh' }}>
        <Spinner animation="border" variant="warning" className="mb-3" />
        <p className="text-secondary fw-semibold">Loading courses...</p>
      </Container>
    );
  }

  return (
    <Container className="py-4">
      <div className="d-flex align-items-center justify-content-between mb-4">
        <div>
          <h1 className="fw-bold text-white mb-1">Course Management</h1>
          <p className="text-secondary mb-0">
            Inspect published courses, view lecture details, and analyze cognitive heatmaps.
          </p>
        </div>
        <Button
          as={Link}
          to="/admin/courses/new"
          variant="warning"
          className="fw-bold px-4"
          style={{ color: '#000' }}
        >
          + Create New Course
        </Button>
      </div>

      {successMsg && (
        <Alert variant="success" onClose={() => setSuccessMsg('')} dismissible className="mb-4">
          {successMsg}
        </Alert>
      )}

      {error && <Alert variant="danger" onClose={() => setError('')} dismissible className="mb-4">{error}</Alert>}

      {courses.length === 0 ? (
        <Card className="bg-dark border border-secondary text-center p-5 shadow-sm">
          <Card.Body>
            <div style={{ fontSize: '3rem' }} className="mb-3">📚</div>
            <h4 className="text-white fw-bold mb-2">No Courses Published Yet</h4>
            <p className="text-secondary mb-4">Get started by creating your first course curriculum.</p>
            <Button as={Link} to="/admin/courses/new" variant="warning" className="fw-bold px-4" style={{ color: '#000' }}>
              + Create First Course
            </Button>
          </Card.Body>
        </Card>
      ) : (
        <Accordion data-bs-theme="dark" className="d-flex flex-column gap-3">
          {courses.map((course, idx) => {
            const details = courseDetailsMap[course._id];
            const isLoadingLectures = loadingDetails[course._id];

            return (
              <Accordion.Item
                eventKey={String(idx)}
                key={course._id}
                className="bg-dark border border-secondary rounded overflow-hidden"
              >
                <Accordion.Header
                  onClick={() => handleAccordionToggle(course._id)}
                  className="bg-dark"
                >
                  <div className="d-flex align-items-center justify-content-between w-100 pe-3 flex-wrap gap-2">
                    <div className="d-flex align-items-center gap-2">
                      <span className="fw-bold text-white fs-5">{course.title}</span>
                      {course.isArchived && (
                        <Badge bg="secondary" style={{ fontSize: '0.7rem' }}>
                          📦 Archived
                        </Badge>
                      )}
                    </div>
                    <Badge bg="primary" pill className="px-3 py-2">
                      {course.lectureCount} lecture{course.lectureCount !== 1 ? 's' : ''}
                    </Badge>
                  </div>
                </Accordion.Header>

                <Accordion.Body className="bg-black border-top border-secondary p-4">
                  {/* Action Bar */}
                  <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-4 pb-3 border-bottom border-secondary">
                    <div className="d-flex align-items-center gap-2">
                      <Button
                        as={Link}
                        to={`/admin/courses/${course._id}/edit`}
                        variant="outline-warning"
                        size="sm"
                        className="fw-semibold px-3"
                      >
                        ✏️ Edit Course
                      </Button>
                      <Button
                        variant={course.isArchived ? 'outline-success' : 'outline-secondary'}
                        size="sm"
                        disabled={actionLoading}
                        onClick={(e) => handleToggleArchive(course._id, e)}
                        className="fw-semibold px-3"
                      >
                        {course.isArchived ? '📦 Restore Course' : '📦 Archive Course'}
                      </Button>
                    </div>

                    <Button
                      variant="outline-danger"
                      size="sm"
                      disabled={actionLoading}
                      onClick={() => setCourseToDelete(course)}
                      className="fw-semibold px-3"
                    >
                      🗑️ Delete Permanently
                    </Button>
                  </div>

                  <p className="text-secondary mb-4">{course.description}</p>
                  <h6 className="text-warning fw-semibold mb-3 small tracking-wide">
                    COURSE LECTURES & HEATMAPS
                  </h6>

                  {isLoadingLectures && (
                    <div className="py-3 text-center">
                      <Spinner animation="border" size="sm" variant="warning" className="me-2" />
                      <span className="text-secondary small">Loading lectures...</span>
                    </div>
                  )}

                  {details && details.lectures && details.lectures.length > 0 && (
                    <div className="d-flex flex-column gap-2">
                      {details.lectures.map((lec, lecIdx) => (
                        <div
                          key={lec._id}
                          className="d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-2 p-3 rounded border border-secondary"
                          style={{ background: 'rgba(255,255,255,0.03)' }}
                        >
                          <div>
                            <span className="text-white fw-semibold me-2">{lecIdx + 1}. {lec.title}</span>
                            <Badge bg="secondary" pill style={{ fontSize: '0.7rem' }}>
                              {lec.questions?.length ?? 0} quiz question(s)
                            </Badge>
                          </div>

                          <Button
                            as={Link}
                            to={`/admin/courses/${course._id}/lectures/${lec._id}/heatmap`}
                            variant="primary"
                            size="sm"
                            className="fw-bold px-3 text-nowrap"
                          >
                            📊 View Heatmap
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </Accordion.Body>
              </Accordion.Item>
            );
          })}
        </Accordion>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        show={Boolean(courseToDelete)}
        onHide={() => !actionLoading && setCourseToDelete(null)}
        centered
        data-bs-theme="dark"
      >
        <Modal.Header closeButton className="border-secondary bg-dark text-white">
          <Modal.Title className="fw-bold text-danger">⚠️ Confirm Permanent Deletion</Modal.Title>
        </Modal.Header>
        <Modal.Body className="bg-dark text-light">
          <p>
            Are you sure you want to permanently delete{' '}
            <strong className="text-warning">"{courseToDelete?.title}"</strong>?
          </p>
          <div className="p-3 rounded bg-black border border-danger mb-2 small text-secondary">
            ⚠️ <strong>Warning:</strong> Deleting this course will automatically cascade and permanently
            remove all associated student enrollments and quiz progress records. This action cannot be undone.
          </div>
        </Modal.Body>
        <Modal.Footer className="border-secondary bg-dark">
          <Button
            variant="secondary"
            onClick={() => setCourseToDelete(null)}
            disabled={actionLoading}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={handleDeleteCourse}
            disabled={actionLoading}
            className="fw-bold"
          >
            {actionLoading ? <Spinner animation="border" size="sm" /> : 'Yes, Delete Permanently'}
          </Button>
        </Modal.Footer>
      </Modal>
    </Container>
  );
}

export default AdminCourses;

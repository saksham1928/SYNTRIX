import { useState, useEffect, useCallback } from 'react';
import {
  Container, Card, Table, Form, Button, Badge,
  Spinner, Alert, Modal, InputGroup,
} from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const API_BASE = 'http://localhost:5000';
const TOKEN_KEY = 'stryx_token';

function AdminStudents() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Audit modal state
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [auditData, setAuditData] = useState(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState(null); // `${courseId}_${lectureId}`

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem(TOKEN_KEY);
      const res = await fetch(`${API_BASE}/api/admin/students`, {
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

      if (!res.ok) throw new Error('Failed to load students.');
      const data = await res.json();
      setStudents(data);
    } catch (err) {
      setError(err.message || 'Could not connect to server.');
    } finally {
      setLoading(false);
    }
  }, [logout, navigate]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  const openAuditModal = async (student) => {
    setSelectedStudent(student);
    setAuditLoading(true);
    setAuditError('');
    setAuditData(null);

    try {
      const token = localStorage.getItem(TOKEN_KEY);
      const res = await fetch(`${API_BASE}/api/admin/students/${student._id}`, {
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

      if (!res.ok) throw new Error('Failed to load student audit data.');
      const data = await res.json();
      setAuditData(data);
    } catch (err) {
      setAuditError(err.message || 'Could not load student progress.');
    } finally {
      setAuditLoading(false);
    }
  };

  const closeAuditModal = () => {
    setSelectedStudent(null);
    setAuditData(null);
    setAuditError('');
    // Refresh student list in background to update progress badges
    fetchStudents();
  };

  const handleResetQuiz = async (courseId, lectureId) => {
    if (!selectedStudent) return;
    const actionKey = `${courseId}_${lectureId}`;
    setActionLoadingId(actionKey);
    setAuditError('');

    try {
      const token = localStorage.getItem(TOKEN_KEY);
      const res = await fetch(
        `${API_BASE}/api/admin/students/${selectedStudent._id}/courses/${courseId}/lectures/${lectureId}/reset-quiz`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (res.status === 401) {
        logout();
        navigate('/login');
        return;
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to reset quiz.');

      // Update local audit state
      setAuditData((prev) => {
        if (!prev) return prev;
        const updatedEnrollments = prev.enrollments.map((enr) => {
          if (enr.courseId !== courseId) return enr;
          const updatedLectures = enr.lectures.map((lec) => {
            if (lec.lectureId !== lectureId) return lec;
            return {
              ...lec,
              videoWatched: false,
              quizScore: 0,
              quizPassed: false,
              completed: false,
              completedAt: null,
            };
          });
          return { ...enr, completedAt: null, lectures: updatedLectures };
        });
        return { ...prev, enrollments: updatedEnrollments };
      });
    } catch (err) {
      setAuditError(err.message || 'Error executing quiz reset.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleManualPass = async (courseId, lectureId) => {
    if (!selectedStudent) return;
    const actionKey = `${courseId}_${lectureId}`;
    setActionLoadingId(actionKey);
    setAuditError('');

    try {
      const token = localStorage.getItem(TOKEN_KEY);
      const res = await fetch(
        `${API_BASE}/api/admin/students/${selectedStudent._id}/courses/${courseId}/lectures/${lectureId}/manual-pass`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (res.status === 401) {
        logout();
        navigate('/login');
        return;
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to mark lecture as passed.');

      // Update local audit state
      setAuditData((prev) => {
        if (!prev) return prev;
        const updatedEnrollments = prev.enrollments.map((enr) => {
          if (enr.courseId !== courseId) return enr;
          const updatedLectures = enr.lectures.map((lec) => {
            if (lec.lectureId !== lectureId) return lec;
            return {
              ...lec,
              videoWatched: true,
              quizPassed: true,
              completed: true,
              completedAt: new Date().toISOString(),
              quizScore: lec.totalScore,
            };
          });
          const allLecturesNowDone = updatedLectures.length > 0 && updatedLectures.every((l) => l.completed);
          return {
            ...enr,
            completedAt: allLecturesNowDone ? new Date().toISOString() : null,
            lectures: updatedLectures,
          };
        });
        return { ...prev, enrollments: updatedEnrollments };
      });
    } catch (err) {
      setAuditError(err.message || 'Error marking lecture passed.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const filteredStudents = students.filter((s) => {
    const q = searchQuery.toLowerCase();
    return s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
  });

  if (loading) {
    return (
      <Container className="py-5 text-center" style={{ minHeight: '60vh' }}>
        <Spinner animation="border" variant="warning" className="mb-3" />
        <p className="text-secondary fw-semibold">Loading student directory...</p>
      </Container>
    );
  }

  return (
    <Container className="py-4">
      <div className="d-flex align-items-center justify-content-between mb-4 flex-wrap gap-3">
        <div>
          <h1 className="fw-bold text-white mb-1">Student Management & Oversight</h1>
          <p className="text-secondary mb-0">
            Monitor student enrollments, inspect lecture progress, and manage quiz attempts.
          </p>
        </div>
        <Badge bg="primary" pill className="px-3 py-2 fs-6">
          {students.length} Student{students.length !== 1 ? 's' : ''} Registered
        </Badge>
      </div>

      {error && <Alert variant="danger" onClose={() => setError('')} dismissible className="mb-4">{error}</Alert>}

      {/* Search Bar */}
      <Card className="bg-dark border border-secondary shadow-sm mb-4">
        <Card.Body className="p-3">
          <InputGroup>
            <InputGroup.Text className="bg-black text-secondary border-secondary">
              🔍
            </InputGroup.Text>
            <Form.Control
              type="text"
              placeholder="Search students by name or email address..."
              className="bg-black text-white border-secondary"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <Button variant="outline-secondary" onClick={() => setSearchQuery('')}>
                ✕
              </Button>
            )}
          </InputGroup>
        </Card.Body>
      </Card>

      {/* Students Table */}
      {filteredStudents.length === 0 ? (
        <Card className="bg-dark border border-secondary text-center p-5 shadow-sm">
          <Card.Body>
            <div style={{ fontSize: '3rem' }} className="mb-3">👥</div>
            <h5 className="text-white fw-bold mb-2">No Students Found</h5>
            <p className="text-secondary mb-0">
              {searchQuery ? 'No student accounts match your search filter.' : 'No students have registered yet.'}
            </p>
          </Card.Body>
        </Card>
      ) : (
        <Card className="bg-dark border border-secondary shadow-sm overflow-hidden">
          <Table responsive hover variant="dark" className="mb-0 align-middle">
            <thead className="table-dark border-secondary">
              <tr>
                <th className="py-3 px-3">Student Name</th>
                <th className="py-3 px-3">Email</th>
                <th className="py-3 px-3">Joined Date</th>
                <th className="py-3 px-3">Enrolled Courses</th>
                <th className="py-3 px-3 text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.map((student) => {
                const totalEnrolled = student.courses.length;
                const completedCourses = student.courses.filter((c) => c.isCompleted).length;

                return (
                  <tr key={student._id} className="border-secondary">
                    <td className="py-3 px-3 fw-bold text-white">
                      {student.name}
                    </td>
                    <td className="py-3 px-3 text-secondary">
                      {student.email}
                    </td>
                    <td className="py-3 px-3 text-secondary small">
                      {new Date(student.joinedAt).toLocaleDateString(undefined, {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </td>
                    <td className="py-3 px-3">
                      {totalEnrolled === 0 ? (
                        <span className="text-secondary small">None</span>
                      ) : (
                        <div className="d-flex align-items-center gap-2">
                          <Badge bg="info" text="dark" pill>
                            {totalEnrolled} course{totalEnrolled !== 1 ? 's' : ''}
                          </Badge>
                          {completedCourses > 0 && (
                            <Badge bg="success" pill>
                              {completedCourses} completed
                            </Badge>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-end">
                      <Button
                        variant="outline-warning"
                        size="sm"
                        className="fw-semibold px-3"
                        onClick={() => openAuditModal(student)}
                      >
                        👤 Audit Details
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
      )}

      {/* Student Audit Detail Modal */}
      <Modal
        show={Boolean(selectedStudent)}
        onHide={closeAuditModal}
        size="lg"
        centered
        data-bs-theme="dark"
      >
        <Modal.Header closeButton className="border-secondary bg-dark text-white">
          <Modal.Title className="fw-bold">
            👤 Student Progress Audit: <span className="text-warning">{selectedStudent?.name}</span>
          </Modal.Title>
        </Modal.Header>

        <Modal.Body className="bg-dark text-light p-4">
          {auditError && (
            <Alert variant="danger" onClose={() => setAuditError('')} dismissible className="mb-3">
              {auditError}
            </Alert>
          )}

          {auditLoading ? (
            <div className="py-5 text-center">
              <Spinner animation="border" variant="warning" className="mb-2" />
              <p className="text-secondary small mb-0">Retrieving student curricula & proctoring logs...</p>
            </div>
          ) : !auditData || auditData.enrollments.length === 0 ? (
            <div className="py-4 text-center">
              <p className="text-secondary mb-0">This student has not enrolled in any courses yet.</p>
            </div>
          ) : (
            <div className="d-flex flex-column gap-4">
              {auditData.enrollments.map((enr) => (
                <Card key={enr.courseId} className="bg-black border border-secondary shadow-sm">
                  <Card.Header className="bg-dark border-secondary d-flex align-items-center justify-content-between py-3">
                    <div>
                      <h5 className="fw-bold text-white mb-0">{enr.courseTitle}</h5>
                      {enr.isArchived && <Badge bg="secondary" className="mt-1">Course Archived</Badge>}
                    </div>
                    {enr.completedAt && enr.lectures.length > 0 && enr.lectures.every((l) => l.completed) ? (
                      <Badge bg="success" pill className="px-3 py-2">
                        🎉 Course Completed
                      </Badge>
                    ) : (
                      <Badge bg="warning" text="dark" pill className="px-3 py-2">
                        In Progress
                      </Badge>
                    )}
                  </Card.Header>

                  <Card.Body className="p-3">
                    <div className="d-flex flex-column gap-3">
                      {enr.lectures.map((lec, idx) => {
                        const isActionLoading = actionLoadingId === `${enr.courseId}_${lec.lectureId}`;

                        return (
                          <div
                            key={lec.lectureId}
                            className="p-3 rounded border border-secondary d-flex flex-column gap-2"
                            style={{ background: 'rgba(255,255,255,0.02)' }}
                          >
                            <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
                              <span className="fw-semibold text-white">
                                {idx + 1}. {lec.title}
                              </span>
                              <div className="d-flex align-items-center gap-2">
                                {lec.completed ? (
                                  <Badge bg="success">Passed & Completed</Badge>
                                ) : lec.videoWatched ? (
                                  <Badge bg="info" text="dark">Watched (Quiz Pending)</Badge>
                                ) : (
                                  <Badge bg="secondary">Unwatched</Badge>
                                )}
                              </div>
                            </div>

                            <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 pt-2 border-top border-secondary">
                              <div className="small text-secondary">
                                Quiz Score:{' '}
                                <strong className={lec.quizPassed ? 'text-success' : 'text-warning'}>
                                  {lec.quizScore} / {lec.totalScore}
                                </strong>
                              </div>

                              <div className="d-flex align-items-center gap-2">
                                <Button
                                  variant="outline-warning"
                                  size="sm"
                                  className="fw-semibold py-1 px-2"
                                  style={{ fontSize: '0.78rem' }}
                                  disabled={isActionLoading}
                                  onClick={() => handleResetQuiz(enr.courseId, lec.lectureId)}
                                >
                                  {isActionLoading ? (
                                    <Spinner animation="border" size="sm" />
                                  ) : (
                                    '🔄 Reset Quiz (Requires Rewatch)'
                                  )}
                                </Button>

                                {!lec.completed && (
                                  <Button
                                    variant="outline-success"
                                    size="sm"
                                    className="fw-semibold py-1 px-2"
                                    style={{ fontSize: '0.78rem' }}
                                    disabled={isActionLoading}
                                    onClick={() => handleManualPass(enr.courseId, lec.lectureId)}
                                  >
                                    {isActionLoading ? (
                                      <Spinner animation="border" size="sm" />
                                    ) : (
                                      '🔓 Mark Passed'
                                    )}
                                  </Button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </Card.Body>
                </Card>
              ))}
            </div>
          )}
        </Modal.Body>

        <Modal.Footer className="border-secondary bg-dark">
          <Button variant="secondary" onClick={closeAuditModal}>
            Close
          </Button>
        </Modal.Footer>
      </Modal>
    </Container>
  );
}

export default AdminStudents;

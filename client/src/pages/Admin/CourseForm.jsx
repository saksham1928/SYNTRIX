import { useState, useEffect } from 'react';
import {
  Container, Card, Form, Button, Alert, Spinner,
  Row, Col, Badge,
} from 'react-bootstrap';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const API_BASE = 'http://localhost:5000';
const TOKEN_KEY = 'stryx_token';

const EMPTY_QUESTION = () => ({
  questionText: '',
  options: ['', ''],
  correctOptionIndex: 0,
});

const EMPTY_LECTURE = () => ({
  title: '',
  videoUrl: '',
  questions: [EMPTY_QUESTION()],
});

function CourseForm() {
  const { id } = useParams(); // If id is present -> Edit mode; otherwise -> Create mode
  const isEditMode = Boolean(id);

  const { logout } = useAuth();
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [lectures, setLectures] = useState([EMPTY_LECTURE()]);
  const [initialLoading, setInitialLoading] = useState(isEditMode);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [isDirty, setIsDirty] = useState(false);

  // Load existing course data if in edit mode
  useEffect(() => {
    let isMounted = true;

    if (isEditMode) {
      setInitialLoading(true);
      const fetchCourse = async () => {
        try {
          const token = localStorage.getItem(TOKEN_KEY);
          const res = await fetch(`${API_BASE}/api/courses/${id}`, {
            headers: { Authorization: `Bearer ${token}` },
          });

          if (res.status === 401) { logout(); navigate('/login'); return; }
          if (!res.ok) throw new Error('Could not load course.');

          const data = await res.json();
          if (!isMounted) return;

          setTitle(data.title || '');
          setDescription(data.description || '');
          if (Array.isArray(data.lectures) && data.lectures.length > 0) {
            const mappedLectures = data.lectures.map((lec) => ({
              ...lec,
              questions: (lec.questions || []).map((q) => ({
                ...q,
                correctOptionIndex: typeof q.correctOptionIndex === 'number' ? q.correctOptionIndex : 0,
              })),
            }));
            setLectures(mappedLectures);
          }
        } catch (err) {
          if (isMounted) setError(err.message || 'Error loading course data.');
        } finally {
          if (isMounted) setInitialLoading(false);
        }
      };
      fetchCourse();
    } else {
      // Purge state back to blank when on /new (prevents state leakage)
      setTitle('');
      setDescription('');
      setLectures([EMPTY_LECTURE()]);
      setInitialLoading(false);
      setIsDirty(false);
    }

    return () => { isMounted = false; };
  }, [id, isEditMode, logout, navigate]);

  // Warn on accidental tab close when form is dirty
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isDirty) { e.preventDefault(); e.returnValue = ''; }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // Form helper methods
  const addLecture = () => {
    setLectures((prev) => [...prev, EMPTY_LECTURE()]);
    setIsDirty(true);
  };

  const removeLecture = (idx) => {
    const targetLec = lectures[idx];
    if (targetLec._id) {
      const confirmed = window.confirm(
        '⚠️ Removing an existing lecture will permanently delete it from student curricula upon saving. Are you sure?'
      );
      if (!confirmed) return;
    }
    setLectures((prev) => prev.filter((_, i) => i !== idx));
    setIsDirty(true);
  };

  const updateLecture = (idx, field, value) => {
    setLectures((prev) => prev.map((lec, i) => (i === idx ? { ...lec, [field]: value } : lec)));
    setIsDirty(true);
    setFieldErrors((prev) => { const next = { ...prev }; delete next[`lec_${idx}_${field}`]; return next; });
  };

  const addQuestion = (lectureIdx) => {
    setLectures((prev) =>
      prev.map((lec, i) => (i === lectureIdx ? { ...lec, questions: [...lec.questions, EMPTY_QUESTION()] } : lec))
    );
    setIsDirty(true);
  };

  const removeQuestion = (lectureIdx, questionIdx) => {
    setLectures((prev) =>
      prev.map((lec, i) =>
        i === lectureIdx ? { ...lec, questions: lec.questions.filter((_, qi) => qi !== questionIdx) } : lec
      )
    );
    setIsDirty(true);
  };

  const updateQuestionText = (lectureIdx, questionIdx, text) => {
    setLectures((prev) =>
      prev.map((lec, i) =>
        i === lectureIdx
          ? {
              ...lec,
              questions: lec.questions.map((q, qi) => (qi === questionIdx ? { ...q, questionText: text } : q)),
            }
          : lec
      )
    );
    setIsDirty(true);
  };

  const addOption = (lectureIdx, questionIdx) => {
    setLectures((prev) =>
      prev.map((lec, i) => {
        if (i !== lectureIdx) return lec;
        return {
          ...lec,
          questions: lec.questions.map((q, qi) => (qi === questionIdx && q.options.length < 4 ? { ...q, options: [...q.options, ''] } : q)),
        };
      })
    );
    setIsDirty(true);
  };

  const removeOption = (lectureIdx, questionIdx, optionIdx) => {
    setLectures((prev) =>
      prev.map((lec, i) => {
        if (i !== lectureIdx) return lec;
        return {
          ...lec,
          questions: lec.questions.map((q, qi) => {
            if (qi !== questionIdx || q.options.length <= 2) return q;
            const newOptions = q.options.filter((_, oi) => oi !== optionIdx);
            let newCorrect = q.correctOptionIndex;
            if (optionIdx === q.correctOptionIndex) newCorrect = 0;
            else if (optionIdx < q.correctOptionIndex) newCorrect = q.correctOptionIndex - 1;
            return { ...q, options: newOptions, correctOptionIndex: newCorrect };
          }),
        };
      })
    );
    setIsDirty(true);
  };

  const updateOptionText = (lectureIdx, questionIdx, optionIdx, text) => {
    setLectures((prev) =>
      prev.map((lec, i) =>
        i === lectureIdx
          ? {
              ...lec,
              questions: lec.questions.map((q, qi) =>
                qi === questionIdx ? { ...q, options: q.options.map((opt, oi) => (oi === optionIdx ? text : opt)) } : q
              ),
            }
          : lec
      )
    );
    setIsDirty(true);
  };

  const setCorrectOption = (lectureIdx, questionIdx, optionIdx) => {
    setLectures((prev) =>
      prev.map((lec, i) =>
        i === lectureIdx
          ? { ...lec, questions: lec.questions.map((q, qi) => (qi === questionIdx ? { ...q, correctOptionIndex: optionIdx } : q)) }
          : lec
      )
    );
    setIsDirty(true);
  };

  const validate = () => {
    const errs = {};
    if (!title.trim()) errs.title = 'Course title is required.';
    if (!description.trim()) errs.description = 'Course description is required.';
    if (lectures.length === 0) errs.lectures = 'Add at least one lecture.';

    lectures.forEach((lec, idx) => {
      if (!lec.title.trim()) errs[`lec_${idx}_title`] = 'Lecture title required.';
      if (!lec.videoUrl.trim()) errs[`lec_${idx}_videoUrl`] = 'YouTube link/ID required.';
      if (!lec.questions || lec.questions.length < 1) errs[`lec_${idx}_questions`] = 'At least one question required.';

      (lec.questions || []).forEach((q, qIdx) => {
        if (!q.questionText.trim()) errs[`lec_${idx}_q_${qIdx}_text`] = 'Question text required.';
        if (q.options.length < 2 || q.options.length > 4) errs[`lec_${idx}_q_${qIdx}_options`] = 'Must have 2–4 options.';
        q.options.forEach((opt, optIdx) => {
          if (!opt.trim()) errs[`lec_${idx}_q_${qIdx}_opt_${optIdx}`] = 'Option cannot be empty.';
        });
        if (
          typeof q.correctOptionIndex !== 'number' ||
          q.correctOptionIndex < 0 ||
          q.correctOptionIndex >= q.options.length
        ) {
          errs[`lec_${idx}_q_${qIdx}_correct`] = 'Select a correct option.';
        }
      });
    });

    return errs;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return; // Prevent double-submit

    setSuccess('');
    setError('');

    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});
    setLoading(true);

    const payload = {
      title: title.trim(),
      description: description.trim(),
      lectures: lectures.map((lec, idx) => {
        const item = {
          title: lec.title.trim(),
          videoUrl: lec.videoUrl.trim(),
          order: idx,
          questions: lec.questions.map((q) => {
            const qItem = {
              questionText: q.questionText.trim(),
              options: q.options.map((opt) => opt.trim()),
              correctOptionIndex: typeof q.correctOptionIndex === 'number' ? q.correctOptionIndex : 0,
            };
            if (q._id) qItem._id = q._id; // Preserve question _id
            return qItem;
          }),
        };
        if (lec._id) item._id = lec._id; // Preserve lecture _id
        return item;
      }),
    };

    try {
      const token = localStorage.getItem(TOKEN_KEY);
      const url = isEditMode ? `${API_BASE}/api/courses/${id}` : `${API_BASE}/api/courses`;
      const method = isEditMode ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      // Session expiration backup recovery
      if (res.status === 401) {
        sessionStorage.setItem('syntrix_course_backup', JSON.stringify(payload));
        setError('Your session expired. Your inputs have been backed up. Please log in in another tab, then click submit again.');
        return;
      }

      const data = await res.json();
      if (res.ok) {
        setIsDirty(false);
        setSuccess(isEditMode ? `✅ Course "${data.title}" updated successfully!` : `✅ Course "${data.title}" published with ${data.lectures.length} lecture(s)!`);
        if (!isEditMode) {
          setTitle('');
          setDescription('');
          setLectures([EMPTY_LECTURE()]);
        }
      } else {
        setError(data.message || 'Failed to save course.');
      }
    } catch {
      setError('Network connection lost. Edits were not lost. Check connection and click save again.');
    } finally {
      setLoading(false);
    }
  };

  if (initialLoading) {
    return (
      <Container className="py-5 text-center">
        <Spinner animation="border" variant="warning" className="mb-3" />
        <p className="text-secondary fw-semibold">Loading course data for editing...</p>
      </Container>
    );
  }

  return (
    <Container className="py-4" style={{ maxWidth: '860px' }}>
      <div className="d-flex align-items-center justify-content-between mb-4">
        <div className="d-flex align-items-center gap-3">
          <Button variant="outline-secondary" size="sm" onClick={() => navigate('/admin/courses')} className="text-light">
            ← Back to Courses
          </Button>
          <h2 className="fw-bold text-warning mb-0">{isEditMode ? 'Edit Course' : 'Create Course'}</h2>
        </div>
        <Badge bg={isEditMode ? 'info' : 'warning'} text="dark" pill className="px-3 py-2">
          {isEditMode ? 'Editing Mode' : 'New Curriculum'}
        </Badge>
      </div>

      {success && (
        <Alert variant="success" className="d-flex align-items-center justify-content-between mb-4">
          <span>{success}</span>
          <Button variant="outline-success" size="sm" onClick={() => navigate('/admin/courses')} className="fw-bold ms-3">
            View in Courses List →
          </Button>
        </Alert>
      )}

      {error && <Alert variant="danger" onClose={() => setError('')} dismissible className="mb-4">{error}</Alert>}

      <Card className="bg-dark border border-secondary shadow-lg">
        <Card.Body className="p-4">
          <Form onSubmit={handleSubmit} noValidate>
            {/* Title */}
            <Form.Group className="mb-4" controlId="course-title">
              <Form.Label className="fw-semibold text-light">Course Title <span className="text-danger">*</span></Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. Machine Learning Fundamentals"
                className="bg-black text-white border-secondary"
                value={title}
                onChange={(e) => { setTitle(e.target.value); setIsDirty(true); }}
                isInvalid={!!fieldErrors.title}
              />
              <Form.Control.Feedback type="invalid">{fieldErrors.title}</Form.Control.Feedback>
            </Form.Group>

            {/* Description */}
            <Form.Group className="mb-4" controlId="course-desc">
              <Form.Label className="fw-semibold text-light">Description <span className="text-danger">*</span></Form.Label>
              <Form.Control
                as="textarea"
                rows={3}
                placeholder="Course summary..."
                className="bg-black text-white border-secondary"
                value={description}
                onChange={(e) => { setDescription(e.target.value); setIsDirty(true); }}
                isInvalid={!!fieldErrors.description}
              />
              <Form.Control.Feedback type="invalid">{fieldErrors.description}</Form.Control.Feedback>
            </Form.Group>

            {/* Lectures */}
            <div className="mb-3 d-flex align-items-center justify-content-between">
              <Form.Label className="fw-semibold text-light mb-0">
                Lectures <span className="text-danger">*</span>
                <span className="text-secondary ms-2 small">({lectures.length} added)</span>
              </Form.Label>
              <Button variant="outline-primary" size="sm" onClick={addLecture} className="fw-semibold">
                + Add Lecture
              </Button>
            </div>

            {fieldErrors.lectures && <div className="text-danger small mb-2">{fieldErrors.lectures}</div>}

            <div className="d-flex flex-column gap-4 mb-4">
              {lectures.map((lec, idx) => {
                const isExistingLec = Boolean(lec._id);

                return (
                  <Card key={lec._id || idx} className="bg-black border border-secondary" style={{ borderRadius: 8 }}>
                    <Card.Body className="p-3">
                      <div className="d-flex align-items-center justify-content-between mb-3">
                        <div className="d-flex align-items-center gap-2">
                          <span className="fw-semibold text-primary" style={{ fontSize: '0.85rem' }}>
                            LECTURE {idx + 1}
                          </span>
                          {isExistingLec && (
                            <Badge bg="secondary" style={{ fontSize: '0.65rem' }}>Saved Lecture</Badge>
                          )}
                        </div>

                        {lectures.length > 1 && (
                          <Button
                            variant="outline-danger"
                            size="sm"
                            onClick={() => removeLecture(idx)}
                            className="py-0 px-2"
                            style={{ fontSize: '0.75rem' }}
                          >
                            Remove
                          </Button>
                        )}
                      </div>

                      <Row className="g-2 mb-3">
                        <Col md={5}>
                          <Form.Group controlId={`lec-${idx}-title`}>
                            <Form.Label className="text-secondary small mb-1">Title</Form.Label>
                            <Form.Control
                              type="text"
                              placeholder="Lecture title"
                              className="bg-dark text-white border-secondary"
                              value={lec.title}
                              onChange={(e) => updateLecture(idx, 'title', e.target.value)}
                              isInvalid={!!fieldErrors[`lec_${idx}_title`]}
                            />
                            <Form.Control.Feedback type="invalid">{fieldErrors[`lec_${idx}_title`]}</Form.Control.Feedback>
                          </Form.Group>
                        </Col>
                        <Col md={7}>
                          <Form.Group controlId={`lec-${idx}-url`}>
                            <Form.Label className="text-secondary small mb-1">YouTube URL, Shorts, or Video ID</Form.Label>
                            <Form.Control
                              type="text"
                              placeholder="https://youtu.be/dQw4w9WgXcQ or dQw4w9WgXcQ"
                              className="bg-dark text-white border-secondary"
                              value={lec.videoUrl}
                              onChange={(e) => updateLecture(idx, 'videoUrl', e.target.value)}
                              isInvalid={!!fieldErrors[`lec_${idx}_videoUrl`]}
                            />
                            <Form.Control.Feedback type="invalid">{fieldErrors[`lec_${idx}_videoUrl`]}</Form.Control.Feedback>
                          </Form.Group>
                        </Col>
                      </Row>

                      {/* Quiz Section */}
                      <div className="border border-secondary rounded p-3" style={{ background: 'rgba(255,255,255,0.03)' }}>
                        <div className="d-flex align-items-center justify-content-between mb-3">
                          <span className="fw-semibold text-warning" style={{ fontSize: '0.8rem' }}>
                            LECTURE QUIZ QUESTIONS
                          </span>
                          <div className="d-flex align-items-center gap-2">
                            <Badge bg="secondary" pill>{lec.questions.length} question(s)</Badge>
                            {isExistingLec && (
                              <span className="text-secondary" style={{ fontSize: '0.7rem' }}>🔒 Count Locked</span>
                            )}
                          </div>
                        </div>

                        {fieldErrors[`lec_${idx}_questions`] && (
                          <div className="text-danger small mb-2">{fieldErrors[`lec_${idx}_questions`]}</div>
                        )}

                        <div className="d-flex flex-column gap-3">
                          {lec.questions.map((q, qIdx) => (
                            <div key={q._id || qIdx} className="border border-secondary rounded p-3" style={{ background: 'rgba(0,0,0,0.3)' }}>
                              <div className="d-flex align-items-center justify-content-between mb-2">
                                <Badge bg="primary" pill style={{ fontSize: '0.7rem' }}>Question {qIdx + 1}</Badge>
                                {!isExistingLec && (
                                  <Button
                                    variant="outline-danger"
                                    size="sm"
                                    onClick={() => removeQuestion(idx, qIdx)}
                                    disabled={lec.questions.length <= 1}
                                    className="py-0 px-2"
                                    style={{ fontSize: '0.7rem' }}
                                  >
                                    🗑 Remove Question
                                  </Button>
                                )}
                              </div>

                              <Form.Group className="mb-3" controlId={`lec-${idx}-q-${qIdx}-text`}>
                                <Form.Control
                                  type="text"
                                  placeholder="Question text..."
                                  className="bg-dark text-white border-secondary"
                                  value={q.questionText}
                                  onChange={(e) => updateQuestionText(idx, qIdx, e.target.value)}
                                  isInvalid={!!fieldErrors[`lec_${idx}_q_${qIdx}_text`]}
                                />
                                <Form.Control.Feedback type="invalid">{fieldErrors[`lec_${idx}_q_${qIdx}_text`]}</Form.Control.Feedback>
                              </Form.Group>

                              <div className="d-flex flex-column gap-2 mb-2">
                                {q.options.map((opt, optIdx) => (
                                  <div key={optIdx} className="d-flex align-items-center gap-2">
                                    <Form.Check
                                      type="radio"
                                      name={`correct_${idx}_${qIdx}`}
                                      id={`correct_${idx}_${qIdx}_${optIdx}`}
                                      checked={q.correctOptionIndex === optIdx}
                                      onChange={() => setCorrectOption(idx, qIdx, optIdx)}
                                      title="Mark correct option"
                                    />
                                    <span className="text-secondary fw-bold" style={{ minWidth: 20 }}>
                                      {String.fromCharCode(65 + optIdx)}.
                                    </span>
                                    <div className="flex-grow-1">
                                      <Form.Control
                                        type="text"
                                        placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                                        className="bg-dark text-white border-secondary"
                                        value={opt}
                                        onChange={(e) => updateOptionText(idx, qIdx, optIdx, e.target.value)}
                                        isInvalid={!!fieldErrors[`lec_${idx}_q_${qIdx}_opt_${optIdx}`]}
                                        style={{ fontSize: '0.88rem' }}
                                      />
                                    </div>
                                    {!isExistingLec && (
                                      <Button
                                        variant="link"
                                        className="text-danger p-0"
                                        onClick={() => removeOption(idx, qIdx, optIdx)}
                                        disabled={q.options.length <= 2}
                                      >
                                        ✕
                                      </Button>
                                    )}
                                  </div>
                                ))}
                              </div>

                              {!isExistingLec && (
                                <Button
                                  variant="outline-secondary"
                                  size="sm"
                                  onClick={() => addOption(idx, qIdx)}
                                  disabled={q.options.length >= 4}
                                  className="mt-1"
                                  style={{ fontSize: '0.75rem' }}
                                >
                                  + Add Option
                                </Button>
                              )}
                            </div>
                          ))}
                        </div>

                        {!isExistingLec && (
                          <Button
                            variant="outline-warning"
                            size="sm"
                            onClick={() => addQuestion(idx)}
                            className="mt-3 fw-semibold"
                            style={{ fontSize: '0.78rem' }}
                          >
                            + Add Question
                          </Button>
                        )}
                      </div>
                    </Card.Body>
                  </Card>
                );
              })}
            </div>

            <div className="d-flex justify-content-end">
              <Button variant="warning" type="submit" className="fw-bold px-5" disabled={loading} style={{ color: '#000' }}>
                {loading ? <Spinner animation="border" size="sm" /> : isEditMode ? 'Save Changes' : 'Create Course'}
              </Button>
            </div>
          </Form>
        </Card.Body>
      </Card>
    </Container>
  );
}

export default CourseForm;

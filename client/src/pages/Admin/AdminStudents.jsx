import { Container, Card, Badge } from 'react-bootstrap';

function AdminStudents() {
  return (
    <Container className="py-5 text-center" style={{ maxWidth: '720px' }}>
      <div className="d-flex align-items-center justify-content-center gap-3 mb-4">
        <h1 className="fw-bold text-warning mb-0">Student Management</h1>
        <Badge bg="secondary" pill className="px-3 py-2">
          Coming Soon
        </Badge>
      </div>

      <Card className="bg-dark border border-secondary shadow-sm p-4">
        <Card.Body>
          <div style={{ fontSize: '3rem' }} className="mb-3">
            👥
          </div>
          <h4 className="text-white fw-bold mb-2">Feature Under Construction</h4>
          <p className="text-secondary mb-0">
            Student enrollment tracking, proctoring attempt logs, and performance oversight
            will be available in an upcoming update.
          </p>
        </Card.Body>
      </Card>
    </Container>
  );
}

export default AdminStudents;

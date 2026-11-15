import { Outlet } from 'react-router-dom';
import { Container } from 'react-bootstrap';

function AdminLayout() {
  return (
    <Container fluid className="py-4 px-4" style={{ maxWidth: 1200 }}>
      <Outlet />
    </Container>
  );
}

export default AdminLayout;

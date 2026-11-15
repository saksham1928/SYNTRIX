import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from '../components/ProtectedRoute/ProtectedRoute';
import AdminRoute from '../components/AdminRoute/AdminRoute';
import StudentRoute from '../components/StudentRoute/StudentRoute';

// Lazy-loaded pages
const Dashboard = lazy(() => import('../pages/Dashboard/Dashboard'));
const Courses = lazy(() => import('../pages/Courses/Courses'));
const Analytics = lazy(() => import('../pages/Analytics/Analytics'));
const Profile = lazy(() => import('../pages/Profile/Profile'));
const Login = lazy(() => import('../pages/Auth/Login'));
const Register = lazy(() => import('../pages/Auth/Register'));

// Admin pages
const AdminLayout = lazy(() => import('../pages/Admin/AdminLayout'));
const AdminDashboard = lazy(() => import('../pages/Admin/AdminDashboard'));
const AdminCourses = lazy(() => import('../pages/Admin/AdminCourses'));
const CourseForm = lazy(() => import('../pages/Admin/CourseForm'));
const AdminStudents = lazy(() => import('../pages/Admin/AdminStudents'));
const AdminHeatmap = lazy(() => import('../pages/Admin/AdminHeatmap'));

function PageSpinner() {
  return (
    <div
      className="d-flex align-items-center justify-content-center"
      style={{ minHeight: '80vh' }}
    >
      <div className="text-center">
        <div className="spinner-border text-primary mb-3" style={{ width: '3rem', height: '3rem' }} role="status" />
        <p className="text-secondary fw-semibold">Loading...</p>
      </div>
    </div>
  );
}

function AppRoutes() {
  return (
    <Suspense fallback={<PageSpinner />}>
      <Routes>
        {/* Public Routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Student-only Protected Routes */}
        <Route path="/" element={
          <ProtectedRoute><StudentRoute><Dashboard /></StudentRoute></ProtectedRoute>
        } />
        <Route path="/courses" element={
          <ProtectedRoute><StudentRoute><Courses /></StudentRoute></ProtectedRoute>
        } />
        <Route path="/analytics" element={
          <ProtectedRoute><StudentRoute><Analytics /></StudentRoute></ProtectedRoute>
        } />
        <Route path="/profile" element={
          <ProtectedRoute><StudentRoute><Profile /></StudentRoute></ProtectedRoute>
        } />

        {/* Admin-only Nested Routes */}
        <Route path="/admin" element={
          <ProtectedRoute><AdminRoute><AdminLayout /></AdminRoute></ProtectedRoute>
        }>
          <Route index element={<AdminDashboard />} />
          <Route path="courses" element={<AdminCourses />} />
          <Route path="courses/new" element={<CourseForm />} />
          <Route path="courses/:id/edit" element={<CourseForm />} />
          <Route path="courses/:courseId/lectures/:lectureId/heatmap" element={<AdminHeatmap />} />
          <Route path="students" element={<AdminStudents />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>

        {/* Catch-all */}
        <Route
          path="*"
          element={
            <div className="text-center py-5">
              <h2>404 — Page Not Found</h2>
            </div>
          }
        />
      </Routes>
    </Suspense>
  );
}

export default AppRoutes;

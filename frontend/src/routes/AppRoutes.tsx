import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ProtectedRoute from '../components/ProtectedRoute';

import { MainLayout } from '../layouts/MainLayout';
import { DataSubmission } from '../pages/DataSubmission.tsx';
import { SubmissionList } from '../pages/SubmissionList';
import { SubmissionDetails } from '../pages/SubmissionDetails';
import { SubmissionView } from '../pages/SubmissionView';
import { DataManagement } from '../pages/DataManagement';
import { AuditLogs } from '../pages/AuditLogs';
import { ManageAccounts } from '../pages/ManageAccounts';
import Login from '../pages/Login';
import ForgotPassword from '../pages/ForgotPassword';
import ResetPassword from '../pages/ResetPassword';

const AppRoutes = () => {
    const { user, isLoading, requiresPasswordChange } = useAuth();
    const location = useLocation();

    const getTitle = () => {
        switch (location.pathname) {
            case '/':
            case '/submit':
                return 'Data Submission';
            case '/approve':
                return 'Submission Review';
            case '/data':
                return 'Data Management';
            case '/audit-logs':
                return 'Audit Logs';
            case '/settings':
                return 'Accounts & Roles';
            default:
                if (location.pathname.startsWith('/approve/')) {
                    return 'Submission Details';
                }
                if (location.pathname.startsWith('/view/')) {
                    return 'Submission View';
                }
                return 'Smart Waste Monitoring';
        }
    };

    if (isLoading) {
        return <div className="flex h-screen items-center justify-center">Loading Data...</div>;
    }

    // Force password change if required
    if (user && requiresPasswordChange && location.pathname !== '/reset-password') {
        return (
            <Routes>
                <Route path="*" element={<ResetPassword />} />
            </Routes>
        );
    }

    return (
        <Routes>
            {/* Public Routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Authenticated Layout Wrapper */}
            <Route element={<MainLayout headerTitle={getTitle()} />}>
                {/* ALL AUTHORIZED ROLES */}
                <Route element={<ProtectedRoute allowedRoles={['ptj', 'admin', 'super_admin']} />}>
                    <Route path="/" element={<DataSubmission />} />
                    <Route path="/submit" element={<DataSubmission />} />
                    <Route path="/view/:id" element={<SubmissionView />} />
                </Route>

                {/* ADMIN & SUPER ADMIN ONLY */}
                <Route element={<ProtectedRoute allowedRoles={['admin', 'super_admin']} />}>
                    <Route path="/approve" element={<SubmissionList />} />
                    <Route path="/approve/:id" element={<SubmissionDetails />} />
                    <Route path="/data" element={<DataManagement />} />
                    <Route path="/audit-logs" element={<AuditLogs />} />
                </Route>

                {/* SUPER ADMIN ONLY */}
                <Route element={<ProtectedRoute allowedRoles={['super_admin']} />}>
                    <Route path="/settings" element={<ManageAccounts />} />
                </Route>

                <Route path="/unauthorized" element={<div>You do not have permission to view this page.</div>} />
            </Route>

            {/* Catch-all Redirect */}
            <Route path="*" element={<Navigate to={user ? "/" : "/login"} replace />} />
        </Routes>
    );
};

export default AppRoutes;

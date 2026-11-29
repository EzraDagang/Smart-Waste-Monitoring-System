import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ProtectedRoute from '../components/ProtectedRoute';

import { MainLayout } from '../layouts/MainLayout';
import Dashboard from '../pages/Dashboard';
import PublicTransparency from '../pages/PublicTransparency';
import PublicDashboard from '../pages/PublicDashboard';
import { DataSubmission } from '../pages/DataSubmission.tsx';
import { SubmissionList } from '../pages/SubmissionList';
import { SubmissionDetails } from '../pages/SubmissionDetails';
import { SubmissionView } from '../pages/SubmissionView';
import DataManagement from '../pages/DataManagement';
import { AuditLogs } from '../pages/AuditLogs';
import { ManageAccounts } from '../pages/ManageAccounts';
import Login from '../pages/Login';
import ForgotPassword from '../pages/ForgotPassword';
import ResetPassword from '../pages/ResetPassword';
import KpiMonitoring from '../pages/KpiMonitoring.tsx';
import CollectionPoint from '../pages/CollectionPoint';
import CollectionPointPickup from '../pages/CollectionPointPickup';
import UpdateCollectionLevel from '../pages/UpdateCollectionLevel';

const AppRoutes = () => {
    const { user, role, isLoading, requiresPasswordChange } = useAuth();
    const location = useLocation();

    const getTitle = () => {
        switch (location.pathname) {
            case '/':
                return role === 'ptj' ? 'Data Submission' : 'Dashboard';
            case '/submit':
                return 'Data Submission';
            case '/approve':
                return 'Submission Review';
            case '/data':
                return 'Data Management';
            case '/kpi':
                return 'KPI Monitoring';
            case '/collection':
                return 'Collection Points';
            case '/collection/pickup':
                return 'Collection Point Pickup';
            case '/collection/update':
                return 'Update Collection Point';
            case '/transparency':
                return 'Public Transparency';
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
            <Route path="/public-dashboard" element={<PublicDashboard />} />

            {/* Authenticated Layout Wrapper */}
            <Route element={<MainLayout headerTitle={getTitle()} />}>
                
                {/* DASHBOARD ACCESS */}
                <Route element={<ProtectedRoute requiredPermission="Dashboard" />}>
                    <Route path="/" element={<Dashboard />} />
                </Route>

                {/* DATA SUBMISSION ACCESS */}
                <Route element={<ProtectedRoute requiredPermission="Data Submission" />}>
                    <Route path="/submit" element={<DataSubmission />} />
                    <Route path="/view/:id" element={<SubmissionView />} />
                    <Route path="/view/batch/:batchId" element={<SubmissionView />} />
                    {/* If PTJ lands on root, send to submit */}
                    {role === 'ptj' && <Route path="/" element={<Navigate to="/submit" replace />} />}
                </Route>

                {/* SUBMISSION REVIEW ACCESS */}
                <Route element={<ProtectedRoute requiredPermission="Submission Review" />}>
                    <Route path="/approve" element={<SubmissionList />} />
                    <Route path="/approve/:id" element={<SubmissionDetails />} />
                    <Route path="/approve/batch/:batchId" element={<SubmissionDetails />} />
                </Route>

                {/* DATA MANAGEMENT ACCESS */}
                <Route element={<ProtectedRoute requiredPermission="Dashboard" />}>
                    <Route path="/kpi" element={role === 'admin' || role === 'super_admin' ? <KpiMonitoring /> : <Navigate to="/unauthorized" replace />} />
                </Route>

                <Route element={<ProtectedRoute requiredPermission="Data Management" />}>
                    <Route path="/data" element={<DataManagement />} />
                </Route>

                {/* Collection pages use explicit roles because no Collection permission exists yet. */}
                <Route path="/collection" element={!user ? <Navigate to="/login" replace /> : role === 'super_admin' ? <CollectionPoint /> : <Navigate to="/unauthorized" replace />} />
                <Route path="/collection/pickup" element={!user ? <Navigate to="/login" replace /> : ['super_admin', 'truck_driver'].includes(role ?? '') ? <CollectionPointPickup /> : <Navigate to="/unauthorized" replace />} />
                <Route path="/collection/update" element={!user ? <Navigate to="/login" replace /> : ['ptj', 'admin', 'super_admin'].includes(role ?? '') ? <UpdateCollectionLevel /> : <Navigate to="/unauthorized" replace />} />

                {/* AUDIT LOGS ACCESS */}
                <Route element={<ProtectedRoute requiredPermission="Audit Logs" />}>
                    <Route path="/audit-logs" element={<AuditLogs />} />
                </Route>

                {/* PUBLIC TRANSPARENCY ACCESS */}
                <Route element={<ProtectedRoute requiredPermission="Public Transparency" />}>
                    <Route path="/transparency" element={<PublicTransparency />} />
                </Route>

                {/* ACCOUNTS & ROLES ACCESS */}
                <Route element={<ProtectedRoute requiredPermission="Accounts & Roles" />}>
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

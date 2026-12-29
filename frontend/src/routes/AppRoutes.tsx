import { lazy, Suspense } from 'react';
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
import { AuditLogs } from '../pages/AuditLogs';
import { ManageAccounts } from '../pages/ManageAccounts';
import Reports from '../pages/Reports';
import Login from '../pages/Login';
import ForgotPassword from '../pages/ForgotPassword';
import ResetPassword from '../pages/ResetPassword';
import DataManagement from "../pages/DataManagement.tsx";
import KpiMonitoring from '../pages/KpiMonitoring';
import CollectionPoint from '../pages/CollectionPoint';
import CollectionPointPickup from '../pages/CollectionPointPickup';
import UpdateCollectionLevel from '../pages/UpdateCollectionLevel';
import { getNavigationItems } from '../constants/navigation';
import { isAssistantStaff, PERMISSIONS } from '../constants/permissions';

const AiAssistant = lazy(() => import('../pages/AiAssistant'));

const AppRoutes = () => {
    const { user, role, permissions, isLoading, requiresPasswordChange } = useAuth();
    const location = useLocation();

    const getTitle = () => {
        switch (location.pathname) {
            case '/':
                return 'Dashboard';
            case '/submit':
                return 'Data Submission';
            case '/approve':
                return 'Submission Review';
            case '/reports':
                return 'Reports';
            case '/assistant':
                return 'AI Assistant';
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

                {user && role && !permissions.includes(PERMISSIONS.DASHBOARD) ? (
                    <Route path="/" element={<Navigate to={getNavigationItems(role, permissions)[0]?.path ?? '/unauthorized'} replace />} />
                ) : (
                    <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.DASHBOARD} />}>
                        <Route path="/" element={<Dashboard key={user?.id} />} />
                    </Route>
                )}

                <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.AI_ASSISTANT} />}>
                    <Route path="/assistant" element={isAssistantStaff(role)
                        ? <Suspense fallback={<p role="status">Loading assistant…</p>}><AiAssistant key={user?.id} /></Suspense>
                        : <Navigate to="/unauthorized" replace />} />
                </Route>

                {/* DATA SUBMISSION ACCESS */}
                <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.DATA_SUBMISSION} />}>
                    <Route path="/submit" element={<DataSubmission />} />
                    <Route path="/view/:id" element={<SubmissionView />} />
                    <Route path="/view/batch/:batchId" element={<SubmissionView />} />
                </Route>

                {/* SUBMISSION REVIEW ACCESS */}
                <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.SUBMISSION_REVIEW} />}>
                    <Route path="/approve" element={<SubmissionList />} />
                    <Route path="/approve/:id" element={<SubmissionDetails />} />
                    <Route path="/approve/batch/:batchId" element={<SubmissionDetails />} />
                </Route>

                <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.REPORTS} />}>
                    <Route path="/reports" element={<Reports key={user?.id} />} />
                </Route>
                {/* DATA MANAGEMENT ACCESS */}
                <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.DATA_MANAGEMENT} />}>
                    <Route path="/data" element={<DataManagement />} />
                </Route>

                {/* AUDIT LOGS ACCESS */}
                <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.AUDIT_LOGS} />}>
                    <Route path="/audit-logs" element={<AuditLogs />} />
                </Route>

                {/* PUBLIC TRANSPARENCY ACCESS */}
                <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.PUBLIC_TRANSPARENCY} />}>
                    <Route path="/transparency" element={<PublicTransparency key={user?.id} />} />
                </Route>

                {/* ACCOUNTS & ROLES ACCESS */}
                <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.ACCOUNTS_AND_ROLES} />}>
                    <Route path="/settings" element={<ManageAccounts key={user?.id} />} />
                </Route>

                <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.KPI_MONITORING} />}>
                    <Route path="/kpi" element={<KpiMonitoring />} />
                </Route>

                <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.COLLECTION_POINT_MANAGEMENT} />}>
                    <Route path="/collection" element={<CollectionPoint />} />
                </Route>

                <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.COLLECTION_POINT_PICKUP} />}>
                    <Route path="/collection/pickup" element={<CollectionPointPickup />} />
                </Route>

                <Route element={<ProtectedRoute requiredPermission={PERMISSIONS.UPDATE_COLLECTION_POINT} />}>
                    <Route path="/collection/update" element={<UpdateCollectionLevel />} />
                </Route>

                <Route path="/unauthorized" element={<div>You do not have permission to view this page.</div>} />
            </Route>

            {/* Catch-all Redirect */}
            <Route path="*" element={<Navigate to={user ? "/" : "/login"} replace />} />
        </Routes>
    );
};

export default AppRoutes;

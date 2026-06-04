import { Routes, Route, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ProtectedRoute from '../components/ProtectedRoute';

import { MainLayout } from '../layouts/MainLayout';
import { SubmitData } from '../pages/SubmitData';
import { SubmissionList } from '../pages/SubmissionList';
import { SubmissionDetails } from '../pages/SubmissionDetails';
import { DataManagement } from '../pages/DataManagement';
import Login from '../pages/Login';
import { Header } from '../components/Header';

const AppRoutes = () => {
    const { isLoading } = useAuth();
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
            default:
                if (location.pathname.startsWith('/approve/')) {
                    return 'Submission Details';
                }
                return 'Smart Waste Monitoring';
        }
    };

    if (isLoading) {
        return <div className="flex h-screen items-center justify-center">Loading Data...</div>;
    }

    return (
        <Routes>
            {/* Public Routes */}
            <Route path="/login" element={<Login />} />

            {/* Authenticated Layout Wrapper */}
            <Route element={<MainLayout headerTitle={getTitle()} />}>
                {/* ALL AUTHORIZED ROLES */}
                <Route element={<ProtectedRoute allowedRoles={['ptj', 'admin', 'super_admin']} />}>
                    <Route path="/" element={<SubmitData />} />
                    <Route path="/submit" element={<SubmitData />} />
                </Route>

                {/* ADMIN & SUPER ADMIN ONLY */}
                <Route element={<ProtectedRoute allowedRoles={['admin', 'super_admin']} />}>
                    <Route path="/approve" element={<SubmissionList />} />
                    <Route path="/approve/:id" element={<SubmissionDetails />} />
                    <Route path="/data" element={<DataManagement />} />
                </Route>

                <Route path="/unauthorized" element={<div>You do not have permission to view this page.</div>} />
            </Route>

            {/* Catch-all Redirect or 404 (Optional) */}
            <Route path="*" element={<Login />} />
        </Routes>
    );
};

export default AppRoutes;

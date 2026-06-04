import { Routes, Route } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ProtectedRoute from '../components/ProtectedRoute';

import { MainLayout } from '../layouts/MainLayout';
import { SubmitData } from '../pages/SubmitData';
import { ApproveDataList } from '../pages/ApproveDataList';
import { SubmissionDetails } from '../pages/SubmissionDetails';
import Login from '../pages/Login';

const AppRoutes = () => {
    const { isLoading } = useAuth();

    if (isLoading) {
        return <div className="flex h-screen items-center justify-center">Loading Data...</div>;
    }

    return (
        <Routes>
            {/* Public Routes */}
            <Route path="/login" element={<Login />} />

            {/* Authenticated Layout Wrapper */}
            <Route element={<MainLayout />}>
                {/* ALL AUTHORIZED ROLES */}
                <Route element={<ProtectedRoute allowedRoles={['ptj', 'admin', 'super_admin']} />}>
                    <Route path="/" element={<SubmitData />} />
                    <Route path="/submit" element={<SubmitData />} />
                </Route>

                {/* ADMIN & SUPER ADMIN ONLY */}
                <Route element={<ProtectedRoute allowedRoles={['admin', 'super_admin']} />}>
                    <Route path="/approve" element={<ApproveDataList />} />
                    <Route path="/approve/:id" element={<SubmissionDetails />} />
                </Route>

                <Route path="/unauthorized" element={<div>You do not have permission to view this page.</div>} />
            </Route>

            {/* Catch-all Redirect or 404 (Optional) */}
            <Route path="*" element={<Login />} />
        </Routes>
    );
};

export default AppRoutes;

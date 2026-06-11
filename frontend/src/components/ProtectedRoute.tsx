import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

interface ProtectedRouteProps {
    requiredPermission: string;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ requiredPermission }) => {
    const { user, role, permissions, requiresPasswordChange, isLoading } = useAuth();

    // 1. Show a loading state while Supabase verifies the session
    if (isLoading) {
        return <div className="flex justify-center items-center h-screen">Loading system...</div>;
    }

    // 2. If no user is logged in, kick them back to the login page
    if (!user || !role) {
        return <Navigate to="/login" replace />;
    }

    // 3. Force password change if required
    if (requiresPasswordChange) {
        return <Navigate to="/reset-password" replace />;
    }

    // 4. Dynamic Permission Check
    // If the required permission is not in the user's permission list, block them
    if (!permissions.includes(requiredPermission)) {
        return <Navigate to="/unauthorized" replace />;
    }

    // 5. They pass all checks! Render the page they requested.
    return <Outlet />;
};

export default ProtectedRoute;
import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

interface ProtectedRouteProps {
    allowedRoles: string[];
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ allowedRoles }) => {
    const { user, role, requiresPasswordChange, isLoading } = useAuth();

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

    // 4. If they are logged in but don't have the right role, block them
    if (!allowedRoles.includes(role)) {
        return <Navigate to="/unauthorized" replace />;
    }

    // 5. They pass all checks! Render the page they requested.
    return <Outlet />;
};

export default ProtectedRoute;
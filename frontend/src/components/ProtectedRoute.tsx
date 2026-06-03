// src/components/ProtectedRoute.tsx
import React from 'react';
import {Navigate, Outlet} from 'react-router-dom';

interface ProtectedRouteProps {
    userRole: string | null;
    allowedRoles: string[];
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({userRole, allowedRoles}) => {
    // If they aren't logged in, send them to the login page
    if (!userRole) {
        return <Navigate to="/login" replace/>;
    }

    // If their role is not in the allowed list, send them to an unauthorized page
    if (!allowedRoles.includes(userRole)) {
        return <Navigate to="/unauthorized" replace/>;
    }

    // If they pass the checks, render the requested page (the Outlet)
    return <Outlet/>;
};

export default ProtectedRoute;
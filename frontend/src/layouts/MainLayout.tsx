import React from 'react';
import { Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Sidebar } from '../components/AppSidebar';
import { Header } from '../components/Header';

interface MainLayoutProps {
    headerTitle: string;
}

export const MainLayout: React.FC<MainLayoutProps> = ({ headerTitle }) => {
    const { user, isLoading } = useAuth();

    if (isLoading) {
        return <div className="flex h-screen items-center justify-center">Loading Data...</div>;
    }

    return (
        <div style={{ display: 'flex', minHeight: '100vh' }}>
            {/* Sidebar only renders if a user is logged in */}
            {user && <Sidebar />}

            <main style={{ flex: 1, padding: '40px', minWidth: 0 }}>
                <Header title={headerTitle} />
                <Outlet />
            </main>
        </div>
    );
};

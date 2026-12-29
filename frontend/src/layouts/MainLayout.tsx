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
        <div className="app-shell">
            {/* Sidebar only renders if a user is logged in */}
            {user && <Sidebar />}

            <main className="app-main">
                {headerTitle && <div className="app-header-wrap layout-heading">
                    <Header title={headerTitle} />
                </div>}
                <div className="app-content layout-page">
                    <Outlet />
                </div>
            </main>
        </div>
    );
};

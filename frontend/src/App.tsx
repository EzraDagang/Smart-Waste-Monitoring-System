import { Routes, Route, useLocation } from 'react-router-dom';
import { Sidebar } from './components/AppSidebar';
import { SubmitData } from './components/SubmitData';

import ProtectedRoute from './components/ProtectedRoute';
import {Header} from "./components/Header.tsx";
import {SubmissionList} from "./components/submission/SubmissionList.tsx";
import {DataManagement} from "./components/data-management/DataManagement.tsx";
import {SubmissionDetails} from "./components/submission/SubmissionDetails.tsx"; // Import the wrapper

export default function App() {
    const location = useLocation();

    const currentUserRole: string | null = 'super_admin'; // Dummy state: 'ptj', 'admin', 'super_admin', or null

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

    return (
        <div style={{ display: 'flex' }}>
            {/* Optional Note: If you want to hide the Sidebar entirely for unauthenticated users,
                you can conditionally render it here: {currentUserRole && <Sidebar />}
            */}
            <Sidebar />
            <main style={{ flex: 1, padding: '40px' , minWidth: 0}}>
                <Header title={getTitle()} />
                <Routes>
                    {/* PUBLIC / SHARED AUTHENTICATED ROUTES */}
                    {/* Assuming all logged-in roles ('ptj', 'admin', 'super_admin') can access the submission forms */}
                    <Route element={<ProtectedRoute userRole={currentUserRole} allowedRoles={['ptj', 'admin', 'super_admin']} />}>
                        <Route path="/" element={<SubmitData />} />
                        <Route path="/submit" element={<SubmitData />} />
                    </Route>

                    {/* ELEVATED PRIVILEGE ROUTES (Admin & Super Admin only) */}
                    <Route element={<ProtectedRoute userRole={currentUserRole} allowedRoles={['admin', 'super_admin']} />}>
                        <Route path="/approve" element={<SubmissionList />} />
                        <Route path="/approve/:id" element={<SubmissionDetails />} />
                    </Route>

                    {/* FALLBACK / UNAUTHORIZED ROUTES */}
                    <Route path="/unauthorized  " element={<div>You do not have permission to view this page.</div>} />
                    <Route path="/login" element={<div>Please log in through your organizational portal.</div>} />
                    <Route path="/" element={<SubmitData />} />
                    <Route path="/submit" element={<SubmitData />} />
                    <Route path="/approve" element={<SubmissionList />} />
                    <Route path="/approve/:id" element={<SubmissionDetails />} />
                    <Route path="/data" element={<DataManagement />} />
                </Routes>
            </main>
        </div>
    );
}
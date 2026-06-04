import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Sidebar } from './components/AppSidebar';
import { SubmitData } from './components/SubmitData';
import { ApproveDataList } from './components/ApproveDataList';
import { SubmissionDetails } from './components/SubmissionDetails';
import ProtectedRoute from './components/ProtectedRoute'; // Import the wrapper

export default function App() {
    // In a production app, this state would come from an Auth Context,
    // Zustand, or your Supabase Session listener upon a successful login.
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
            <Sidebar />
            <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <Header title={getTitle()} />
                <div style={{ padding: '0 40px 40px' }}>
        <BrowserRouter>
            <div style={{ display: 'flex' }}>
                {/* Optional Note: If you want to hide the Sidebar entirely for unauthenticated users,
                  you can conditionally render it here: {currentUserRole && <Sidebar />}
                */}
                <Sidebar />
                <main style={{ flex: 1, padding: '40px' }}>
                    <Routes>
                        {/* PUBLIC / SHARED AUTHENTICATED ROUTES */}
                        {/* Assuming all logged-in roles ('ptj', 'admin', 'super_admin') can access the submission forms */}
                        <Route element={<ProtectedRoute userRole={currentUserRole} allowedRoles={['ptj', 'admin', 'super_admin']} />}>
                            <Route path="/" element={<SubmitData />} />
                            <Route path="/submit" element={<SubmitData />} />
                        </Route>

                        {/* ELEVATED PRIVILEGE ROUTES (Admin & Super Admin only) */}
                        <Route element={<ProtectedRoute userRole={currentUserRole} allowedRoles={['admin', 'super_admin']} />}>
                            <Route path="/approve" element={<ApproveDataList />} />
                            <Route path="/approve/:id" element={<SubmissionDetails />} />
                        </Route>

                        {/* FALLBACK / UNAUTHORIZED ROUTES */}
                        <Route path="/unauthorized" element={<div>You do not have permission to view this page.</div>} />
                        <Route path="/login" element={<div>Please log in through your organizational portal.</div>} />
                        <Route path="/" element={<SubmitData />} />
                        <Route path="/submit" element={<SubmitData />} />
                        <Route path="/approve" element={<SubmissionList />} />
                        <Route path="/approve/:id" element={<SubmissionDetails />} />
                        <Route path="/data" element={<DataManagement />} />
                    </Routes>
                </main>
            </div>
        </BrowserRouter>
    );
}
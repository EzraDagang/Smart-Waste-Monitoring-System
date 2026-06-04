import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { Sidebar } from './components/AppSidebar';
import { Header } from './components/Header';
import { SubmitData } from './components/submission/SubmitData.tsx';
import { SubmissionList } from './components/submission/SubmissionList.tsx';
import { SubmissionDetails } from './components/submission/SubmissionDetails.tsx';
import { DataManagement } from './components/data-management/DataManagement.tsx';

function AppContent() {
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

    return (
        <div style={{ display: 'flex' }}>
            <Sidebar />
            <main style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <Header title={getTitle()} />
                <div style={{ padding: '0 40px 40px' }}>
                    <Routes>
                        <Route path="/" element={<SubmitData />} />
                        <Route path="/submit" element={<SubmitData />} />
                        <Route path="/approve" element={<SubmissionList />} />
                        <Route path="/approve/:id" element={<SubmissionDetails />} />
                        <Route path="/data" element={<DataManagement />} />
                    </Routes>
                </div>
            </main>
        </div>
    );
}

export default function App() {
    return (
        <BrowserRouter>
            <AppContent />
        </BrowserRouter>
    );
}
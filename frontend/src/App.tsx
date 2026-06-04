import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Sidebar } from './components/AppSidebar';
import { SubmitData } from './components/submission/SubmitData.tsx';
import { SubmissionList } from './components/submission/SubmissionList.tsx';
import { SubmissionDetails } from './components/submission/SubmissionDetails.tsx';
import { DataManagement } from './components/data-management/DataManagement.tsx';

export default function App() {
    return (
        <BrowserRouter>
            <div style={{ display: 'flex' }}>
                <Sidebar />
                <main style={{ flex: 1, padding: '40px' }}>
                    <Routes>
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
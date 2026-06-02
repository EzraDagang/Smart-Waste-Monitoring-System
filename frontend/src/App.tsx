import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Sidebar } from './components/AppSidebar';
import { SubmitData } from './components/SubmitData';
import { ApproveDataList } from './components/ApproveDataList';
import { SubmissionDetails } from './components/SubmissionDetails';

export default function App() {
    return (
        <BrowserRouter>
            <div style={{ display: 'flex' }}>
                <Sidebar />
                <main style={{ flex: 1, padding: '40px' }}>
                    <Routes>
                        <Route path="/" element={<SubmitData />} />
                        <Route path="/submit" element={<SubmitData />} />
                        <Route path="/approve" element={<ApproveDataList />} />
                        <Route path="/approve/:id" element={<SubmissionDetails />} />
                    </Routes>
                </main>
            </div>
        </BrowserRouter>
    );
}
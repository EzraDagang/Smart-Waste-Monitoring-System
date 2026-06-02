import { useState } from 'react';

export const SubmitData = () => {
    const [history] = useState([
        { id: 'SUB-001', type: 'Plastic', weight: '45kg', status: 'Approved' },
        { id: 'SUB-002', type: 'Organic', weight: '120kg', status: 'Pending' },
    ]);

    return (
        <div className="dashboard-card">
            <h2>Data Submission</h2>

            {/* Submission Form */}
            <div className="form-grid">
                <div className="form-box">
                    <label className="form-label">Waste Type</label>
                    <input type="text" placeholder="e.g. Plastic" className="form-input" />
                    <label className="form-label">Weight (kg)</label>
                    <input type="number" placeholder="0" className="form-input" />
                    <button className="nav-button active" style={{ marginTop: '1rem', width: 'auto' }}>Submit Data</button>
                </div>
                <div className="upload-box">
                    <p>Click to upload CSV</p>
                </div>
            </div   >

            {/* Mock History Table */}
            <h3>Submission History</h3>
            <table className="data-table">
                <thead>
                <tr>
                    <th>ID</th>
                    <th>Type</th>
                    <th>Status</th>
                </tr>
                </thead>
                <tbody>
                {history.map(item => (
                    <tr key={item.id}>
                        <td>{item.id}</td>
                        <td>{item.type}</td>
                        <td>{item.status}</td>
                    </tr>
                ))}
                </tbody>
            </table>
        </div>
    );
};
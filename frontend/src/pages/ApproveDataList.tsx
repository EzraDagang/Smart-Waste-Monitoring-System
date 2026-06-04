import { Link } from 'react-router-dom';
import { useState } from 'react';

export const ApproveDataList = () => {
    const [pending] = useState([
        { id: 'SUB-002', ptj: 'Library', weight: '120kg' },
        { id: 'SUB-003', ptj: 'Faculty of Engineering', weight: '85kg' },
    ]);

    return (
        <div className="dashboard-card">
            <h2>Submission Approval</h2>
            <table className="data-table">
                <thead>
                <tr>
                    <th>ID</th>
                    <th>PTJ</th>
                    <th>Weight</th>
                    <th>Actions</th>
                </tr>
                </thead>
                <tbody>
                {pending.map(item => (
                    <tr key={item.id}>
                        <td>{item.id}</td>
                        <td>{item.ptj}</td>
                        <td>{item.weight}</td>
                        <td>
                            <Link to={`/approve/${item.id}`} className="btn-action">View Details</Link>
                        </td>
                    </tr>
                ))}
                </tbody>
            </table>
        </div>
    );
};

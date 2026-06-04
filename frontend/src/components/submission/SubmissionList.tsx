import { Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { getAllSubmissions } from '../../services/submissionService.ts';

export const SubmissionList = () => {
    const [pending, setPending] = useState<any[]>([]);

    useEffect(() => {
        const fetchSubmissions = async () => {
            try {
                const data = await getAllSubmissions();
                setPending(data);
            } catch (error) {
                console.error("Error fetching submissions:", error);
            }
        };
        fetchSubmissions();
    }, []);

    return (
        <div className="dashboard-card">
            <h2>Submission Approval</h2>
            <table className="data-table">
                <thead>
                <tr>
                    <th>ID</th>
                    <th>Date</th>
                    <th>Submitted By</th>
                    <th>Actions</th>
                </tr>
                </thead>
                <tbody>
                {pending.map(item => (
                    <tr key={item.id}>
                        <td>{item.id}</td>
                        <td>{item.date}</td>
                        <td>{item.submitted_by}</td>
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

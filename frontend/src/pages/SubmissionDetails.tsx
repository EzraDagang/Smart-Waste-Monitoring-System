import { useParams, Link, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { getSubmissionById, updateSubmissionStatus } from '../services/submissionService.ts';
import { useAuth } from '../context/AuthContext.tsx';

export const SubmissionDetails = () => {
    const { user } = useAuth();
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [submission, setSubmission] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (id) {
            getSubmissionById(id)
                .then(data => {
                    setSubmission(data);
                    setLoading(false);
                })
                .catch(err => {
                    console.error('Error fetching submission:', err);
                    setLoading(false);
                });
        }
    }, [id]);

    const handleStatusChange = async (status: 'Approved' | 'Rejected') => {
        if (!id) return;
        try {
            await updateSubmissionStatus(id, status, user?.email || 'System');
            alert(`Submission ${status} successfully!`);
            navigate('/approve');
        } catch (error) {
            console.error(`Error ${status}ing submission:`, error);
            alert(`Failed to ${status} submission.`);
        }
    };

    if (loading) return <div className="dashboard-card">Loading...</div>;
    if (!submission) return <div className="dashboard-card">Submission not found</div>;

    return (
        <div className="dashboard-card">
            <h2 className="green-header">Submission Details: {submission.id}</h2>
            
            {/* Scrollable container for the details */}
            <div style={{ marginTop: '1rem', overflowX: 'auto' }}>
                <table className="data-table">
                    <tbody>
                        {Object.entries(submission).map(([key, value]) => (
                            <tr key={key}>
                                <td><strong>{key.replace(/_/g, ' ').toUpperCase()}</strong></td>
                                <td>
                                    {typeof value === 'object' && value !== null ? (
                                        <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                                            {Object.entries(value).map(([subKey, subValue]) => (
                                                <li key={subKey}>
                                                    <strong>{subKey}:</strong> {String(subValue)}
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        String(value)
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            
            <div style={{ marginTop: '2rem' }}>
                <button className="btn-action btn-approve" onClick={() => handleStatusChange('Approved')}>Approve</button>
                <button className="btn-action btn-reject" onClick={() => handleStatusChange('Rejected')}>Reject</button>
                <Link to="/approve" className="btn-action">Back to List</Link>
            </div>
        </div>
    );
};

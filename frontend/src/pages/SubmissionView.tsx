import { useParams, Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { getSubmissionById } from '../services/submissionService.ts';

export const SubmissionView = () => {
    const { id } = useParams<{ id: string }>();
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

    if (loading) return <div className="dashboard-card">Loading...</div>;
    if (!submission) return <div className="dashboard-card">Submission not found</div>;

    return (
        <div className="dashboard-card">
            <h2 className="green-header">Submission View: {submission.id}</h2>
            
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
                <Link to="/submit?tab=history" className="btn-action">Back</Link>
            </div>
        </div>
    );
};
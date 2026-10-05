import { useParams, Link, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { getSubmissionById, updateSubmissionStatus, getBatchSubmissions } from '../services/submissionService.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useNotification } from '../context/NotificationContext';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation } from '@fortawesome/free-solid-svg-icons';

export const SubmissionDetails = () => {
    const { user } = useAuth();
    const { showToast, showModal } = useNotification();
    const { id, batchId } = useParams<{ id?: string, batchId?: string }>();
    const navigate = useNavigate();
    const [submissions, setSubmissions] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (batchId) {
            getBatchSubmissions(batchId)
                .then(data => {
                    setSubmissions(data);
                    setLoading(false);
                })
                .catch(err => {
                    console.error('Error fetching batch:', err);
                    setLoading(false);
                });
        } else if (id) {
            getSubmissionById(id)
                .then(data => {
                    setSubmissions([data]);
                    setLoading(false);
                })
                .catch(err => {
                    console.error('Error fetching submission:', err);
                    setLoading(false);
                });
        }
    }, [id, batchId]);

    const handleStatusChange = async (status: 'Approved' | 'Rejected') => {
        const targetId = id || (submissions.length > 0 ? submissions[0].id : null);
        if (!targetId) return;
        
        try {
            // Note: The backend logic has been updated to automatically apply 
            // the status change to the entire batch if the record has a batch_id.
            await updateSubmissionStatus(targetId, status, user?.email || 'System');
            showToast(`Submission(s) ${status} successfully!`);
            navigate('/approve');
        } catch (error) {
            console.error(`Error ${status}ing submission:`, error);
            showModal({
                title: 'Update Failed',
                message: `Failed to ${status} submission.`,
                type: 'error'
            });
        }
    };

    if (loading) return <div className="dashboard-card">Loading...</div>;
    if (submissions.length === 0) return <div className="dashboard-card">Submission not found</div>;

    const isBatch = submissions.length > 1 || !!batchId;

    return (
        <div className="dashboard-card">
            <h2 className="green-header">
                {isBatch ? `Batch Submission Review: ${batchId}` : `Submission Review: ${submissions[0].main_collection_area}`}
            </h2>
            
            {isBatch && (
                <div style={{ marginTop: '1rem', overflowX: 'auto' }}>
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Date</th>
                                <th>Collection Area</th>
                                <th>Wet Waste (kg)</th>
                                <th>Dry Waste (kg)</th>
                                <th>Food (Open Air) (kg)</th>
                                <th>Food (AD) (kg)</th>
                                <th>Green (Open Air) (kg)</th>
                                <th>Textile (Recycled) (kg)</th>
                                <th>Separated (kg)</th>
                                <th>Cooking Oil (kg)</th>
                                <th>Aerobic (kg)</th>
                                <th>Anaerobic (kg)</th>
                                <th>Composted (kg)</th>
                                <th>Landfill (kg)</th>
                                <th>Disposal Method</th>
                                <th>Submitted By</th>
                            </tr>
                        </thead>
                        <tbody>
                            {submissions.map((sub, idx) => (
                                <tr key={sub.id || idx}>
                                    <td>
                                        {sub.date}
                                         {sub.is_anomaly && sub.anomaly_reason?.map((reason: string, idx: number) => (
                                             <FontAwesomeIcon key={idx} icon={faCircleExclamation} style={{ color: '#f59e0b', marginLeft: '0.25rem', cursor: 'help' }} title={reason} />
                                         ))}
                                    </td>
                                    <td>{sub.main_collection_area}</td>
                                    <td>{sub.wet_waste_mix}</td>
                                    <td>{sub.dry_waste_landscape}</td>
                                    <td>{sub.food_waste_compost_open_air}</td>
                                    <td>{sub.food_waste_anaerobic_digestion}</td>
                                    <td>{sub.green_waste_compost_open_air}</td>
                                    <td>{sub.textile_waste_recycled_reused}</td>
                                    <td>{sub.waste_separated_collected}</td>
                                    <td>{sub.used_cooking_oil}</td>
                                    <td>{sub.aerobic_composting}</td>
                                    <td>{sub.anaerobic_composting}</td>
                                    <td>{sub.waste_composted}</td>
                                    <td>{sub.waste_to_landfill}</td>
                                    <td>{sub.main_disposal_method}</td>
                                    <td>{sub.submitted_by}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {!isBatch && (
                <div style={{ marginTop: '1rem', overflowX: 'auto' }}>
                    <table className="data-table">
                        <tbody>
                            {Object.entries(submissions[0]).map(([key, value]) => (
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
                                            <>
                                                {String(value)}
                                                {key === 'is_anomaly' && value === true && submissions[0].anomaly_reason?.map((reason: string, idx: number) => (
                                                    <FontAwesomeIcon key={idx} icon={faCircleExclamation} style={{ color: '#f59e0b', marginLeft: '0.5rem', cursor: 'help' }} title={reason} />
                                                ))}
                                            </>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            
            <div style={{ marginTop: '2rem' }}>
                <button className="btn-action btn-approve" onClick={() => handleStatusChange('Approved')}>
                    {isBatch ? 'Approve All' : 'Approve'}
                </button>
                <button className="btn-action btn-reject" onClick={() => handleStatusChange('Rejected')}>
                    {isBatch ? 'Reject All' : 'Reject'}
                </button>
                <Link to="/approve" className="btn-action">Back to List</Link>
            </div>
        </div>
    );
};

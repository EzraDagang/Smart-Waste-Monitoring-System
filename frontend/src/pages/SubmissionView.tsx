import { useParams, Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { getSubmissionById, getBatchSubmissions } from '../services/submissionService.ts';

export const SubmissionView = () => {
    const { id, batchId } = useParams<{ id?: string, batchId?: string }>();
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

    if (loading) return <div className="dashboard-card">Loading...</div>;
    if (submissions.length === 0) return <div className="dashboard-card">Submission not found</div>;

    const isBatch = submissions.length > 1 || !!batchId;

    return (
        <div className="dashboard-card">
            <h2 className="green-header">
                {isBatch ? `Batch Submission View: ${batchId}` : `Submission View: ${submissions[0].main_collection_area}`}
            </h2>
            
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
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {submissions.map((sub, idx) => (
                            <tr key={sub.id || idx}>
                                <td>{sub.date}</td>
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
                                <td>
                                    <span style={{
                                        padding: '0.2rem 0.4rem',
                                        borderRadius: '0.25rem',
                                        backgroundColor: sub.status === 'Pending' ? '#fef9c3' :
                                                         sub.status === 'Approved' ? '#dcfce7' : '#fee2e2',
                                        color: sub.status === 'Pending' ? '#854d0e' :
                                               sub.status === 'Approved' ? '#166534' : '#991b1b',
                                        fontSize: '0.75rem'
                                    }}>
                                        {sub.status}
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {!isBatch && (
                <div style={{ marginTop: '2rem' }}>
                    <h3 style={{ marginBottom: '1rem' }}>All Details</h3>
                    <table className="data-table">
                        <tbody>
                            {Object.entries(submissions[0]).map(([key, value]) => (
                                <tr key={key}>
                                    <td><strong>{key.replace(/_/g, ' ').toUpperCase()}</strong></td>
                                    <td>{String(value)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            
            <div style={{ marginTop: '2rem' }}>
                <Link to="/submit?tab=history" className="btn-action">Back</Link>
            </div>
        </div>
    );
};
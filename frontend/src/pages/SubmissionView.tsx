import { useParams, Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { getSubmissionById, getBatchSubmissions } from '../services/submissionService.ts';
import {useColumnConfig} from "../hooks/useColumnConfig.ts";
import {useCollectionPoints} from "../hooks/useCollectionPoint.ts";
import {CollectionPointUtil} from "../utils/collectionPointsUtil.ts";

export const SubmissionView = () => {
    const { id, batchId } = useParams<{ id?: string, batchId?: string }>();
    const [submissions, setSubmissions] = useState<any[]>([]);
    const {data: fieldConfig} = useColumnConfig()
    const collectionPoints = useCollectionPoints();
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
    const displayFields = fieldConfig.filter(f => !['is_anomaly', 'anomaly_reason'].includes(f.key));
    const status = submissions[0]?.status;
    const displayCollectionPoint = (value: unknown) =>
        CollectionPointUtil.getDisplayNameById(collectionPoints.allPoints, String(value ?? '')) || String(value ?? '');

    // Define status style map outside component body (stable memory reference)
    const STATUS_STYLES: Record<string, React.CSSProperties> = {
        Pending: { backgroundColor: '#fef9c3', color: '#854d0e' },
        Approved: { backgroundColor: '#dcfce7', color: '#166534' },
        Rejected: { backgroundColor: '#fee2e2', color: '#991b1b' },
    };

    const DEFAULT_STATUS_STYLE: React.CSSProperties = {
        backgroundColor: '#fee2e2',
        color: '#991b1b',
    };

    return (
        <div className="dashboard-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <h2 className="green-header" style={{ display: 'flex', alignItems: 'center', margin: 0 }}>
                    {isBatch ? `Batch Submission View: ${batchId}` : `Submission View: ${displayCollectionPoint(submissions[0].collection_point_id)}`}
                </h2>
                {status && (
                    <span style={{
                        padding: '0.2rem 0.4rem',
                        borderRadius: '0.25rem',
                        fontSize: '0.75rem',
                        ...(STATUS_STYLES[status] ?? DEFAULT_STATUS_STYLE)
                    }}>
                {status}
                    </span>
                )}
            </div>

            {isBatch && (
                <div style={{ marginTop: '1rem', overflowX: 'auto' }}>
                    <table className="data-table">
                        <thead>
                            <tr>
                                {displayFields.map(field => (
                                    <th key={field.key}>{field.label}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {submissions.map((sub, idx) => (
                                <tr key={sub.id || idx}>
                                    {displayFields.map(field => (
                                        <td key={field.key}>
                                            {field.key === 'collection_point_id' ? displayCollectionPoint(sub[field.key]) : sub[field.key]}
                                        </td>
                                    ))}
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
                            {displayFields.map(field => (
                                <tr key={field.key}>
                                    <td><strong>{field.label}</strong></td>
                                    <td>
                                        {field.key === 'collection_point_id'
                                            ? displayCollectionPoint(submissions[0][field.key])
                                            : String(submissions[0][field.key])}
                                    </td>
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

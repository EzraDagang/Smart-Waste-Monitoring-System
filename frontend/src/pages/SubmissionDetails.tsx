import { useParams, Link, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { getSubmissionById, updateSubmissionStatus, getBatchSubmissions, getAnomaliesBySubmissionId } from '../services/submissionService.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useNotification } from '../context/NotificationContext';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import type { SubmissionAnomaly } from "../types/SubmissionAnomaly.ts";
import {useColumnConfig} from "../hooks/useColumnConfig.ts";
import {useCollectionPoints} from "../hooks/useCollectionPoint.ts";
import {CollectionPointUtil} from "../utils/collectionPointsUtil.ts";

const AnomalyTooltip = ({ columnLabel, reasons }: { columnLabel: string; reasons: string[] }) => (
    <span style={{ position: 'relative', display: 'inline-block', marginLeft: '0.25rem' }}>
        <style>{`
            .anomaly-tooltip-wrapper:hover .anomaly-tooltip-content {
                opacity: 1 !important;
            }
        `}</style>
        <span className="anomaly-tooltip-wrapper" style={{ cursor: 'help' }}>
            <FontAwesomeIcon icon={faCircleExclamation} style={{ color: '#f59e0b' }} />
            <span className="anomaly-tooltip-content" style={{
                position: 'absolute',
                bottom: '100%',
                left: '50%',
                transform: 'translateX(-50%)',
                marginBottom: '0.25rem',
                padding: '0.25rem 0.5rem',
                backgroundColor: '#f59e0b',
                color: '#fff',
                fontSize: '0.75rem',
                fontWeight: 600,
                borderRadius: '0.25rem',
                whiteSpace: 'nowrap',
                opacity: 0,
                pointerEvents: 'none',
                transition: 'opacity 0.1s',
                zIndex: 10,
            }}>
                {columnLabel}: {reasons.join(', ')}
            </span>
        </span>
    </span>
);

export const SubmissionDetails = () => {
    const { user } = useAuth();
    const { showToast, showModal } = useNotification();
    const { id, batchId } = useParams<{ id?: string, batchId?: string }>();
    const navigate = useNavigate();
    const [submissions, setSubmissions] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const {data: fieldConfigs} = useColumnConfig();
    const collectionPoints = useCollectionPoints();
    const [anomalies, setAnomalies] = useState<SubmissionAnomaly[]>([]);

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

    useEffect(() => {
        submissions.forEach(sub => {
            if (sub.id) {
                getAnomaliesBySubmissionId(sub.id)
                    .then(anomalies => {
                        setAnomalies(prev => [...prev, ...anomalies]);
                    })
                    .catch(() => {});
            }
        });
    }, [submissions]);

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
    const displayFields = fieldConfigs.filter(f => !['is_anomaly', 'anomaly_reason'].includes(f.key));
    const displayCollectionPoint = (value: unknown) =>
        CollectionPointUtil.getDisplayNameById(collectionPoints.allPoints, String(value ?? '')) || String(value ?? '');

    return (
        <div className="dashboard-card">
            <h2 className="green-header">
                {isBatch ? `Batch Submission Review: ${batchId}` : `Submission Review: ${displayCollectionPoint(submissions[0].collection_point_id)}`}
            </h2>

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
                                    {displayFields.map(field => {
                                        const cellAnomalies = anomalies.filter(
                                            a => a.submission_id === sub.id && a.column_name === field.key
                                        );
                                        return (
                                            <td key={field.key}>
                                                {field.key === 'collection_point_id' ? displayCollectionPoint(sub[field.key]) : sub[field.key]}
                                                {cellAnomalies.length > 0 && (
                                                    <AnomalyTooltip columnLabel={field.label} reasons={cellAnomalies.map(a => a.reason)} />
                                                )}
                                            </td>
                                        );
                                    })}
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
                            {displayFields.map(field => {
                                const value = submissions[0][field.key];
                                const cellAnomalies = anomalies.filter(
                                    a => a.submission_id === submissions[0].id && a.column_name === field.key
                                );
                                return (
                                    <tr key={field.key}>
                                        <td><strong>{field.label}</strong></td>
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
                                                    {field.key === 'collection_point_id' ? displayCollectionPoint(value) : String(value)}
                                                    {cellAnomalies.length > 0 && (
                                                        <AnomalyTooltip columnLabel={field.label} reasons={cellAnomalies.map(a => a.reason)} />
                                                    )}
                                                </>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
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

import { useParams, Link, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { getSubmissionById, updateSubmissionStatus, getBatchSubmissions, getAnomaliesBySubmissionId } from '../services/submissionService.ts';
import { getColumnConfig } from '../services/configService.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useNotification } from '../context/NotificationContext';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleExclamation } from '@fortawesome/free-solid-svg-icons';
import { type FieldConfig, fieldConfigAPIListTODataList } from "../types/FieldConfig.ts";
import type { SubmissionAnomaly } from "../types/SubmissionAnomaly.ts";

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
    const [fieldConfigs, setFieldConfigs] = useState<FieldConfig[]>([]);
    const [anomalyMap, setAnomalyMap] = useState<Record<string, string[]>>({});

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
        getColumnConfig()
            .then(data => setFieldConfigs(fieldConfigAPIListTODataList(data)))
            .catch(err => console.error('Error fetching field config:', err));
    }, []);

    useEffect(() => {
        submissions.forEach(sub => {
            if (sub.id && !anomalyMap[sub.id]) {
                getAnomaliesBySubmissionId(sub.id)
                    .then(anomalies => {
                        const reasons = anomalies.length > 0
                            ? anomalies.map((a: SubmissionAnomaly) => a.reason)
                            : (sub.is_anomaly && sub.anomaly_reason) ? sub.anomaly_reason : [];
                        if (reasons.length > 0) {
                            setAnomalyMap(prev => ({
                                ...prev,
                                [sub.id]: reasons
                            }));
                        }
                    })
                    .catch(() => {
                        if (sub.is_anomaly && sub.anomaly_reason) {
                            setAnomalyMap(prev => ({
                                ...prev,
                                [sub.id]: sub.anomaly_reason
                            }));
                        }
                    });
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
    const displayFields = fieldConfigs.filter(f => !['id', 'batch_id', 'is_anomaly', 'anomaly_reason'].includes(f.key));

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
                                            {sub[field.key]}
                                            {anomalyMap[sub.id] && anomalyMap[sub.id].length > 0 && (
                                                <AnomalyTooltip columnLabel={field.label} reasons={anomalyMap[sub.id]} />
                                            )}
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
                            {displayFields.map(field => {
                                const value = submissions[0][field.key];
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
                                                    {String(value)}
                                                    {field.key === 'is_anomaly' && value === true && anomalyMap[submissions[0].id] && anomalyMap[submissions[0].id].length > 0 && (
                                                        <AnomalyTooltip columnLabel={field.label} reasons={anomalyMap[submissions[0].id]} />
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

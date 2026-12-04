import { Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { fetchPendingSubmissions, getAnomaliesBySubmissionId } from '../services/submissionService.ts';
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {faCircleExclamation} from "@fortawesome/free-solid-svg-icons";
import {CollectionPointUtil} from "../utils/collectionPointsUtil.ts";
import {useCollectionPoints} from "../hooks/useCollectionPoint.ts";

const AnomalyBadge = ({ submissionId}: { submissionId: string; isAnomaly?: boolean }) => {
    const [anomalyCount, setAnomalyCount] = useState<number>(0);
    const [isAnomaly, setIsAnomaly] = useState<boolean>(false);
    useEffect(() => {
        getAnomaliesBySubmissionId(submissionId)
            .then(anomalies => {
                setIsAnomaly(anomalies.length>0);
                setAnomalyCount(anomalies.length)
            })
            .catch(() => {});
    }, [submissionId, isAnomaly]);

    if (isAnomaly === undefined || !isAnomaly)
        return

    const tooltipText = `${anomalyCount} anomal${anomalyCount !== 1 ? 'ies' : 'y'} detected`;

    return (
        <span style={{ position: 'absolute', top: '0.75rem', right: '1rem', cursor: 'help' }}>
            <FontAwesomeIcon icon={faCircleExclamation} style={{ color: '#ef4444', fontSize: '1.25rem' }} />
            <span style={{
                position: 'absolute',
                top: '100%',
                right: '0',
                marginTop: '0.25rem',
                padding: '0.25rem 0.5rem',
                backgroundColor: '#dc2626',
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
                {tooltipText}
            </span>
            <style>{`
                span[style*="cursor: help"]:hover > span:last-of-type {
                    opacity: 1 !important;
                }
            `}</style>
        </span>
    );
};

export const SubmissionList = () => {
    const [pending, setPending] = useState<any[]>([]);
    const collectionPoints = useCollectionPoints();
    useEffect(() => {
        const doFetch = () => {
            fetchSubmissions()
        }
        doFetch()
    }, []);

    useEffect(() => {

    })


    const fetchSubmissions = () => {
        try {
            fetchPendingSubmissions().then(
                p => {
                    setPending(p)
                }
            );
        } catch (error) {
            console.error("Error fetching submissions:", error);
        }
    };

    return (
        <div>
            {/* List Container */}
            <div className="dashboard-card" style={{ maxWidth: '100%', minWidth: 0 }}>
                <h2 className="fw-bold mb-1 green-header" style={{ letterSpacing: '-0.5px' }}>
                    <i className="fa-solid fa-file-signature me-2" style={{ opacity: 0.5 }}></i>
                    Pending Approval
                </h2>
                {pending.map((item) => (
                    <div
                        key={item.id}
                        className="dashboard-card"
                        style={{
                            padding: '1.5rem 2rem',
                            borderRadius: '1.5rem',
                            backgroundColor: 'var(--card)',
                            border: '1px solid var(--border)',
                            boxShadow: 'var(--shadow)',
                            marginBottom: 10,
                            position: 'relative',
                        }}
                    >
                        <AnomalyBadge
                            submissionId={item.id}
                        />

                        {/* Info Section */}
                        <div className="d-flex gap-4 gap-md-5 align-items-center ms-2">
                            {/* ID Box */}
                            <div className="text-center">
                                <span className="d-block text-uppercase" style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text)', opacity:1 }}>
                                    {CollectionPointUtil.getDisplayNameById(collectionPoints.allPoints, String(item.collection_point_id))}
                                </span>
                            </div>

                            {/* Vertical Divider */}
                            <div className="vr d-none d-sm-block" style={{ height: '2px', opacity: 0.2   , backgroundColor: "black" }}></div>

                            {/* Type/Count Group */}
                            {item.is_batch && (
                                <div style={{marginTop: '5px'}}>
                                    <small className="d-block text-uppercase mb-1" style={{ fontSize: '1rem', fontWeight: 500, color: '#000000', opacity: 1 }}>Records: </small>
                                    <span className="fw-medium" style={{ color: 'var(--text-h)' }}>
                                        {item.record_count} items
                                    </span>
                                </div>
                            )}

                            {/* Date Group */}
                            <div style={{marginTop: '5  px'}}>
                                <small className="d-block text-uppercase mb-1" style={{ fontSize: '1rem', fontWeight: 500, color: '#000000', opacity: 1 }}>Date Submitted: </small>
                                <span className="fw-medium" style={{ color: 'var(--text-h)' }}>
                                    <i className="fa-regular fa-calendar-days me-2" style={{ opacity: 0.5 }}></i>
                                    {new Date(item.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                                </span>
                            </div>

                            {/* User Group */}
                            <div className="d-none d-md-block" style={{marginTop: '5px', marginBottom: '10px'}}>
                                <small className="d-block text-uppercase mb-1" style={{ fontSize: '1rem', fontWeight: 500, color: '#000000', opacity: 1, marginBottom: '20px'}}>Submitted By: </small>
                                <span className="fw-medium" style={{ color: 'var(--text-h)' }}>
                                    <i className="fa-regular fa-user me-2" style={{ opacity: 0.5 }}></i>
                                    {item.submitted_by}
                                </span>
                            </div>
                        </div>

                        {/* Action Button (Using your Sidebar Primary Green) */}
                        <Link
                            to={item.is_batch ? `/approve/batch/${item.batch_id}` : `/approve/${item.id}`}
                            className="btn-action btn-review"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                textDecoration: 'none'
                            }}
                        >
                            Review
                        </Link>
                    </div>
                ))}
            </div>
        </div>
    );
};
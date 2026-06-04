import { Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { getAllSubmissions } from '../../services/submissionService.ts';

export const SubmissionList = () => {
    const [pending, setPending] = useState<any[]>([]);

    useEffect(() => {
        fetchSubmissions();
    }, []);

    const fetchSubmissions = async () => {
        try {
            const data = await getAllSubmissions();
            setPending(data);
        } catch (error) {
            console.error("Error fetching submissions:", error);
        }
    };

    return (
        <div style={{ padding: '2rem' }}>
            {/* Header Section */}
            <div className="d-flex justify-content-between align-items-end mb-4" style={{ marginBottom: '1rem' }}>
                <div>
                    <h2 className="fw-bold mb-1 green-header" style={{ letterSpacing: '-0.5px' }}>
                        <i className="fa-solid fa-file-signature me-2" style={{ opacity: 0.5 }}></i>
                        Pending Approval
                    </h2>
                </div>
            </div>

            {/* List Container */}
            <div className="dashboard-card" style={{ maxWidth: '100%', minWidth: 0 }}>
                {pending.map((item) => (
                    <div
                        key={item.id}
                        className="dashboard-card"
                        style={{
                            padding: '1.5rem 2rem',
                            borderRadius: '1.5rem', // Creates the rounded "Flow State" shape
                            backgroundColor: 'var(--card)', // Adapts to light/dark mode automatically
                            border: '1px solid var(--border)',
                            boxShadow: 'var(--shadow)',
                            marginBottom: 10
                        }}
                    >
                        {/* Info Section */}
                        <div className="d-flex gap-4 gap-md-5 align-items-center ms-2">
                            {/* ID Box */}
                            <div className="text-center">
                                <span className="d-block text-uppercase" style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text)', opacity:1 }}>{String(item.id)}</span>
                                {/*<span className="fw-bold" style={{ color: 'var(--text-h)', fontSize: '1rem' }}>*/}
                                {/*    */}
                                {/*</span>*/}
                            </div>

                            {/* Vertical Divider */}
                            <div className="vr d-none d-sm-block" style={{ height: '2px', opacity: 0.2   , backgroundColor: "black" }}></div>

                            {/* Date Group */}
                            <div style={{marginTop: '5  px'}}>
                                <small className="d-block text-uppercase mb-1" style={{ fontSize: '1rem', fontWeight: 500, color: 'var(--text)', opacity: 1 }}>Date Submitted: </small>
                                <span className="fw-medium" style={{ color: 'var(--text-h)' }}>
                                    <i className="fa-regular fa-calendar-days me-2" style={{ opacity: 0.5 }}></i>
                                    {new Date(item.date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                                </span>
                            </div>

                            {/* User Group */}
                            <div className="d-none d-md-block" style={{marginTop: '5px', marginBottom: '10px'}}>
                                <small className="d-block text-uppercase mb-1" style={{ fontSize: '1rem', fontWeight: 500, color: 'var(--text)', opacity: 1, marginBottom: '20px'}}>Submitted By: </small>
                                <span className="fw-medium" style={{ color: 'var(--text-h)' }}>
                                    <i className="fa-regular fa-user me-2" style={{ opacity: 0.5 }}></i>
                                    {item.submitted_by}
                                </span>
                            </div>
                        </div>

                        {/* Action Button (Using your Sidebar Primary Green) */}
                        <Link
                            to={`/approve/${item.id}`}
                            className="btn rounded-pill px-4 py-2 d-flex align-items-center"
                            style={{
                                backgroundColor: 'var(--sidebar-primary)',
                                color: '#ffffff', // Explicitly white to contrast with your green
                                fontWeight: '600',
                                fontSize: '1rem',
                                transition: 'filter 0.2s',
                                border: 'none',
                                textDecoration: 'none',
                                borderRadius: '30px', // Ensures fully rounded pill shape
                                padding: '4px 10px 4px 10px',
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.filter = 'brightness(1.1)'}
                            onMouseLeave={(e) => e.currentTarget.style.filter = 'brightness(1)'}
                        >
                            Review <i className="fa-solid fa-arrow-right ms-2" style={{ fontSize: '0.8rem' }}></i>
                        </Link>
                    </div>
                ))}
            </div>
        </div>
    );
};
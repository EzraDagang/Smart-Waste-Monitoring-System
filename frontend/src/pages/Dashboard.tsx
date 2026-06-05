import React from 'react';
import '../styles/App.css';

const Dashboard: React.FC = () => {
    // Placeholder data for stats
    const stats = [
        { label: 'Total Submissions', value: '124', icon: '📝' },
        { label: 'Pending Reviews', value: '12', icon: '⏳' },
        { label: 'Total Weight (kg)', value: '1,542', icon: '⚖️' },
        { label: 'Active PTJs', value: '8', icon: '🏢' },
    ];

    return (
        <div style={{ padding: '1rem' }}>
            {/* Stats Overview */}
            <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', 
                gap: '1.5rem',
                marginBottom: '2rem'
            }}>
                {stats.map((stat, index) => (
                    <div key={index} className="dashboard-card" style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '1.5rem',
                        margin: 0
                    }}>
                        <div style={{ 
                            fontSize: '2.5rem', 
                            backgroundColor: 'var(--accent-bg)', 
                            padding: '1rem', 
                            borderRadius: '1rem' 
                        }}>
                            {stat.icon}
                        </div>
                        <div>
                            <p style={{ margin: 0, opacity: 0.7, fontSize: '0.875rem' }}>{stat.label}</p>
                            <h3 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700 }}>{stat.value}</h3>
                        </div>
                    </div>
                ))}
            </div>

            {/* Main Content Area */}
            <div style={{ 
                display: 'grid', 
                gridTemplateColumns: '2fr 1fr', 
                gap: '1.5rem' 
            }}>
                {/* Chart Placeholder */}
                <div className="dashboard-card" style={{ minHeight: '400px' }}>
                    <h3 className="green-header">Waste Trend Analysis</h3>
                    <div style={{ 
                        width: '100%', 
                        height: '300px', 
                        backgroundColor: '#f8fafc', 
                        borderRadius: '1rem',
                        border: '2px dashed var(--border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginTop: '1rem'
                    }}>
                        <p style={{ opacity: 0.5 }}>Chart Placeholder: Weekly Waste Submission Trends</p>
                    </div>
                </div>

                {/* Recent Activity Placeholder */}
                <div className="dashboard-card">
                    <h3 className="green-header">Recent Activity</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
                        {[1, 2, 3, 4, 5].map((_, i) => (
                            <div key={i} style={{ 
                                padding: '0.75rem', 
                                borderBottom: '1px solid var(--border)',
                                display: 'flex',
                                justifyContent: 'space-between'
                            }}>
                                <div>
                                    <p style={{ margin: 0, fontWeight: 500, fontSize: '0.875rem' }}>Submission #{1024 - i}</p>
                                    <p style={{ margin: 0, fontSize: '0.75rem', opacity: 0.6 }}>by PTJ Engineering</p>
                                </div>
                                <span style={{ 
                                    fontSize: '0.75rem', 
                                    padding: '0.25rem 0.5rem', 
                                    backgroundColor: '#dcfce7', 
                                    color: '#166534',
                                    borderRadius: '1rem',
                                    height: 'fit-content'
                                }}>Approved</span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;

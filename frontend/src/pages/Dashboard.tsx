import React, { useMemo } from 'react';
import '../styles/App.css';

// Importing sample data directly for placeholder logic
// In a real app, this would come from a service/API
const sampleData = [
  { "date": "2026-06-01", "waste_composted": "6.00", "waste_to_landfill": "9.00", "status": "Approved", "submitted_by": "User_02", "main_collection_area": "Zone B" },
  { "date": "2026-06-06", "waste_composted": "40.00", "waste_to_landfill": "4.00", "status": "Pending", "submitted_by": "User_05", "main_collection_area": "Cafeteria" },
  { "date": "2026-06-08", "waste_composted": "6.00", "waste_to_landfill": "11.00", "status": "Rejected", "submitted_by": "User_01", "main_collection_area": "Zone A" },
  { "date": "2026-06-09", "waste_composted": "23.50", "waste_to_landfill": "6.00", "status": "Pending", "submitted_by": "User_04", "main_collection_area": "Residential Block" },
  { "date": "2026-06-11", "waste_composted": "15.50", "waste_to_landfill": "8.00", "status": "Approved", "submitted_by": "User_07", "main_collection_area": "Cafeteria" },
  { "date": "2026-06-12", "waste_composted": "44.00", "waste_to_landfill": "1.50", "status": "Approved", "submitted_by": "User_08", "main_collection_area": "Residential Block" },
  { "date": "2026-06-13", "waste_composted": "8.50", "waste_to_landfill": "10.00", "status": "Pending", "submitted_by": "User_02", "main_collection_area": "Zone B" },
  { "date": "2026-06-14", "waste_composted": "8.00", "waste_to_landfill": "13.00", "status": "Approved", "submitted_by": "User_09", "main_collection_area": "Zone A" },
  { "date": "2026-06-02", "waste_composted": "18.00", "waste_to_landfill": "5.00", "status": "Approved", "submitted_by": "User_05", "main_collection_area": "Cafeteria" },
  { "date": "2026-06-03", "waste_composted": "5.00", "waste_to_landfill": "12.00", "status": "Approved", "submitted_by": "User_01", "main_collection_area": "Zone A" }
];

const Dashboard: React.FC = () => {
    const metrics = useMemo(() => {
        const totalSubmissions = sampleData.length;
        const pendingReviews = sampleData.filter(d => d.status === 'Pending').length;
        const totalWeight = sampleData.reduce((acc, curr) => 
            acc + parseFloat(curr.waste_composted) + parseFloat(curr.waste_to_landfill), 0
        );
        const activePTJs = new Set(sampleData.map(d => d.submitted_by)).size;

        return [
            { label: 'Total Submissions', value: totalSubmissions.toString(), icon: '📝' },
            { label: 'Pending Reviews', value: pendingReviews.toString(), icon: '⏳' },
            { label: 'Total Weight (kg)', value: totalWeight.toLocaleString(), icon: '⚖️' },
            { label: 'Active PTJs', value: activePTJs.toString(), icon: '🏢' },
        ];
    }, []);

    // Sort activity by date descending
    const recentActivity = useMemo(() => {
        return [...sampleData].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, []);

    return (
        <div style={{ padding: '1rem' }}>
            {/* Stats Overview */}
            <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', 
                gap: '1rem',
                marginBottom: '1rem'
            }}>
                {metrics.map((stat, index) => (
                    <div key={index} className="dashboard-card" style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '1rem',
                        padding: '0.75rem 1rem',
                        margin: 0
                    }}>
                        <div style={{ 
                            fontSize: '1.5rem', 
                            backgroundColor: 'var(--accent-bg)', 
                            padding: '0.5rem', 
                            borderRadius: '0.75rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '40px',
                            height: '40px'
                        }}>
                            {stat.icon}
                        </div>
                        <div>
                            <p style={{ margin: 0, opacity: 0.7, fontSize: '0.75rem', fontWeight: 500 }}>{stat.label}</p>
                            <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700 }}>{stat.value}</h3>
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

                {/* Recent Activity */}
                <div className="dashboard-card" style={{ display: 'flex', flexDirection: 'column', height: '400px' }}>
                    <h3 className="green-header" style={{ marginBottom: '1rem' }}>Recent Activity</h3>
                    <div style={{ 
                        flex: 1, 
                        overflowY: 'auto', 
                        paddingRight: '0.5rem',
                        display: 'flex', 
                        flexDirection: 'column', 
                        gap: '0.5rem' 
                    }}>
                        {recentActivity.map((activity, i) => (
                            <div key={i} style={{ 
                                padding: '0.75rem', 
                                borderBottom: '1px solid var(--border)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center'
                            }}>
                                <div>
                                    <p style={{ margin: 0, fontWeight: 500, fontSize: '0.875rem' }}>{activity.main_collection_area}</p>
                                    <p style={{ margin: 0, fontSize: '0.75rem', opacity: 0.6 }}>{activity.date} by {activity.submitted_by}</p>
                                </div>
                                <span style={{ 
                                    fontSize: '0.75rem', 
                                    padding: '0.25rem 0.5rem', 
                                    backgroundColor: 
                                        activity.status === 'Approved' ? '#dcfce7' : 
                                        activity.status === 'Rejected' ? '#fee2e2' : '#fef9c3', 
                                    color: 
                                        activity.status === 'Approved' ? '#166534' : 
                                        activity.status === 'Rejected' ? '#991b1b' : '#854d0e',
                                    borderRadius: '1rem',
                                    height: 'fit-content'
                                }}>{activity.status}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;

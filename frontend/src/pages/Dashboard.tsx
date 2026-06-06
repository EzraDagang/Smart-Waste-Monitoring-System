import React, { useMemo, useEffect, useState } from 'react';
import '../styles/App.css';
import { getSummaryByYear, getAllData } from '../services/dataManagementService.ts';
import { 
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

type MainTab = 'diversion' | 'recycled' | 'breakdown';
type SubTab = 'table' | 'graph';

const Dashboard: React.FC = () => {
    const [rawSubmissions, setRawSubmissions] = useState<any[]>([]);
    const [summaryData, setSummaryData] = useState<any[]>([]);
    const [selectedYear, setSelectedYear] = useState<string>(new Date().getFullYear().toString());
    const [loading, setLoading] = useState(true);
    
    // Tab State
    const [activeMainTab, setActiveMainTab] = useState<MainTab>('diversion');
    const [activeSubTab, setActiveSubTab] = useState<SubTab>('table');

    const years = ['2020', '2021', '2022', '2023', '2024', '2025', '2026'];

    useEffect(() => {
        setLoading(true);
        Promise.all([
            getSummaryByYear(selectedYear),
            getAllData()
        ]).then(([summary, result]) => {
            setSummaryData(summary);
            setRawSubmissions(result.data || []);
            setLoading(false);
        }).catch(err => {
            console.error("Failed to fetch dashboard data:", err);
            setLoading(false);
        });
    }, [selectedYear]);

    const metrics = useMemo(() => {
        if (rawSubmissions.length === 0) return [
            { label: 'Total Submissions', value: '0', icon: '📝' },
            { label: 'Pending Reviews', value: '0', icon: '⏳' },
            { label: 'Total Weight (kg)', value: '0', icon: '⚖️' },
            { label: 'Active PTJs', value: '0', icon: '🏢' },
        ];

        const totalSubmissions = rawSubmissions.length;
        const pendingReviews = rawSubmissions.filter(d => d.status === 'Pending').length;
        const totalWeight = rawSubmissions.reduce((acc, curr) => 
            acc + (parseFloat(curr.waste_composted) || 0) + (parseFloat(curr.waste_to_landfill) || 0), 0
        );
        const activePTJs = new Set(rawSubmissions.map(d => d.submitted_by)).size;

        return [
            { label: 'Total Submissions', value: totalSubmissions.toString(), icon: '📝' },
            { label: 'Pending Reviews', value: pendingReviews.toString(), icon: '⏳' },
            { label: 'Total Weight (kg)', value: totalWeight.toLocaleString(), icon: '⚖️' },
            { label: 'Active PTJs', value: activePTJs.toString(), icon: '🏢' },
        ];
    }, [rawSubmissions]);

    const renderTable = () => {
        switch (activeMainTab) {
            case 'diversion':
                return (
                    <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                            <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--border)' }}>
                                <th style={{ padding: '0.75rem' }}>Month</th>
                                <th style={{ padding: '0.75rem' }}>Food Waste</th>
                                <th style={{ padding: '0.75rem' }}>Green Waste</th>
                                <th style={{ padding: '0.75rem' }}>Textile Waste</th>
                                <th style={{ padding: '0.75rem' }}>Recyclable Materials</th>
                                <th style={{ padding: '0.75rem', fontWeight: 700 }}>Total Diversion</th>
                            </tr>
                        </thead>
                        <tbody>
                            {summaryData.map((row, idx) => (
                                <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                                    <td style={{ padding: '0.75rem', fontWeight: 600 }}>{row.month}</td>
                                    <td style={{ padding: '0.75rem' }}>{row.foodWaste.toFixed(1)}</td>
                                    <td style={{ padding: '0.75rem' }}>{row.greenWaste.toFixed(1)}</td>
                                    <td style={{ padding: '0.75rem' }}>{row.textileWaste.toFixed(1)}</td>
                                    <td style={{ padding: '0.75rem' }}>{row.recyclables.toFixed(1)}</td>
                                    <td style={{ padding: '0.75rem', fontWeight: 700, color: 'var(--sidebar-primary)' }}>
                                        {(row.foodWaste + row.greenWaste + row.textileWaste + row.recyclables).toFixed(1)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                );
            case 'recycled':
                return (
                    <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                            <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--border)' }}>
                                <th style={{ padding: '0.75rem' }}>Month</th>
                                <th style={{ padding: '0.75rem' }}>Material Separated & Collected</th>
                                <th style={{ padding: '0.75rem' }}>Textile Waste Recycled/Reused</th>
                                <th style={{ padding: '0.75rem' }}>Green Waste Compost (Open Air)</th>
                                <th style={{ padding: '0.75rem' }}>Food Waste Digested (Anaerobic)</th>
                                <th style={{ padding: '0.75rem' }}>Food Waste Compost (Open Air)</th>
                                <th style={{ padding: '0.75rem', fontWeight: 700 }}>Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            {summaryData.map((row, idx) => (
                                <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                                    <td style={{ padding: '0.75rem', fontWeight: 600 }}>{row.month}</td>
                                    <td style={{ padding: '0.75rem' }}>{row.recyclables.toFixed(1)}</td>
                                    <td style={{ padding: '0.75rem' }}>{row.textileWaste.toFixed(1)}</td>
                                    <td style={{ padding: '0.75rem' }}>{row.greenWasteOpenAir.toFixed(1)}</td>
                                    <td style={{ padding: '0.75rem' }}>{row.foodWasteAnaerobic.toFixed(1)}</td>
                                    <td style={{ padding: '0.75rem' }}>{row.foodWasteOpenAir.toFixed(1)}</td>
                                    <td style={{ padding: '0.75rem', fontWeight: 700, color: 'var(--sidebar-primary)' }}>
                                        {(row.recyclables + row.textileWaste + row.greenWasteOpenAir + row.foodWasteAnaerobic + row.foodWasteOpenAir).toFixed(1)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                );
            case 'breakdown':
                return (
                    <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                            <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--border)' }}>
                                <th style={{ padding: '0.75rem' }}>Month</th>
                                <th style={{ padding: '0.75rem' }}>Food Waste Composted (Open Air)</th>
                                <th style={{ padding: '0.75rem' }}>Food Waste Digested (Anaerobic)</th>
                                <th style={{ padding: '0.75rem' }}>Green Waste Composted (Open Air)</th>
                                <th style={{ padding: '0.75rem' }}>Collection of Textile Waste</th>
                                <th style={{ padding: '0.75rem' }}>Collection of Recyclable Materials</th>
                                <th style={{ padding: '0.75rem', fontWeight: 700 }}>Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            {summaryData.map((row, idx) => (
                                <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                                    <td style={{ padding: '0.75rem', fontWeight: 600 }}>{row.month}</td>
                                    <td style={{ padding: '0.75rem' }}>{row.foodWasteOpenAir.toFixed(1)}</td>
                                    <td style={{ padding: '0.75rem' }}>{row.foodWasteAnaerobic.toFixed(1)}</td>
                                    <td style={{ padding: '0.75rem' }}>{row.greenWasteOpenAir.toFixed(1)}</td>
                                    <td style={{ padding: '0.75rem' }}>{row.textileWaste.toFixed(1)}</td>
                                    <td style={{ padding: '0.75rem' }}>{row.recyclables.toFixed(1)}</td>
                                    <td style={{ padding: '0.75rem', fontWeight: 700, color: 'var(--sidebar-primary)' }}>
                                        {(row.foodWasteOpenAir + row.foodWasteAnaerobic + row.greenWasteOpenAir + row.textileWaste + row.recyclables).toFixed(1)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                );
        }
    };

    const renderGraph = () => {
        const tooltipFormatter = (value: number) => [`${value.toFixed(1)} kg`];

        switch (activeMainTab) {
            case 'diversion':
                return (
                    <div style={{ width: '100%', height: 400 }}>
                        <ResponsiveContainer>
                            <BarChart data={summaryData} margin={{ top: 20, right: 30, left: 40, bottom: 20 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                <XAxis dataKey="month" />
                                <YAxis label={{ value: 'Weight (kg)', angle: -90, position: 'insideLeft', offset: -10 }} />
                                <Tooltip formatter={tooltipFormatter} />
                                <Legend />
                                <Bar dataKey="foodWaste" name="Food Waste" fill="#4ade80" stackId="a" minPointSize={2} />
                                <Bar dataKey="greenWaste" name="Green Waste" fill="#22c55e" stackId="a" minPointSize={2} />
                                <Bar dataKey="textileWaste" name="Textile Waste" fill="#6366f1" stackId="a" minPointSize={2} />
                                <Bar dataKey="recyclables" name="Recyclable Materials" fill="#3b82f6" stackId="a" minPointSize={2} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                );
            case 'recycled':
                return (
                    <div style={{ width: '100%', height: 400 }}>
                        <ResponsiveContainer>
                            <BarChart data={summaryData} margin={{ top: 20, right: 30, left: 40, bottom: 20 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                <XAxis dataKey="month" />
                                <YAxis label={{ value: 'Weight (kg)', angle: -90, position: 'insideLeft', offset: -10 }} />
                                <Tooltip formatter={tooltipFormatter} />
                                <Legend />
                                <Bar dataKey="recyclables" name="Waste Material Separated & Collected" fill="#3b82f6" minPointSize={2} />
                                <Bar dataKey="textileWaste" name="Textile Waste Recycled/Reused" fill="#6366f1" minPointSize={2} />
                                <Bar dataKey="greenWasteOpenAir" name="Green Waste Compost (Open Air)" fill="#22c55e" minPointSize={2} />
                                <Bar dataKey="foodWasteAnaerobic" name="Food Waste Digested (Anaerobic)" fill="#10b981" minPointSize={2} />
                                <Bar dataKey="foodWasteOpenAir" name="Food Waste Compost (Open Air)" fill="#4ade80" minPointSize={2} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                );
            case 'breakdown':
                return (
                    <div style={{ width: '100%', height: 400 }}>
                        <ResponsiveContainer>
                            <BarChart data={summaryData} margin={{ top: 20, right: 30, left: 40, bottom: 20 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                <XAxis dataKey="month" />
                                <YAxis label={{ value: 'Weight (kg)', angle: -90, position: 'insideLeft', offset: -10 }} />
                                <Tooltip formatter={tooltipFormatter} />
                                <Legend />
                                <Bar dataKey="foodWasteOpenAir" name="Food Waste Composted (Open Air)" fill="#4ade80" minPointSize={2} />
                                <Bar dataKey="foodWasteAnaerobic" name="Food Waste Digested (Anaerobic)" fill="#10b981" minPointSize={2} />
                                <Bar dataKey="greenWasteOpenAir" name="Green Waste Composted (Open Air)" fill="#22c55e" minPointSize={2} />
                                <Bar dataKey="textileWaste" name="Collection of Textile Waste" fill="#6366f1" minPointSize={2} />
                                <Bar dataKey="recyclables" name="Collection of Recyclable Materials" fill="#3b82f6" minPointSize={2} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                );
        }
    };

    const tabButtonStyle = (isActive: boolean) => ({
        padding: '0.75rem 1.5rem',
        cursor: 'pointer',
        borderBottom: isActive ? '3px solid var(--sidebar-primary)' : '3px solid transparent',
        color: isActive ? 'var(--sidebar-primary)' : 'var(--text)',
        fontWeight: isActive ? 600 : 400,
        backgroundColor: 'transparent',
        borderTop: 'none',
        borderLeft: 'none',
        borderRight: 'none',
        fontSize: '1rem',
        transition: 'all 0.2s ease',
        outline: 'none'
    });

    const subTabButtonStyle = (isActive: boolean) => ({
        padding: '0.4rem 1rem',
        cursor: 'pointer',
        borderRadius: '0.5rem',
        backgroundColor: isActive ? 'var(--sidebar-primary)' : 'transparent',
        color: isActive ? 'white' : 'var(--text)',
        border: isActive ? '1px solid var(--sidebar-primary)' : '1px solid var(--border)',
        fontSize: '0.875rem',
        fontWeight: 500,
        transition: 'all 0.2s ease'
    });

    if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading dashboard data...</div>;

    return (
        <div style={{ padding: '1rem' }}>
            <div style={{ marginBottom: '1.5rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700 }}>Overview</h2>
            </div>

            {/* Stats Overview */}
            <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', 
                gap: '1rem',
                marginBottom: '1.5rem'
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

            {/* Main Visualizations Card */}
            <div className="dashboard-card" style={{ padding: 0, overflow: 'hidden' }}>
                {/* Main Tabs Header */}
                <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', backgroundColor: '#fafafa' }}>
                    <button style={tabButtonStyle(activeMainTab === 'diversion')} onClick={() => setActiveMainTab('diversion')}>
                        Waste Diversion
                    </button>
                    <button style={tabButtonStyle(activeMainTab === 'recycled')} onClick={() => setActiveMainTab('recycled')}>
                        Recycled & Treated
                    </button>
                    <button style={tabButtonStyle(activeMainTab === 'breakdown')} onClick={() => setActiveMainTab('breakdown')}>
                        Monthly Breakdown
                    </button>
                </div>

                <div style={{ padding: '1.5rem' }}>
                    {/* Controls Row: Sub-tabs and Year Filter */}
                    <div style={{ 
                        display: 'flex', 
                        justifyContent: 'space-between', 
                        alignItems: 'center',
                        marginBottom: '2rem',
                        flexWrap: 'wrap',
                        gap: '1rem'
                    }}>
                        {/* Sub-tabs (Table/Graph Toggle) */}
                        <div style={{ display: 'flex', gap: '0.5rem', backgroundColor: '#f1f5f9', padding: '0.25rem', borderRadius: '0.6rem' }}>
                            <button style={subTabButtonStyle(activeSubTab === 'table')} onClick={() => setActiveSubTab('table')}>
                                📊 Table View
                            </button>
                            <button style={subTabButtonStyle(activeSubTab === 'graph')} onClick={() => setActiveSubTab('graph')}>
                                📈 Graphical View
                            </button>
                        </div>

                        {/* Year Filter */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <label htmlFor="year-filter" style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--text)' }}>
                                Filter by Year:
                            </label>
                            <select 
                                id="year-filter"
                                value={selectedYear} 
                                onChange={(e) => setSelectedYear(e.target.value)}
                                style={{
                                    padding: '0.4rem 0.75rem',
                                    borderRadius: '0.5rem',
                                    border: '1px solid var(--border)',
                                    backgroundColor: 'white',
                                    fontSize: '0.875rem',
                                    cursor: 'pointer',
                                    outline: 'none'
                                }}
                            >
                                {years.map(y => <option key={y} value={y}>{y}</option>)}
                            </select>
                        </div>
                    </div>

                    {/* Content Area */}
                    <div style={{ minHeight: '400px' }}>
                        {activeSubTab === 'table' ? (
                            <div style={{ overflowX: 'auto' }}>
                                {renderTable()}
                            </div>
                        ) : (
                            renderGraph()
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;

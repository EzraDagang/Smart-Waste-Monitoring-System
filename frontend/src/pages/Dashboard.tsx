import React, { useMemo, useEffect, useState, useRef } from 'react';
import '../styles/App.css';
import { getSummaryByYear, getAllData } from '../services/dataManagementService.ts';
import { 
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import { toPng } from 'html-to-image';
import { saveAs } from 'file-saver';

type MainTab = 'diversion' | 'recycled' | 'breakdown';
type SubTab = 'table' | 'graph';

const Dashboard: React.FC = () => {
    const [rawSubmissions, setRawSubmissions] = useState<any[]>([]);
    const [summaryData, setSummaryData] = useState<any[]>([]);
    const [selectedYear, setSelectedYear] = useState<string>(new Date().getFullYear().toString());
    const [loading, setLoading] = useState(true);
    
    // Filtering state
    const [selectedCategory, setSelectedCategory] = useState<string>('all');
    
    // Refs for export
    const chartRef = useRef<HTMLDivElement>(null);
    const tableRef = useRef<HTMLDivElement>(null);

    // Tab State
    const [activeMainTab, setActiveMainTab] = useState<MainTab>('diversion');
    const [activeSubTab, setActiveSubTab] = useState<SubTab>('table');

    const years = ['2020', '2021', '2022', '2023', '2024', '2025', '2026'];

    const categories = useMemo(() => {
        switch (activeMainTab) {
            case 'diversion':
                return [
                    { key: 'foodWaste', label: 'Food Waste' },
                    { key: 'greenWaste', label: 'Green Waste' },
                    { key: 'textileWaste', label: 'Textile Waste' },
                    { key: 'recyclables', label: 'Recyclable Materials' }
                ];
            case 'recycled':
                return [
                    { key: 'recyclables', label: 'Material Separated & Collected' },
                    { key: 'textileWaste', label: 'Textile Waste Recycled/Reused' },
                    { key: 'greenWasteOpenAir', label: 'Green Waste Compost (Open Air)' },
                    { key: 'foodWasteAnaerobic', label: 'Food Waste Digested (Anaerobic)' },
                    { key: 'foodWasteOpenAir', label: 'Food Waste Compost (Open Air)' }
                ];
            case 'breakdown':
                return [
                    { key: 'foodWasteOpenAir', label: 'Food Waste Composted (Open Air)' },
                    { key: 'foodWasteAnaerobic', label: 'Food Waste Digested (Anaerobic)' },
                    { key: 'greenWasteOpenAir', label: 'Green Waste Composted (Open Air)' },
                    { key: 'textileWaste', label: 'Collection of Textile Waste' },
                    { key: 'recyclables', label: 'Collection of Recyclable Materials' }
                ];
            default: return [];
        }
    }, [activeMainTab]);

    // Reset category when tab changes
    useEffect(() => {
        setSelectedCategory('all');
    }, [activeMainTab]);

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

    const handleDownloadPNG = async () => {
        if (chartRef.current === null) return;
        
        try {
            const dataUrl = await toPng(chartRef.current, { 
                backgroundColor: '#ffffff',
                cacheBust: true,
                height: chartRef.current.scrollHeight + 40,
                style: {
                    padding: '30px'
                }
            });
            saveAs(dataUrl, `dashboard-${activeMainTab}-${selectedYear}.png`);
        } catch (err) {
            console.error('Failed to export PNG:', err);
            alert('Failed to export image. Please try again.');
        }
    };

    const handleCopyTable = async () => {
        if (tableRef.current === null) return;

        try {
            const tableHtml = tableRef.current.innerHTML;
            const blob = new Blob([tableHtml], { type: 'text/html' });
            
            // For MS Word compatibility, we provide both HTML and plain text
            const data = [new ClipboardItem({
                'text/html': blob,
                'text/plain': new Blob([tableRef.current.innerText], { type: 'text/plain' })
            })];

            await navigator.clipboard.write(data);
            alert('Table copied to clipboard!');
        } catch (err) {
            console.error('Failed to copy table:', err);
            alert('Failed to copy table.');
        }
    };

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

    const getActiveTitle = () => {
        let baseTitle = '';
        switch (activeMainTab) {
            case 'diversion': baseTitle = 'Waste Diversion Overview'; break;
            case 'recycled': baseTitle = 'Recycled & Treated Waste'; break;
            case 'breakdown': baseTitle = 'Monthly Waste Breakdown'; break;
        }
        
        if (selectedCategory !== 'all') {
            const catLabel = categories.find(c => c.key === selectedCategory)?.label;
            return `${baseTitle} (${catLabel})`;
        }
        return baseTitle;
    };

    const renderTable = () => {
        const title = `${getActiveTitle()} - ${selectedYear}`;
        
        const columnKeys = categories.map(c => c.key);
        
        const totals = columnKeys.reduce((acc, key) => {
            acc[key] = summaryData.reduce((sum, row) => sum + (row[key] || 0), 0);
            return acc;
        }, {} as Record<string, number>);

        const grandTotal = Object.values(totals).reduce((sum, val) => sum + val, 0);

        const renderHeader = () => (
            <thead>
                <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--border)' }}>
                    <th style={{ padding: '0.6rem', fontSize: '0.9rem' }}>Month ({selectedYear})</th>
                    {categories.map((cat, i) => (
                        <th key={i} style={{ padding: '0.6rem', fontSize: '0.9rem' }}>{cat.label} (kg)</th>
                    ))}
                    <th style={{ padding: '0.6rem', fontWeight: 700, fontSize: '0.9rem' }}>Total (kg)</th>
                </tr>
            </thead>
        );

        return (
            <>
                <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                    {renderHeader()}
                    <tbody>
                        {summaryData.map((row, idx) => {
                            const rowTotal = columnKeys.reduce((sum, key) => sum + (row[key] || 0), 0);
                            return (
                                <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                                    <td style={{ padding: '0.6rem', fontWeight: 600, fontSize: '0.9rem' }}>{row.month}</td>
                                    {columnKeys.map(key => (
                                        <td key={key} style={{ padding: '0.6rem', fontSize: '0.9rem' }}>{row[key].toFixed(1)}</td>
                                    ))}
                                    <td style={{ padding: '0.6rem', fontWeight: 700, color: 'var(--sidebar-primary)', fontSize: '0.9rem' }}>
                                        {rowTotal.toFixed(1)}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                    <tfoot>
                        <tr style={{ backgroundColor: '#f8fafc', fontWeight: 700 }}>
                            <td style={{ padding: '0.6rem', fontSize: '0.9rem' }}>TOTAL</td>
                            {columnKeys.map(key => (
                                <td key={key} style={{ padding: '0.6rem', fontSize: '0.9rem' }}>{totals[key].toFixed(1)}</td>
                            ))}
                            <td style={{ padding: '0.6rem', color: 'var(--sidebar-primary)', fontSize: '0.9rem' }}>
                                {grandTotal.toFixed(1)}
                            </td>
                        </tr>
                    </tfoot>
                </table>
                <div style={{ marginTop: '1rem', fontWeight: 700, textAlign: 'center', fontSize: '1rem', color: 'var(--text)' }}>
                    {title}
                </div>
            </>
        );
    };

    const renderGraph = () => {
        const title = `${getActiveTitle()} - ${selectedYear}`;

        const chartHeader = (
            <div style={{ marginBottom: '1rem', textAlign: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text)' }}>{title}</h3>
            </div>
        );

        const colors = [
            "#3b82f6", // Blue
            "#f59e0b", // Amber/Orange
            "#10b981", // Emerald/Green
            "#8b5cf6", // Violet/Purple
            "#f43f5e", // Rose/Red
            "#06b6d4"  // Cyan
        ];

        const CustomTooltip = ({ active, payload, label }: any) => {
            if (active && payload && payload.length) {
                const total = payload.reduce((sum: number, entry: any) => sum + (entry.value || 0), 0);
                return (
                    <div style={{ 
                        backgroundColor: 'rgba(255, 255, 255, 0.96)', 
                        padding: '0.75rem', 
                        border: '1px solid var(--border)', 
                        borderRadius: '0.5rem',
                        boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                        fontSize: '0.85rem'
                    }}>
                        <p style={{ margin: '0 0 0.5rem 0', fontWeight: 700, color: 'var(--text)' }}>{label}</p>
                        {payload.map((entry: any, index: number) => (
                            <div key={index} style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', marginBottom: '0.25rem' }}>
                                <span style={{ color: entry.color }}>{entry.name}:</span>
                                <span style={{ fontWeight: 600 }}>{entry.value.toFixed(1)} kg</span>
                            </div>
                        ))}
                        {selectedCategory === 'all' && (
                            <div style={{ 
                                marginTop: '0.5rem', 
                                paddingTop: '0.5rem', 
                                borderTop: '1px solid var(--border)', 
                                display: 'flex', 
                                justifyContent: 'space-between',
                                fontWeight: 700,
                                color: 'var(--sidebar-primary)'
                            }}>
                                <span>Total Weight:</span>
                                <span>{total.toFixed(1)} kg</span>
                            </div>
                        )}
                    </div>
                );
            }
            return null;
        };

        return (
            <div style={{ width: '100%', height: 'calc(100vh - 330px)', minHeight: '300px' }}>
                {chartHeader}
                <ResponsiveContainer width="100%" height="90%">
                    <BarChart data={summaryData} margin={{ top: 10, right: 30, left: 40, bottom: 60 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                        <YAxis label={{ value: 'Weight (kg)', angle: -90, position: 'insideLeft', offset: -10, style: { fontSize: 11 } }} tick={{ fontSize: 11 }} />
                        <Tooltip content={<CustomTooltip />} />
                        <Legend wrapperStyle={{ fontSize: 11, paddingTop: 20 }} />
                        {categories.map((cat, index) => {
                            if (selectedCategory !== 'all' && selectedCategory !== cat.key) return null;
                            return (
                                <Bar 
                                    key={cat.key}
                                    dataKey={cat.key} 
                                    name={cat.label} 
                                    fill={colors[index % colors.length]} 
                                    stackId="a"
                                    minPointSize={2} 
                                />
                            );
                        })}
                    </BarChart>
                </ResponsiveContainer>
            </div>
        );
    };

    const tabButtonStyle = (isActive: boolean) => ({
        padding: '0.6rem 1.25rem',
        cursor: 'pointer',
        borderBottom: isActive ? '3px solid var(--sidebar-primary)' : '3px solid transparent',
        color: isActive ? 'var(--sidebar-primary)' : 'var(--text)',
        fontWeight: isActive ? 600 : 400,
        backgroundColor: 'transparent',
        borderTop: 'none',
        borderLeft: 'none',
        borderRight: 'none',
        fontSize: '0.95rem',
        transition: 'all 0.2s ease',
        outline: 'none'
    });

    const subTabButtonStyle = (isActive: boolean) => ({
        padding: '0.35rem 0.8rem',
        cursor: 'pointer',
        borderRadius: '0.5rem',
        backgroundColor: isActive ? 'var(--sidebar-primary)' : 'transparent',
        color: isActive ? 'white' : 'var(--text)',
        border: isActive ? '1px solid var(--sidebar-primary)' : '1px solid var(--border)',
        fontSize: '0.85rem',
        fontWeight: 500,
        transition: 'all 0.2s ease'
    });

    const exportButtonStyle = {
        padding: '0.35rem 0.75rem',
        cursor: 'pointer',
        borderRadius: '0.5rem',
        backgroundColor: 'white',
        color: 'var(--sidebar-primary)',
        border: '1px solid var(--sidebar-primary)',
        fontSize: '0.85rem',
        fontWeight: 500,
        display: 'flex',
        alignItems: 'center',
        gap: '0.4rem',
        transition: 'all 0.2s ease'
    };

    if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading dashboard data...</div>;

    return (
        <div style={{ padding: '0.75rem' }}>
            <div style={{ marginBottom: '1rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 700 }}>Overview</h2>
            </div>

            {/* Stats Overview */}
            <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', 
                gap: '0.75rem',
                marginBottom: '1rem'
            }}>
                {metrics.map((stat, index) => (
                    <div key={index} className="dashboard-card" style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '0.75rem',
                        padding: '0.6rem 0.8rem',
                        margin: 0
                    }}>
                        <div style={{ 
                            fontSize: '1.25rem', 
                            backgroundColor: 'var(--accent-bg)', 
                            padding: '0.4rem', 
                            borderRadius: '0.6rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '36px',
                            height: '36px'
                        }}>
                            {stat.icon}
                        </div>
                        <div>
                            <p style={{ margin: 0, opacity: 0.7, fontSize: '0.7rem', fontWeight: 500 }}>{stat.label}</p>
                            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>{stat.value}</h3>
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

                <div style={{ padding: '1rem' }}>
                    {/* Controls Row: Sub-tabs and Year Filter */}
                    <div style={{ 
                        display: 'flex', 
                        justifyContent: 'space-between', 
                        alignItems: 'center',
                        marginBottom: '1.25rem',
                        flexWrap: 'wrap',
                        gap: '0.75rem'
                    }}>
                        {/* Left Side: Sub-tabs and Export */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <div style={{ display: 'flex', gap: '0.4rem', backgroundColor: '#f1f5f9', padding: '0.2rem', borderRadius: '0.5rem' }}>
                                <button style={subTabButtonStyle(activeSubTab === 'table')} onClick={() => setActiveSubTab('table')}>
                                    📊 Table
                                </button>
                                <button style={subTabButtonStyle(activeSubTab === 'graph')} onClick={() => setActiveSubTab('graph')}>
                                    📈 Graph
                                </button>
                            </div>

                            {activeSubTab === 'graph' ? (
                                <button style={exportButtonStyle} onClick={handleDownloadPNG}>
                                    📷 Export
                                </button>
                            ) : (
                                <button style={exportButtonStyle} onClick={handleCopyTable}>
                                    📋 Copy
                                </button>
                            )}
                            
                            {/* Category Filter for Graph */}
                            {activeSubTab === 'graph' && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <label style={{ fontSize: '0.8rem', fontWeight: 500 }}>Category:</label>
                                    <select 
                                        value={selectedCategory} 
                                        onChange={(e) => setSelectedCategory(e.target.value)}
                                        style={{
                                            padding: '0.3rem 0.6rem',
                                            borderRadius: '0.5rem',
                                            border: '1px solid var(--border)',
                                            fontSize: '0.8rem'
                                        }}
                                    >
                                        <option value="all">All Categories</option>
                                        {categories.map(cat => (
                                            <option key={cat.key} value={cat.key}>{cat.label}</option>
                                        ))}
                                    </select>
                                </div>
                            )}
                        </div>

                        {/* Right Side: Year Filter */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <label htmlFor="year-filter" style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text)' }}>
                                Year:
                            </label>
                            <select 
                                id="year-filter"
                                value={selectedYear} 
                                onChange={(e) => setSelectedYear(e.target.value)}
                                style={{
                                    padding: '0.3rem 0.6rem',
                                    borderRadius: '0.5rem',
                                    border: '1px solid var(--border)',
                                    backgroundColor: 'white',
                                    fontSize: '0.8rem',
                                    cursor: 'pointer',
                                    outline: 'none'
                                }}
                            >
                                {years.map(y => <option key={y} value={y}>{y}</option>)}
                            </select>
                        </div>
                    </div>

                    {/* Content Area */}
                    <div style={{ minHeight: '300px' }}>
                        {activeSubTab === 'table' ? (
                            <div ref={tableRef} style={{ overflowX: 'auto' }}>
                                {renderTable()}
                            </div>
                        ) : (
                            <div ref={chartRef} style={{ backgroundColor: 'white' }}>
                                {renderGraph()}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;

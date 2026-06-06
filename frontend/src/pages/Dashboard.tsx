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
    
    // Refs for export
    const chartRef = useRef<HTMLDivElement>(null);
    const tableRef = useRef<HTMLDivElement>(null);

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

    const handleDownloadPNG = async () => {
        if (chartRef.current === null) return;
        
        try {
            const dataUrl = await toPng(chartRef.current, { 
                backgroundColor: '#ffffff',
                cacheBust: true,
                style: {
                    padding: '20px'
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
            alert('Table copied to clipboard! You can now paste it directly into Microsoft Word.');
        } catch (err) {
            console.error('Failed to copy table:', err);
            alert('Failed to copy table. Your browser might not support this feature.');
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
        switch (activeMainTab) {
            case 'diversion': return 'Waste Diversion Overview';
            case 'recycled': return 'Recycled & Treated Waste';
            case 'breakdown': return 'Monthly Waste Breakdown';
            default: return '';
        }
    };

    const renderTable = () => {
        const title = `${getActiveTitle()} - ${selectedYear}`;
        
        const renderHeader = (headers: string[]) => (
            <thead>
                <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--border)' }}>
                    <th style={{ padding: '0.75rem' }}>Month ({selectedYear})</th>
                    {headers.map((h, i) => (
                        <th key={i} style={{ padding: '0.75rem' }}>{h} (kg)</th>
                    ))}
                    <th style={{ padding: '0.75rem', fontWeight: 700 }}>Total (kg)</th>
                </tr>
            </thead>
        );

        switch (activeMainTab) {
            case 'diversion':
                return (
                    <>
                        <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                            {renderHeader(['Food Waste', 'Green Waste', 'Textile Waste', 'Recyclable Materials'])}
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
                        <div style={{ marginTop: '1.5rem', fontWeight: 700, textAlign: 'center', fontSize: '1.1rem', color: 'var(--text)' }}>
                            {title}
                        </div>
                    </>
                );
            case 'recycled':
                return (
                    <>
                        <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                            {renderHeader(['Material Separated & Collected', 'Textile Waste Recycled/Reused', 'Green Waste Compost (Open Air)', 'Food Waste Digested (Anaerobic)', 'Food Waste Compost (Open Air)'])}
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
                        <div style={{ marginTop: '1.5rem', fontWeight: 700, textAlign: 'center', fontSize: '1.1rem', color: 'var(--text)' }}>
                            {title}
                        </div>
                    </>
                );
            case 'breakdown':
                return (
                    <>
                        <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                            {renderHeader(['Food Waste Composted (Open Air)', 'Food Waste Digested (Anaerobic)', 'Green Waste Composted (Open Air)', 'Collection of Textile Waste', 'Collection of Recyclable Materials'])}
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
                        <div style={{ marginTop: '1.5rem', fontWeight: 700, textAlign: 'center', fontSize: '1.1rem', color: 'var(--text)' }}>
                            {title}
                        </div>
                    </>
                );
        }
    };

    const renderGraph = () => {
        const tooltipFormatter = (value: number) => [`${value.toFixed(1)} kg`];
        const title = `${getActiveTitle()} - ${selectedYear}`;

        const chartHeader = (
            <div style={{ marginBottom: '1.5rem', textAlign: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: 'var(--text)' }}>{title}</h3>
            </div>
        );

        switch (activeMainTab) {
            case 'diversion':
                return (
                    <div style={{ width: '100%', height: 450 }}>
                        {chartHeader}
                        <ResponsiveContainer width="100%" height={400}>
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
                    <div style={{ width: '100%', height: 450 }}>
                        {chartHeader}
                        <ResponsiveContainer width="100%" height={400}>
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
                    <div style={{ width: '100%', height: 450 }}>
                        {chartHeader}
                        <ResponsiveContainer width="100%" height={400}>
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

    const exportButtonStyle = {
        padding: '0.4rem 0.75rem',
        cursor: 'pointer',
        borderRadius: '0.5rem',
        backgroundColor: 'white',
        color: 'var(--sidebar-primary)',
        border: '1px solid var(--sidebar-primary)',
        fontSize: '0.875rem',
        fontWeight: 500,
        display: 'flex',
        alignItems: 'center',
        gap: '0.4rem',
        transition: 'all 0.2s ease'
    };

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
                        {/* Left Side: Sub-tabs and Export */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                            <div style={{ display: 'flex', gap: '0.5rem', backgroundColor: '#f1f5f9', padding: '0.25rem', borderRadius: '0.6rem' }}>
                                <button style={subTabButtonStyle(activeSubTab === 'table')} onClick={() => setActiveSubTab('table')}>
                                    📊 Table View
                                </button>
                                <button style={subTabButtonStyle(activeSubTab === 'graph')} onClick={() => setActiveSubTab('graph')}>
                                    📈 Graphical View
                                </button>
                            </div>

                            {activeSubTab === 'graph' ? (
                                <button style={exportButtonStyle} onClick={handleDownloadPNG}>
                                    📷 Export as PNG
                                </button>
                            ) : (
                                <button style={exportButtonStyle} onClick={handleCopyTable}>
                                    📋 Copy Table
                                </button>
                            )}
                        </div>

                        {/* Right Side: Year Filter */}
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

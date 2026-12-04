import { selectDashboardSummary } from '../utils/dashboardSummary';
import type { DashboardCategoryKey, DashboardSummary } from '../types/dashboardSummary';
import React, { useMemo, useEffect, useState, useRef } from 'react';
import '../styles/App.css';
import { getSummaryByYear, getAllData } from '../services/dataManagementService.ts';
import {BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer} from 'recharts';
import { toPng } from 'html-to-image';
import { saveAs } from 'file-saver';
import { useNotification } from '../context/NotificationContext';

type MainTab = 'diversion' | 'recycled' | 'breakdown';
type SubTab = 'table' | 'graph';

const Dashboard: React.FC = () => {
    const { showToast, showModal } = useNotification();
    const [rawSubmissions, setRawSubmissions] = useState<any[]>([]);
    const [summary, setSummary] = useState<DashboardSummary | null>(null);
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

    const categories = useMemo<{ key: DashboardCategoryKey; label: string }[]>(() => {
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

    const visibleCategories = categories.filter(c => selectedCategory === 'all' || c.key === selectedCategory);
    const view = selectDashboardSummary(summary, activeMainTab, selectedCategory);
    const summaryData = view.months;
    const [summaryError, setSummaryError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        getAllData().then(result => {
            if (!cancelled) setRawSubmissions(result.data || []);
        }).catch(err => console.error('Failed to fetch overview data:', err));
        return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setSummaryError(null);
        getSummaryByYear(selectedYear)
            .then(result => { if (!cancelled) setSummary(result); })
            .catch(err => { if (!cancelled) { setSummary(null); setSummaryError(err.message || 'Failed to load dashboard data.'); } })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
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
            showModal({
                title: 'Export Failed',
                message: 'Failed to export image. Please try again.',
                type: 'error'
            });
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
            showToast('Table copied to clipboard!');
        } catch (err) {
            console.error('Failed to copy table:', err);
            showModal({
                title: 'Copy Failed',
                message: 'Failed to copy table.',
                type: 'error'
            });
        }
    };

    const metrics = useMemo(() => {
        if (rawSubmissions.length === 0) return [
            { label: 'Total Submissions', value: '0', icon: '' },
            { label: 'Pending Reviews', value: '0', icon: '' },
            { label: 'Active PTJs', value: '0', icon: '' },
        ];

        const totalSubmissions = rawSubmissions.length;
        const pendingReviews = rawSubmissions.filter(d => d.status === 'Pending').length;
        const activePTJs = new Set(rawSubmissions.map(d => d.submitted_by)).size;

        return [
            { label: 'Total Submissions', value: totalSubmissions.toString(), icon: '' },
            { label: 'Pending Reviews', value: pendingReviews.toString(), icon: '' },
            { label: 'Active PTJs', value: activePTJs.toString(), icon: '' },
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
        
        const columnKeys = visibleCategories.map(c => c.key);
        const totals = view.categories;
        const grandTotal = view.grandTotal;

        const renderHeader = () => (
            <thead>
                <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--border)' }}>
                    <th style={{ padding: '0.6rem', fontSize: '0.9rem' }}>Month ({selectedYear})</th>
                    {visibleCategories.map((cat, i) => (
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
                            const rowTotal = row.totalWeight;
                            return (
                                <tr key={idx} style={{ borderBottom: '1px solid var(--border)' }}>
                                    <td style={{ padding: '0.6rem', fontWeight: 600, fontSize: '0.9rem' }}>{row.month}</td>
                                    {columnKeys.map(key => (
                                        <td key={key} style={{ padding: '0.6rem', fontSize: '0.9rem' }}>{row[key].toFixed(2)}</td>
                                    ))}
                                    <td style={{ padding: '0.6rem', fontWeight: 700, color: 'var(--sidebar-primary)', fontSize: '0.9rem' }}>
                                        {rowTotal.toFixed(2)}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                    <tfoot>
                        <tr style={{ backgroundColor: '#f8fafc', fontWeight: 700 }}>
                            <td style={{ padding: '0.6rem', fontSize: '0.9rem' }}>TOTAL</td>
                            {columnKeys.map(key => (
                                <td key={key} style={{ padding: '0.6rem', fontSize: '0.9rem' }}>{(totals[key] ?? 0).toFixed(2)}</td>
                            ))}
                            <td style={{ padding: '0.6rem', color: 'var(--sidebar-primary)', fontSize: '0.9rem' }}>
                                {grandTotal.toFixed(2)}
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
                const total: number = payload[0].payload.totalWeight;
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
                                <span style={{ fontWeight: 600 }}>{entry.value.toFixed(2)} kg</span>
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
                                <span>{total.toFixed(2)} kg</span>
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
                        <YAxis tickFormatter={(value: number) => value.toFixed(2)} label={{ value: 'Weight (kg)', angle: -90, position: 'insideLeft', offset: -10, style: { fontSize: 11 } }} tick={{ fontSize: 11 }} />
                        <Tooltip content={<CustomTooltip />} />
                        <Legend wrapperStyle={{ fontSize: 11, paddingTop: 20 }} />
                        {visibleCategories.map((cat, index) => {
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
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', 
                gap: '0.5rem',
                marginBottom: '0.75rem'
            }}>
                {metrics.map((stat, index) => (
                    <div key={index} className="dashboard-card" style={{ 
                        display: 'flex', 
                        flexDirection: 'column',
                        padding: '0.4rem 0.75rem',
                        margin: 0,
                        borderLeft: '3px solid var(--sidebar-primary)',
                        justifyContent: 'center'
                    }}>
                        <p style={{ margin: 0, color: '#64748b', fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{stat.label}</p>
                        <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-h)' }}>{stat.value}</h3>
                    </div>
                ))}
            </div>

            {/* Main Visualizations Card */}
            <div className="dashboard-card" style={{ padding: 0, overflow: 'hidden' }}>
                {/* Main Tabs Header */}
                <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', backgroundColor: '#fafafa' }}>
                    <button style={tabButtonStyle(activeMainTab === 'diversion')} onClick={() => { setActiveMainTab('diversion'); setSelectedCategory('all'); }}>
                        Waste Diversion
                    </button>
                    <button style={tabButtonStyle(activeMainTab === 'recycled')} onClick={() => { setActiveMainTab('recycled'); setSelectedCategory('all'); }}>
                        Recycled & Treated
                    </button>
                    <button style={tabButtonStyle(activeMainTab === 'breakdown')} onClick={() => { setActiveMainTab('breakdown'); setSelectedCategory('all'); }}>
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
                                    Table
                                </button>
                                <button style={subTabButtonStyle(activeSubTab === 'graph')} onClick={() => setActiveSubTab('graph')}>
                                    Graph
                                </button>
                            </div>

                            {activeSubTab === 'graph' ? (
                                <button style={exportButtonStyle} onClick={handleDownloadPNG}>
                                    Export
                                </button>
                            ) : (
                                <button style={exportButtonStyle} onClick={handleCopyTable}>
                                    Copy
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
                        {summaryError ? <p role="alert">{summaryError}</p> : activeSubTab === 'table' ? (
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

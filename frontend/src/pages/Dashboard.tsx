import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { useSessionStorageState } from '../hooks/useSessionStorageState';
import { dashboardFreshTime, dashboardKeys } from '../utils/dashboardCache';
import { selectDashboardSummary, wasteDiversionCategories } from '../utils/dashboardSummary';
import type { DashboardCategoryKey } from '../types/dashboardSummary';
import React, { useMemo, useState, useRef } from 'react';
import '../styles/App.css';
import '../styles/dashboard.css';
import { getSummaryByYear, getAllData } from '../services/dataManagementService.ts';
import { getPtjCount } from '../services/userService.ts';
import {BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer} from 'recharts';
import { toPng } from 'html-to-image';
import { saveAs } from 'file-saver';
import { useNotification } from '../context/NotificationContext';

type MainTab = 'diversion' | 'recycled' | 'breakdown';
type SubTab = 'table' | 'graph';

const categoryColors: Record<DashboardCategoryKey, string> = {
    recyclables: '#3b82f6',
    textileWaste: '#f59e0b',
    greenWaste: '#10b981',
    greenWasteOpenAir: '#10b981',
    foodWasteAnaerobic: '#8b5cf6',
    foodWasteOpenAir: '#f43f5e',
    foodWaste: '#06b6d4',
};

const Dashboard: React.FC = () => {
    const { showToast, showModal } = useNotification();
    const { user, role } = useAuth();
    const viewKey = `dashboard.view.${user?.id}`;
    const [selectedYear, setSelectedYear] = useSessionStorageState(`${viewKey}.year`, new Date().getFullYear().toString());
    const scope = [user?.id, role];
    const queryOptions = { enabled: Boolean(user && role), staleTime: dashboardFreshTime };
    const overview = useQuery({
        ...queryOptions,
        queryKey: [...dashboardKeys.waste, ...scope, 'overview'],
        queryFn: async () => {
            const result = await getAllData();
            const rows: { status: string }[] = result.data ?? [];
            return { total: rows.length, pending: rows.filter(row => row.status === 'Pending').length };
        },
    });
    const ptjs = useQuery({
        ...queryOptions,
        queryKey: [...dashboardKeys.accounts, ...scope],
        queryFn: getPtjCount,
    });
    const yearlySummary = useQuery({
        ...queryOptions,
        queryKey: [...dashboardKeys.waste, ...scope, 'summary', selectedYear],
        queryFn: () => getSummaryByYear(selectedYear),
    });
    
    // Filtering state
    const [selectedCategory, setSelectedCategory] = useSessionStorageState(`${viewKey}.category`, 'all');
    
    // Refs for export
    const chartRef = useRef<HTMLDivElement>(null);
    const tableRef = useRef<HTMLDivElement>(null);

    // Tab State
    const [activeMainTab, setActiveMainTab] = useState<MainTab>('diversion');
    const [activeSubTab, setActiveSubTab] = useSessionStorageState<SubTab>(`${viewKey}.view`, 'table');

    const years = ['2020', '2021', '2022', '2023', '2024', '2025', '2026'];

    const categories = useMemo<{ key: DashboardCategoryKey; label: string }[]>(() => {
        switch (activeMainTab) {
            case 'diversion':
                return wasteDiversionCategories;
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
    const view = selectDashboardSummary(yearlySummary.data ?? null, activeMainTab, selectedCategory);
    const summaryData = view.months;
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

    const metrics = [
        { label: 'Total Submissions', value: overview.data?.total ?? '—' },
        { label: 'Pending Reviews', value: overview.data?.pending ?? '—' },
        { label: 'Active PTJs', value: ptjs.data?.count ?? '—' },
    ];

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
                    <th style={{ padding: 'var(--dashboard-cell-padding, 0.6rem) 0.6rem', fontSize: '0.9rem' }}>Month ({selectedYear})</th>
                    {visibleCategories.map((cat, i) => (
                        <th key={i} style={{ padding: 'var(--dashboard-cell-padding, 0.6rem) 0.6rem', fontSize: '0.9rem' }}>{cat.label} (kg)</th>
                    ))}
                    <th style={{ padding: 'var(--dashboard-cell-padding, 0.6rem) 0.6rem', fontWeight: 700, fontSize: '0.9rem' }}>Total (kg)</th>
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
                                    <td style={{ padding: 'var(--dashboard-cell-padding, 0.6rem) 0.6rem', fontWeight: 600, fontSize: '0.9rem' }}>{row.month}</td>
                                    {columnKeys.map(key => (
                                        <td key={key} style={{ padding: 'var(--dashboard-cell-padding, 0.6rem) 0.6rem', fontSize: '0.9rem' }}>{row[key].toFixed(2)}</td>
                                    ))}
                                    <td style={{ padding: 'var(--dashboard-cell-padding, 0.6rem) 0.6rem', fontWeight: 700, color: 'var(--sidebar-primary)', fontSize: '0.9rem' }}>
                                        {rowTotal.toFixed(2)}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                    <tfoot>
                        <tr style={{ backgroundColor: '#f8fafc', fontWeight: 700 }}>
                            <td style={{ padding: 'var(--dashboard-cell-padding, 0.6rem) 0.6rem', fontSize: '0.9rem' }}>TOTAL</td>
                            {columnKeys.map(key => (
                                <td key={key} style={{ padding: 'var(--dashboard-cell-padding, 0.6rem) 0.6rem', fontSize: '0.9rem' }}>{(totals[key] ?? 0).toFixed(2)}</td>
                            ))}
                            <td style={{ padding: 'var(--dashboard-cell-padding, 0.6rem) 0.6rem', color: 'var(--sidebar-primary)', fontSize: '0.9rem' }}>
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
            <>
                {chartHeader}
                <div className="dashboard-chart-plot">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={summaryData} margin={{ top: 10, right: 30, left: 40, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                            <YAxis tickFormatter={(value: number) => value.toFixed(2)} label={{ value: 'Weight (kg)', angle: -90, position: 'insideLeft', offset: -10, style: { fontSize: 11 } }} tick={{ fontSize: 11 }} />
                            <Tooltip content={<CustomTooltip />} />
                            <Legend wrapperStyle={{ fontSize: 11, paddingTop: 20 }} />
                            {visibleCategories.map(cat => {
                                if (selectedCategory !== 'all' && selectedCategory !== cat.key) return null;
                                return (
                                    <Bar
                                        key={cat.key}
                                        dataKey={cat.key}
                                        name={cat.label}
                                        fill={categoryColors[cat.key]}
                                        stackId="a"
                                        minPointSize={2}
                                    />
                                );
                            })}
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </>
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

    if (yearlySummary.isPending) return <div className="dashboard-loading" style={{ padding: '2rem', textAlign: 'center' }}>Loading dashboard data...</div>;

    return (
        <div className="dashboard-overview">
            {/* Stats Overview */}
            <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', 
                gap: '0.5rem'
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
            <div className="dashboard-card dashboard-report">
                {/* Main Tabs Header */}
                <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', backgroundColor: '#fafafa' }}>
                    <button style={tabButtonStyle(activeMainTab === 'diversion')} onClick={() => { setActiveMainTab('diversion'); setSelectedCategory('all'); }}>
                        Waste Diversion
                    </button>
                    <button hidden disabled style={tabButtonStyle(activeMainTab === 'recycled')} onClick={() => { setActiveMainTab('recycled'); setSelectedCategory('all'); }}>
                        Recycled & Treated
                    </button>
                    <button hidden disabled style={tabButtonStyle(activeMainTab === 'breakdown')} onClick={() => { setActiveMainTab('breakdown'); setSelectedCategory('all'); }}>
                        Monthly Breakdown
                    </button>
                </div>

                <div className="dashboard-report-body">
                    {yearlySummary.data && (
                        <section className="dashboard-category-totals" aria-label={`Yearly category totals for ${selectedYear}`}>
                            {visibleCategories.map(category => (
                                <div key={category.key} className="dashboard-category-total" style={{
                                    borderLeftColor: categoryColors[category.key],
                                    backgroundColor: `color-mix(in srgb, ${categoryColors[category.key]} 7%, var(--card))`
                                }}>
                                    <span>{category.label}</span>
                                    <small className="dashboard-category-total-caption">Yearly total</small>
                                    <strong>{(view.categories[category.key] ?? 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <small>kg</small></strong>
                                </div>
                            ))}
                        </section>
                    )}
                    {/* Controls Row: Sub-tabs and Year Filter */}
                    <div style={{ 
                        display: 'flex', 
                        justifyContent: 'space-between', 
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '0.75rem'
                    }}>
                        {/* Left Side: Sub-tabs and Export */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', minWidth: 0 }}>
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
                            
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <label htmlFor="dashboard-category" style={{ fontSize: '0.8rem', fontWeight: 500 }}>Category:</label>
                                <select
                                    id="dashboard-category"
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
                    <div className="dashboard-report-content">
                        {yearlySummary.isError && !yearlySummary.data ? <p role="alert">{yearlySummary.error.message}</p> : activeSubTab === 'table' ? (
                            <div ref={tableRef} style={{ overflowX: 'auto' }}>
                                {renderTable()}
                            </div>
                        ) : (
                            <div ref={chartRef} className="dashboard-chart">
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

import { normalizePublicDashboardCategories, normalizePublicDashboardTabs, selectDashboardSummary, wasteDiversionCategories } from '../utils/dashboardSummary';
import type { DashboardBreakdownSelection, DashboardCategoryKey, DashboardSummary } from '../types/dashboardSummary';
import React, { useMemo, useEffect, useState, useRef } from 'react';
import '../styles/App.css';
import { getSummaryByYear } from '../services/dataManagementService.ts';
import { getConfig } from '../services/configService';
import { 
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import { toPng } from 'html-to-image';
import { saveAs } from 'file-saver';
import { useNotification } from '../context/NotificationContext';

type MainTab = 'diversion' | 'recycled' | 'breakdown';
type SubTab = 'table' | 'graph';

const CATEGORIES_DATA: Record<MainTab, { key: DashboardCategoryKey; label: string }[]> = {
    diversion: wasteDiversionCategories,
    recycled: [
        { key: 'recyclables', label: 'Material Separated & Collected' },
        { key: 'textileWaste', label: 'Textile Waste Recycled/Reused' },
        { key: 'greenWasteOpenAir', label: 'Green Waste Compost (Open Air)' },
        { key: 'foodWasteAnaerobic', label: 'Food Waste Digested (Anaerobic)' },
        { key: 'foodWasteOpenAir', label: 'Food Waste Compost (Open Air)' }
    ],
    breakdown: [
        { key: 'foodWasteOpenAir', label: 'Food Waste Composted (Open Air)' },
        { key: 'foodWasteAnaerobic', label: 'Food Waste Digested (Anaerobic)' },
        { key: 'greenWasteOpenAir', label: 'Green Waste Composted (Open Air)' },
        { key: 'textileWaste', label: 'Collection of Textile Waste' },
        { key: 'recyclables', label: 'Collection of Recyclable Materials' }
    ]
};

const PublicDashboard: React.FC = () => {
    const { showToast } = useNotification();
    const [config, setConfig] = useState<any>(null);
    const [summary, setSummary] = useState<DashboardSummary | null>(null);
    const [selectedYear, setSelectedYear] = useState<string>(new Date().getFullYear().toString());
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    
    const [selectedCategory, setSelectedCategory] = useState<string>('all');
    const chartRef = useRef<HTMLDivElement>(null);
    const tableRef = useRef<HTMLDivElement>(null);

    const [activeMainTab, setActiveMainTab] = useState<MainTab>('diversion');
    const [activeSubTab, setActiveSubTab] = useState<SubTab>('table');

    useEffect(() => {
        const fetchConfig = async () => {
            try {
                const data = await getConfig('public_transparency_config');
                if (!data || !data.is_published) {
                    setError('This dashboard is not publicly available.');
                } else {
                    const enabledTabs = normalizePublicDashboardTabs(data.enabled_tabs);
                    if (enabledTabs.length === 0) {
                        setError('This dashboard is not publicly available.');
                        return;
                    }
                    setConfig({ ...data, enabled_tabs: enabledTabs, enabled_categories: normalizePublicDashboardCategories(data.enabled_categories) });
                    // Set initial active tab based on what's enabled
                    setActiveMainTab(enabledTabs[0]!);
                    if (data.enabled_subtabs.length > 0) {
                        setActiveSubTab(data.enabled_subtabs[0]);
                    }
                    setSelectedYear(data.year_range.end);
                }
            } catch (err) {
                console.error('Failed to fetch public config:', err);
                setError('Failed to load dashboard configuration.');
            }
        };
        fetchConfig();
    }, []);

    const categories = useMemo(() => {
        if (!config) return [];
        const allCats = CATEGORIES_DATA[activeMainTab] || [];
        const enabledForTab = config.enabled_categories[activeMainTab] || [];
        return allCats.filter(c => enabledForTab.includes(c.key));
    }, [activeMainTab, config]);

    const visibleCategories = categories.filter(c => selectedCategory === 'all' || c.key === selectedCategory);
    const view = selectDashboardSummary(summary, activeMainTab, selectedCategory);
    const summaryData = view.months;
    // All enabled tab selections are sent together, independently of the active view.
    const breakdownQuery = useMemo(() => {
        if (!config) return null;
        return JSON.stringify(Object.fromEntries(Object.entries(CATEGORIES_DATA).map(([tab, choices]) => [tab,
            config.enabled_tabs.includes(tab)
                ? choices.filter(c => (config.enabled_categories[tab] || []).includes(c.key)).map(c => c.key)
                : [],
        ])));
    }, [config]);
    useEffect(() => {
        if (breakdownQuery === null) return;
        let cancelled = false;
        setLoading(true);
        getSummaryByYear(selectedYear, undefined, JSON.parse(breakdownQuery) as DashboardBreakdownSelection)
            .then(result => { if (!cancelled) setSummary(result); })
            .catch(err => { if (!cancelled) { setSummary(null); setError(err.message || 'Failed to load dashboard data.'); } })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [selectedYear, breakdownQuery]);

    const years = useMemo(() => {
        if (!config) return [];
        const start = parseInt(config.year_range.start);
        const end = parseInt(config.year_range.end);
        const y = [];
        for (let i = start; i <= end; i++) {
            y.push(i.toString());
        }
        return y;
    }, [config]);

    const handleDownloadPNG = async () => {
        if (chartRef.current === null) return;
        try {
            const dataUrl = await toPng(chartRef.current, { 
                backgroundColor: '#ffffff',
                cacheBust: true,
                height: chartRef.current.scrollHeight + 40,
                style: { padding: '30px' }
            });
            saveAs(dataUrl, `public-dashboard-${activeMainTab}-${selectedYear}.png`);
        } catch (err) {
            console.error('Failed to export PNG:', err);
        }
    };

    const handleCopyTable = async () => {
        if (tableRef.current === null) return;
        try {
            const tableHtml = tableRef.current.innerHTML;
            const blob = new Blob([tableHtml], { type: 'text/html' });
            const data = [new ClipboardItem({
                'text/html': blob,
                'text/plain': new Blob([tableRef.current.innerText], { type: 'text/plain' })
            })];
            await navigator.clipboard.write(data);
            showToast('Table copied to clipboard!');
        } catch (err) {
            console.error('Failed to copy table:', err);
        }
    };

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

        return (
            <>
                <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                        <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--border)' }}>
                            <th style={{ padding: '0.6rem', fontSize: '0.9rem' }}>Month ({selectedYear})</th>
                            {visibleCategories.map((cat, i) => (
                                <th key={i} style={{ padding: '0.6rem', fontSize: '0.9rem' }}>{cat.label} (kg)</th>
                            ))}
                            <th style={{ padding: '0.6rem', fontWeight: 700, fontSize: '0.9rem' }}>Total (kg)</th>
                        </tr>
                    </thead>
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
        const colors = ["#3b82f6", "#f59e0b", "#10b981", "#8b5cf6", "#f43f5e", "#06b6d4"];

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
                                marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid var(--border)', 
                                display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: 'var(--sidebar-primary)'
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
            <div style={{ width: '100%', height: 'calc(100vh - 250px)', minHeight: '400px' }}>
                <div style={{ marginBottom: '1rem', textAlign: 'center' }}>
                    <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text)' }}>{title}</h3>
                </div>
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
        borderTop: 'none', borderLeft: 'none', borderRight: 'none',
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

    if (error) return (
        <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '1rem' }}>
            <h2 style={{ color: '#dc2626' }}>{error}</h2>
            <p>Please contact the administrator if you believe this is an error.</p>
        </div>
    );

    if (loading || !config) return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading dashboard data...</div>;

    return (
        <div style={{ minHeight: '100vh', backgroundColor: '#f8fafc', padding: '1rem' }}>
            <div style={{ maxWidth: '1200px', margin: '0 auto' }}>
                <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', padding: '0 0.5rem' }}>
                    <div>
                        <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800, color: 'var(--sidebar-primary)' }}>♻️ UMZWC</h1>
                        <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>Public Transparency Dashboard</p>
                    </div>
                </header>

                <div className="dashboard-card" style={{ padding: 0, overflow: 'hidden', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}>
                    {/* Main Tabs */}
                    <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', backgroundColor: '#fafafa' }}>
                        {config.enabled_tabs.includes('diversion') && (
                            <button style={tabButtonStyle(activeMainTab === 'diversion')} onClick={() => { setActiveMainTab('diversion'); setSelectedCategory('all'); }}>
                                Waste Diversion
                            </button>
                        )}
                        {config.enabled_tabs.includes('recycled') && (
                            <button style={tabButtonStyle(activeMainTab === 'recycled')} onClick={() => { setActiveMainTab('recycled'); setSelectedCategory('all'); }}>
                                Recycled & Treated
                            </button>
                        )}
                        {config.enabled_tabs.includes('breakdown') && (
                            <button style={tabButtonStyle(activeMainTab === 'breakdown')} onClick={() => { setActiveMainTab('breakdown'); setSelectedCategory('all'); }}>
                                Monthly Breakdown
                            </button>
                        )}
                    </div>

                    <div style={{ padding: '1.5rem' }}>
                        {/* Controls */}
                        <div style={{ 
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                            marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                {config.enabled_subtabs.length > 1 && (
                                    <div style={{ display: 'flex', gap: '0.4rem', backgroundColor: '#f1f5f9', padding: '0.2rem', borderRadius: '0.5rem' }}>
                                        {config.enabled_subtabs.includes('table') && (
                                            <button style={subTabButtonStyle(activeSubTab === 'table')} onClick={() => setActiveSubTab('table')}>
                                                Table
                                            </button>
                                        )}
                                        {config.enabled_subtabs.includes('graph') && (
                                            <button style={subTabButtonStyle(activeSubTab === 'graph')} onClick={() => setActiveSubTab('graph')}>
                                                Graph
                                            </button>
                                        )}
                                    </div>
                                )}

                                {activeSubTab === 'graph' && (
                                    <button 
                                        onClick={handleDownloadPNG}
                                        style={{ padding: '0.35rem 0.75rem', borderRadius: '0.5rem', border: '1px solid var(--sidebar-primary)', background: 'white', color: 'var(--sidebar-primary)', fontSize: '0.85rem', cursor: 'pointer' }}
                                    >
                                        Export PNG
                                    </button>
                                )}
                                {activeSubTab === 'table' && (
                                    <button 
                                        onClick={handleCopyTable}
                                        style={{ padding: '0.35rem 0.75rem', borderRadius: '0.5rem', border: '1px solid var(--sidebar-primary)', background: 'white', color: 'var(--sidebar-primary)', fontSize: '0.85rem', cursor: 'pointer' }}
                                    >
                                        Copy Table
                                    </button>
                                )}

                                {activeSubTab === 'graph' && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <label style={{ fontSize: '0.8rem', fontWeight: 500 }}>Category:</label>
                                        <select 
                                            value={selectedCategory} 
                                            onChange={(e) => setSelectedCategory(e.target.value)}
                                            style={{ padding: '0.3rem 0.6rem', borderRadius: '0.5rem', border: '1px solid var(--border)', fontSize: '0.8rem' }}
                                        >
                                            <option value="all">All Categories</option>
                                            {categories.map(cat => (
                                                <option key={cat.key} value={cat.key}>{cat.label}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <label style={{ fontSize: '0.8rem', fontWeight: 500 }}>Year:</label>
                                <select 
                                    value={selectedYear} 
                                    onChange={(e) => setSelectedYear(e.target.value)}
                                    style={{ padding: '0.3rem 0.6rem', borderRadius: '0.5rem', border: '1px solid var(--border)', backgroundColor: 'white', fontSize: '0.8rem' }}
                                >
                                    {years.map(y => <option key={y} value={y}>{y}</option>)}
                                </select>
                            </div>
                        </div>

                        {/* Content */}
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
        </div>
    );
};

export default PublicDashboard;

import React, { useState, useEffect, useMemo } from 'react';
import { getConfig, updateConfig } from '../services/configService';

const CATEGORIES = {
    diversion: [
        { key: 'foodWaste', label: 'Food Waste' },
        { key: 'greenWaste', label: 'Green Waste' },
        { key: 'textileWaste', label: 'Textile Waste' },
        { key: 'recyclables', label: 'Recyclable Materials' }
    ],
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

const PublicTransparency: React.FC = () => {
    const [config, setConfig] = useState<any>({
        enabled_tabs: ['diversion', 'recycled', 'breakdown'],
        enabled_subtabs: ['table', 'graph'],
        enabled_categories: {
            diversion: CATEGORIES.diversion.map(c => c.key),
            recycled: CATEGORIES.recycled.map(c => c.key),
            breakdown: CATEGORIES.breakdown.map(c => c.key)
        },
        year_range: {
            start: '2020',
            end: new Date().getFullYear().toString()
        },
        is_published: false
    });
    const [savedConfig, setSavedConfig] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const fetchConfig = async () => {
            try {
                const data = await getConfig('public_transparency_config');
                if (data) {
                    setConfig(data);
                    setSavedConfig(data);
                }
            } catch (error) {
                console.error('Failed to fetch config:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchConfig();
    }, []);

    const isDirty = useMemo(() => {
        if (!savedConfig) return false;
        return JSON.stringify(config) !== JSON.stringify(savedConfig);
    }, [config, savedConfig]);

    const handleToggleTab = (tab: string) => {
        setConfig((prev: any) => ({
            ...prev,
            enabled_tabs: prev.enabled_tabs.includes(tab)
                ? prev.enabled_tabs.filter((t: string) => t !== tab)
                : [...prev.enabled_tabs, tab]
        }));
    };

    const handleToggleSubTab = (subtab: string) => {
        setConfig((prev: any) => ({
            ...prev,
            enabled_subtabs: prev.enabled_subtabs.includes(subtab)
                ? prev.enabled_subtabs.filter((s: string) => s !== subtab)
                : [...prev.enabled_subtabs, subtab]
        }));
    };

    const handleToggleCategory = (tab: string, catKey: string) => {
        setConfig((prev: any) => ({
            ...prev,
            enabled_categories: {
                ...prev.enabled_categories,
                [tab]: prev.enabled_categories[tab].includes(catKey)
                    ? prev.enabled_categories[tab].filter((k: string) => k !== catKey)
                    : [...prev.enabled_categories[tab], catKey]
            }
        }));
    };

    const handleYearChange = (field: 'start' | 'end', value: string) => {
        setConfig((prev: any) => ({
            ...prev,
            year_range: {
                ...prev.year_range,
                [field]: value
            }
        }));
    };

    const handleSave = async () => {
        if (!isDirty && !saving) return;
        setSaving(true);
        try {
            await updateConfig('public_transparency_config', config);
            setSavedConfig(config);
            alert('Configuration saved successfully!');
        } catch (error) {
            console.error('Failed to save config:', error);
            alert('Failed to save configuration.');
        } finally {
            setSaving(false);
        }
    };

    const publicUrl = `${window.location.origin}/public-dashboard`;

    if (loading) return <div style={{ padding: '2rem' }}>Loading configuration...</div>;

    return (
        <div style={{ padding: '0.75rem' }}>
            <div style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <p style={{ color: '#666', margin: 0, fontSize: '0.95rem' }}>
                    Configure what the public can see on the transparency dashboard.
                </p>
                <button 
                    onClick={handleSave} 
                    disabled={saving || !isDirty}
                    className="nav-button"
                    style={{ 
                        backgroundColor: isDirty ? 'var(--sidebar-primary)' : '#e2e8f0', 
                        color: isDirty ? 'white' : '#64748b', 
                        padding: '0.4rem 1rem',
                        borderRadius: '0.5rem',
                        fontWeight: 600,
                        width: 'auto',
                        cursor: isDirty ? 'pointer' : 'not-allowed',
                        border: 'none',
                        fontSize: '0.85rem',
                        transition: 'all 0.2s ease'
                    }}
                >
                    {saving ? 'Saving...' : 'Save Configuration'}
                </button>
            </div>

            <div className="dashboard-card" style={{ marginBottom: '1.5rem', padding: '1.5rem' }}>
                <h3 style={{ marginTop: 0, marginBottom: '1rem' }}>General Settings</h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                        <input 
                            type="checkbox" 
                            checked={config.is_published} 
                            onChange={(e) => setConfig({ ...config, is_published: e.target.checked })}
                        />
                        Publish Dashboard
                    </label>
                </div>
                {config.is_published && (
                    <div style={{ backgroundColor: '#f0f9ff', padding: '1rem', borderRadius: '0.5rem', border: '1px solid #bae6fd' }}>
                        <p style={{ margin: 0, fontWeight: 600, color: '#0369a1' }}>Public URL:</p>
                        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                            <input 
                                type="text" 
                                readOnly 
                                value={publicUrl} 
                                style={{ flex: 1, padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                            />
                            <button 
                                onClick={() => {
                                    navigator.clipboard.writeText(publicUrl);
                                    alert('Link copied to clipboard!');
                                }}
                                style={{ padding: '0.5rem 1rem', borderRadius: '0.4rem', border: '1px solid #0369a1', background: 'white', color: '#0369a1', cursor: 'pointer' }}
                            >
                                Copy Link
                            </button>
                            <a 
                                href="/public-dashboard" 
                                target="_blank" 
                                rel="noopener noreferrer"
                                style={{ padding: '0.5rem 1rem', borderRadius: '0.4rem', background: '#0369a1', color: 'white', textDecoration: 'none', display: 'flex', alignItems: 'center' }}
                            >
                                Preview
                            </a>
                        </div>
                    </div>
                )}
            </div>

            <div className="dashboard-card" style={{ marginBottom: '1.5rem', padding: '1.5rem' }}>
                <h3 style={{ marginTop: 0, marginBottom: '1rem' }}>Year Range</h3>
                <div style={{ display: 'flex', gap: '2rem' }}>
                    <div>
                        <label style={{ display: 'block', fontSize: '0.9rem', marginBottom: '0.3rem' }}>Start Year</label>
                        <select 
                            value={config.year_range.start} 
                            onChange={(e) => handleYearChange('start', e.target.value)}
                            style={{ padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                        >
                            {['2020', '2021', '2022', '2023', '2024', '2025', '2026'].map(y => <option key={y} value={y}>{y}</option>)}
                        </select>
                    </div>
                    <div>
                        <label style={{ display: 'block', fontSize: '0.9rem', marginBottom: '0.3rem' }}>End Year</label>
                        <select 
                            value={config.year_range.end} 
                            onChange={(e) => handleYearChange('end', e.target.value)}
                            style={{ padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                        >
                            {['2020', '2021', '2022', '2023', '2024', '2025', '2026'].map(y => <option key={y} value={y}>{y}</option>)}
                        </select>
                    </div>
                </div>
            </div>

            <div className="dashboard-card" style={{ marginBottom: '1.5rem', padding: '1.5rem' }}>
                <h3 style={{ marginTop: 0, marginBottom: '1rem' }}>Visible Components</h3>
                <div style={{ marginBottom: '1.5rem' }}>
                    <p style={{ fontWeight: 600, marginBottom: '0.5rem' }}>Tabs</p>
                    <div style={{ display: 'flex', gap: '1.5rem' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                            <input type="checkbox" checked={config.enabled_tabs.includes('diversion')} onChange={() => handleToggleTab('diversion')} />
                            Waste Diversion
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                            <input type="checkbox" checked={config.enabled_tabs.includes('recycled')} onChange={() => handleToggleTab('recycled')} />
                            Recycled & Treated
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                            <input type="checkbox" checked={config.enabled_tabs.includes('breakdown')} onChange={() => handleToggleTab('breakdown')} />
                            Monthly Breakdown
                        </label>
                    </div>
                </div>

                <div style={{ marginBottom: '1.5rem' }}>
                    <p style={{ fontWeight: 600, marginBottom: '0.5rem' }}>Sub-tabs</p>
                    <div style={{ display: 'flex', gap: '1.5rem' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                            <input type="checkbox" checked={config.enabled_subtabs.includes('table')} onChange={() => handleToggleSubTab('table')} />
                            Table View
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                            <input type="checkbox" checked={config.enabled_subtabs.includes('graph')} onChange={() => handleToggleSubTab('graph')} />
                            Graph View
                        </label>
                    </div>
                </div>
            </div>

            <div className="dashboard-card" style={{ padding: '1.5rem' }}>
                <h3 style={{ marginTop: 0, marginBottom: '1rem' }}>Category Visibility (Sub-graphs)</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '2rem' }}>
                    {Object.entries(CATEGORIES).map(([tab, cats]) => (
                        <div key={tab}>
                            <p style={{ fontWeight: 600, textTransform: 'capitalize', marginBottom: '0.5rem', borderBottom: '1px solid #eee', paddingBottom: '0.3rem' }}>
                                {tab === 'diversion' ? 'Waste Diversion' : tab === 'recycled' ? 'Recycled & Treated' : 'Monthly Breakdown'}
                            </p>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                {cats.map(cat => (
                                    <label key={cat.key} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontSize: '0.85rem' }}>
                                        <input 
                                            type="checkbox" 
                                            checked={config.enabled_categories[tab]?.includes(cat.key)} 
                                            onChange={() => handleToggleCategory(tab, cat.key)} 
                                        />
                                        {cat.label}
                                    </label>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default PublicTransparency;

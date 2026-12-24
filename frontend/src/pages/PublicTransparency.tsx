import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../services/apiFetch';
import { loadJSON, saveJSON } from '../utils/sessionStorage';
import { useBlocker } from 'react-router-dom';
import { getConfig, updateConfig } from '../services/configService';
import { useNotification } from '../context/NotificationContext';
import { normalizePublicDashboardCategories, normalizePublicDashboardTabs, wasteDiversionCategories } from '../utils/dashboardSummary';

const CATEGORIES = {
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

type TransparencyConfig = {
    enabled_tabs: string[];
    enabled_subtabs: string[];
    enabled_categories: Record<string, string[]>;
    year_range: { start: string; end: string };
    is_published: boolean;
};

const configName = 'public_transparency_config';
const configKey = ['public-transparency'] as const;

async function loadConfig(): Promise<TransparencyConfig> {
    try {
        const data = await getConfig(configName);
        if (data) return {
            ...data,
            enabled_tabs: normalizePublicDashboardTabs(data.enabled_tabs),
            enabled_categories: normalizePublicDashboardCategories(data.enabled_categories),
        };
    } catch (error) {
        if (!(error instanceof ApiError && error.statusCode === 404)) throw error;
    }
    return {
        enabled_tabs: ['diversion'],
        enabled_subtabs: ['table', 'graph'],
        enabled_categories: Object.fromEntries(Object.entries(CATEGORIES).map(([tab, cats]) => [tab, cats.map(c => c.key)])),
        year_range: { start: '2020', end: new Date().getFullYear().toString() },
        is_published: false,
    };
}

const PublicTransparency: React.FC = () => {
    const { showToast, showModal } = useNotification();
    const { user, role } = useAuth();
    const client = useQueryClient();
    const viewKey = `public-transparency.view.${user?.id}`;
    const draftKey = viewKey + '.draft';
    const query = useQuery({
        queryKey: [...configKey, user?.id, role],
        queryFn: loadConfig,
        enabled: Boolean(user && role),
        staleTime: 60_000,
        retry: false,
    });
    const [draft, setDraft] = useState(() => loadJSON<TransparencyConfig | null>(draftKey, null));
    const config = draft ?? query.data;
    const [saving, setSaving] = useState(false);
    const page = useRef<HTMLDivElement>(null);
    const isDirty = Boolean(draft && query.data && JSON.stringify(draft) !== JSON.stringify(query.data));

    function storeDraft(next: TransparencyConfig | null) {
        saveJSON(draftKey, next);
        setDraft(next);
    }

    function setConfig(next: TransparencyConfig) {
        storeDraft(JSON.stringify(next) === JSON.stringify(query.data) ? null : next);
    }

    useLayoutEffect(() => {
        const container = page.current?.closest<HTMLElement>('.layout-page');
        if (!container) return;
        const key = viewKey + '.scroll';
        container.scrollTop = loadJSON(key, 0);
        const remember = () => saveJSON(key, container.scrollTop);
        container.addEventListener('scroll', remember, { passive: true });
        return () => container.removeEventListener('scroll', remember);
    }, [viewKey, query.isSuccess]);

    // Navigation blocker for unsaved changes
    const blocker = useBlocker(
        ({ currentLocation, nextLocation }) =>
            isDirty && currentLocation.pathname !== nextLocation.pathname
    );

    // Browser-level listener for refresh/close
    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (isDirty) {
                e.preventDefault();
                e.returnValue = '';
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [isDirty]);

    const publicUrl = `${window.location.origin}/public-dashboard`;
    if (query.isPending) return <div style={{ padding: '2rem' }}>Loading configuration...</div>;
    if (!config || !query.data) return <p role="alert">Unable to load configuration. <button onClick={() => void query.refetch()}>Retry</button></p>;

    const handleToggleTab = (tab: string) => {
        setConfig({ ...config, enabled_tabs: config.enabled_tabs.includes(tab)
            ? config.enabled_tabs.filter(t => t !== tab) : [...config.enabled_tabs, tab] });
    };

    const handleToggleSubTab = (tab: string) => {
        setConfig({ ...config, enabled_subtabs: config.enabled_subtabs.includes(tab)
            ? config.enabled_subtabs.filter(t => t !== tab) : [...config.enabled_subtabs, tab] });
    };

    const handleToggleCategory = (tab: string, key: string) => {
        const selected = config.enabled_categories[tab] ?? [];
        setConfig({ ...config, enabled_categories: { ...config.enabled_categories,
            [tab]: selected.includes(key) ? selected.filter(k => k !== key) : [...selected, key] } });
    };

    const handleYearChange = (field: 'start' | 'end', value: string) => {
        setConfig({ ...config, year_range: { ...config.year_range, [field]: value } });
    };

    const handleSave = async (silent = false) => {
        if (saving) return false;
        if (!isDirty) return true;
        setSaving(true);
        try {
            await updateConfig(configName, config);
            await client.cancelQueries({ queryKey: configKey });
            client.setQueriesData({ queryKey: configKey }, config);
            storeDraft(null);
            if (!silent) showToast('Configuration saved successfully!');
            return true;
        } catch (error) {
            console.error('Failed to save config:', error);
            if (!silent) showModal({ title: 'Save Failed', message: 'Failed to save configuration.', type: 'error' });
            return false;
        } finally {
            setSaving(false);
        }
    };

    const handleSaveAndExit = async () => {
        const success = await handleSave(true);
        if (success) {
            blocker.proceed?.();
        }
    };

    return (
        <div ref={page} style={{ padding: '0.75rem' }}>
            {blocker.state === 'blocked' && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
                    <div style={{ backgroundColor: 'white', padding: '2rem', borderRadius: '1rem', maxWidth: '400px', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)' }}>
                        <h3 style={{ marginTop: 0, marginBottom: '0.5rem', color: '#111827' }}>Save Configuration?</h3>
                        <p style={{ color: '#6b7280', marginBottom: '1.5rem', fontSize: '0.95rem' }}>
                            You have unsaved changes in your configuration. What would you like to do before leaving?
                        </p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            <button 
                                onClick={handleSaveAndExit}
                                disabled={saving}
                                className="nav-button"
                                style={{ 
                                    backgroundColor: 'var(--sidebar-primary)', 
                                    color: 'white', 
                                    justifyContent: 'center',
                                    fontWeight: 600,
                                    padding: '0.6rem'
                                }}
                            >
                                {saving ? 'Saving...' : 'Save & Leave'}
                            </button>
                            <button 
                                disabled={saving}
                                onClick={() => { storeDraft(null); blocker.proceed?.(); }}
                                className="nav-button"
                                style={{ 
                                    backgroundColor: '#fee2e2', 
                                    color: '#b91c1c', 
                                    justifyContent: 'center',
                                    fontWeight: 600,
                                    padding: '0.6rem'
                                }}
                            >
                                Leave Without Saving
                            </button>
                            <button 
                                disabled={saving}
                                onClick={() => blocker.reset?.()}
                                className="nav-button"
                                style={{ 
                                    backgroundColor: 'white', 
                                    color: '#4b5563', 
                                    justifyContent: 'center',
                                    border: '1px solid #d1d5db',
                                    fontWeight: 600,
                                    padding: '0.6rem'
                                }}
                            >
                                Cancel & Return
                            </button>
                        </div>
                    </div>
                </div>
            )}
            <div style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <p style={{ color: '#666', margin: 0, fontSize: '0.95rem' }}>
                    Configure what the public can see on the transparency dashboard.
                </p>
                <button 
                    onClick={() => handleSave()} 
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
                            type="checkbox" disabled={saving}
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
                                    showToast('Link copied to clipboard!');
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
                        <select disabled={saving}
                            value={config.year_range.start} 
                            onChange={(e) => handleYearChange('start', e.target.value)}
                            style={{ padding: '0.5rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                        >
                            {['2020', '2021', '2022', '2023', '2024', '2025', '2026'].map(y => <option key={y} value={y}>{y}</option>)}
                        </select>
                    </div>
                    <div>
                        <label style={{ display: 'block', fontSize: '0.9rem', marginBottom: '0.3rem' }}>End Year</label>
                        <select disabled={saving}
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
                            <input type="checkbox" disabled={saving} checked={config.enabled_tabs.includes('diversion')} onChange={() => handleToggleTab('diversion')} />
                            Waste Diversion
                        </label>
                    </div>
                </div>

                <div style={{ marginBottom: '1.5rem' }}>
                    <p style={{ fontWeight: 600, marginBottom: '0.5rem' }}>Sub-tabs</p>
                    <div style={{ display: 'flex', gap: '1.5rem' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                            <input type="checkbox" disabled={saving} checked={config.enabled_subtabs.includes('table')} onChange={() => handleToggleSubTab('table')} />
                            Table View
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                            <input type="checkbox" disabled={saving} checked={config.enabled_subtabs.includes('graph')} onChange={() => handleToggleSubTab('graph')} />
                            Graph View
                        </label>
                    </div>
                </div>
            </div>

            <div className="dashboard-card" style={{ padding: '1.5rem' }}>
                <h3 style={{ marginTop: 0, marginBottom: '1rem' }}>Category Visibility (Sub-graphs)</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '2rem' }}>
                    {Object.entries(CATEGORIES).filter(([tab]) => tab === 'diversion').map(([tab, cats]) => (
                        <div key={tab}>
                            <p style={{ fontWeight: 600, textTransform: 'capitalize', marginBottom: '0.5rem', borderBottom: '1px solid #eee', paddingBottom: '0.3rem' }}>
                                Waste Diversion
                            </p>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                {cats.map(cat => (
                                    <label key={cat.key} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontSize: '0.85rem' }}>
                                        <input 
                                            type="checkbox" disabled={saving}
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

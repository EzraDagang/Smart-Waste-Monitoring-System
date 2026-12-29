import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNotification } from '../context/NotificationContext';
import { useAuth } from '../context/AuthContext';
import { useIsMobile } from '../hooks/useIsMobile';
import { getCollectionPoints, getMyCollectionPoints, updateCollectionLevel, type CollectionPoint } from '../services/collectionService';

type Draft = { fillLevel: number; readyForCollection: boolean; notReadyReason: string };
const fillStatus = (level: number) => level >= 95 ? 'Full' : level >= 75 ? 'High' : level >= 40 ? 'Moderate' : 'Low';

export default function UpdateCollectionLevel() {
    const { showToast, showModal } = useNotification();
    const { role } = useAuth();
    const isAdmin = role === 'admin' || role === 'super_admin';
    const isMobile = useIsMobile();
    const [points, setPoints] = useState<CollectionPoint[]>([]);
    const [drafts, setDrafts] = useState<Record<string, Draft>>({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState<string | null>(null);
    const [error, setError] = useState('');
    const refresh = useCallback(async () => {
        setLoading(true);
        try {
            const result = await (isAdmin ? getCollectionPoints() : getMyCollectionPoints());
            const activePoints = result.filter(point => point.isActive);
            setPoints(activePoints);
            setDrafts(Object.fromEntries(activePoints.map(point => [point.id, { fillLevel: point.fillLevel, readyForCollection: point.readyForCollection, notReadyReason: point.notReadyReason ?? '' }])));
            setError('');
        } catch (err) { setError((err as Error).message); }
        finally { setLoading(false); }
    }, [isAdmin]);
    useEffect(() => { void refresh(); }, [refresh]);
    const change = (id: string, patch: Partial<Draft>) => setDrafts(prev => ({ ...prev, [id]: { ...prev[id], ...patch } }));
    const save = async (event: FormEvent, id: string) => {
        event.preventDefault();
        const draft = drafts[id];
        if (!draft || saving) return;
        setSaving(id);
        try {
            const updated = await updateCollectionLevel(id, { ...draft, notReadyReason: draft.readyForCollection ? null : draft.notReadyReason.trim() || null });
            setPoints(prev => prev.map(point => point.id === id ? updated : point));
            showToast('Collection point updated.');
        } catch (err) { showModal({ title: 'Update failed', message: (err as Error).message, type: 'error' }); }
        finally { setSaving(null); }
    };
    return <div className="dashboard-card compact-page" style={{ maxWidth: '100%' }}>
        <h2 className="green-header">Update Collection Point</h2>
        {error && <p role="alert">{error} <button className="btn-action" onClick={() => void refresh()}>Retry</button></p>}
        {loading ? <p>Loading assigned points...</p> : !error && (points.length ? points.map(point => {
            const draft = drafts[point.id];
            if (!draft) return null;
            return <form key={point.id} onSubmit={event => void save(event, point.id)} className="update-point-card">
                {isMobile ? <>
                    <div className="compact-row"><h3>{point.name}</h3><strong>{draft.fillLevel}% · {fillStatus(draft.fillLevel)}</strong></div>
                    {draft.fillLevel !== point.fillLevel && <p>Last reported: {point.fillLevel}%</p>}
                </> : <>
                    <h3>{point.name}</h3>
                    <p>Last reported: {point.fillLevel}% · {point.status}</p>
                </>}
                <label className="form-label compact-hidden" htmlFor={`fill-${point.id}`}>Current fill level: <strong>{draft.fillLevel}% — {fillStatus(draft.fillLevel)}</strong></label>
                <div className="update-point-slider">
                    <button type="button" className="update-point-step" aria-label={`Decrease ${point.name} fill level by 5%`} disabled={draft.fillLevel <= 0} onClick={() => change(point.id, { fillLevel: Math.max(0, draft.fillLevel - 5) })}>−5</button>
                    <input id={`fill-${point.id}`} className="update-point-range" type="range" min="0" max="100" value={draft.fillLevel} onChange={e => change(point.id, { fillLevel: Number(e.target.value) })} />
                    <button type="button" className="update-point-step" aria-label={`Increase ${point.name} fill level by 5%`} disabled={draft.fillLevel >= 100} onClick={() => change(point.id, { fillLevel: Math.min(100, draft.fillLevel + 5) })}>+5</button>
                </div>
                <label className="form-label compact-hidden" htmlFor={`ready-${point.id}`}>Collection readiness</label>
                <select className="form-input update-point-field" id={`ready-${point.id}`} value={draft.readyForCollection ? 'ready' : 'not-ready'} onChange={e => change(point.id, { readyForCollection: e.target.value === 'ready' })}><option value="ready">Ready for collection</option><option value="not-ready">Not ready for collection</option></select>
                {!draft.readyForCollection && <label className="form-label update-point-reason" htmlFor={`reason-${point.id}`}><span className="compact-hidden">Reason (optional)</span><input className="form-input update-point-field" id={`reason-${point.id}`} type="text" value={draft.notReadyReason} onChange={e => change(point.id, { notReadyReason: e.target.value })} placeholder={isMobile ? 'Reason (optional)' : 'e.g. Access blocked'} /></label>}
                <button className="btn-action btn-approve update-point-save" disabled={saving !== null}>{saving === point.id ? 'Saving...' : isMobile ? 'Save' : 'Save Update'}</button>
            </form>;
        }) : <p>No collection points available.</p>)}
    </div>;
}

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNotification } from '../context/NotificationContext';
import { useAuth } from '../context/AuthContext';
import { getCollectionPoints, getMyCollectionPoints, updateCollectionLevel, type CollectionPoint } from '../services/collectionService';

type Draft = { fillLevel: number; readyForCollection: boolean; notReadyReason: string };
const fillStatus = (level: number) => level >= 95 ? 'Full' : level >= 75 ? 'High' : level >= 40 ? 'Moderate' : 'Low';

export default function UpdateCollectionLevel() {
    const { showToast, showModal } = useNotification();
    const { role } = useAuth();
    const isAdmin = role === 'admin' || role === 'super_admin';
    const [points, setPoints] = useState<CollectionPoint[]>([]);
    const [drafts, setDrafts] = useState<Record<string, Draft>>({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState<string | null>(null);
    const [error, setError] = useState('');
    const refresh = useCallback(async () => {
        setLoading(true);
        try {
            const result = await (isAdmin ? getCollectionPoints() : getMyCollectionPoints());
            setPoints(result);
            setDrafts(Object.fromEntries(result.map(point => [point.id, { fillLevel: point.fillLevel, readyForCollection: point.readyForCollection, notReadyReason: point.notReadyReason ?? '' }])));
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
    return <div className="dashboard-card" style={{ maxWidth: '100%' }}>
        <h2 className="green-header">Update Collection Point</h2>
        <p>Drag the bar to report the current fill level. Changes are only sent when you save.{isAdmin ? ' As an admin, you can update any collection point.' : ''}</p>
        {error && <p role="alert">{error} <button className="btn-action" onClick={() => void refresh()}>Retry</button></p>}
        {loading ? <p>Loading assigned points...</p> : !error && (points.length ? points.map(point => {
            const draft = drafts[point.id];
            if (!draft) return null;
            return <form key={point.id} onSubmit={event => void save(event, point.id)} style={{ border: '1px solid var(--border)', borderRadius: '.75rem', padding: '1.25rem', marginBottom: '1rem' }}>
                <h3>{point.name}</h3><p>{point.ptj} · {point.location}</p>
                <p>Last reported: {point.fillLevel}% · {point.status} · {new Date(point.updatedAt).toLocaleString()}</p>
                <label htmlFor={`fill-${point.id}`}>Current fill level: <strong>{draft.fillLevel}% — {fillStatus(draft.fillLevel)}</strong></label>
                <input id={`fill-${point.id}`} type="range" min="0" max="100" value={draft.fillLevel} onChange={e => change(point.id, { fillLevel: Number(e.target.value) })} style={{ width: '100%', display: 'block', margin: '1rem 0' }} />
                <label htmlFor={`ready-${point.id}`}>Collection readiness</label>
                <select id={`ready-${point.id}`} value={draft.readyForCollection ? 'ready' : 'not-ready'} onChange={e => change(point.id, { readyForCollection: e.target.value === 'ready' })} style={{ display: 'block', margin: '.5rem 0 1rem' }}><option value="ready">Ready for collection</option><option value="not-ready">Not ready for collection</option></select>
                {!draft.readyForCollection && <label htmlFor={`reason-${point.id}`}>Reason (optional)<input id={`reason-${point.id}`} type="text" value={draft.notReadyReason} onChange={e => change(point.id, { notReadyReason: e.target.value })} placeholder="e.g. Access blocked" style={{ display: 'block', margin: '.5rem 0 1rem' }} /></label>}
                <button className="btn-action btn-approve" disabled={saving !== null}>{saving === point.id ? 'Saving...' : 'Save Update'}</button>
            </form>;
        }) : <p>{isAdmin ? 'No collection points available.' : 'No collection points are assigned to your account. Ask an admin to assign one using your sign-in email.'}</p>)}
    </div>;
}

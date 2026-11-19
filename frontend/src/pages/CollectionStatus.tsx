import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import ActionButton from '../components/ActionButton';
import { createCollectionPoint, deleteCollectionPoint, getCollectionPoints, markCollectionPointCollected, type CollectionPoint, type NewCollectionPoint } from '../services/collectionService';

const initialForm: NewCollectionPoint = { name: '', ptj: '', location: '', ownerEmail: '', capacityLitres: 660, thresholdPercent: 75, fillLevel: 0 };

export default function CollectionStatus() {
    const { role } = useAuth();
    const isAdmin = role === 'admin' || role === 'super_admin';
    const canCreate = role === 'super_admin';
    const [points, setPoints] = useState<CollectionPoint[]>([]);
        const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [creating, setCreating] = useState(false);
    const [form, setForm] = useState<NewCollectionPoint>(initialForm);
    const formRef = useRef<HTMLFormElement>(null);

    const refresh = useCallback(async () => {
        setLoading(true);
        try { setPoints(await getCollectionPoints()); setError(''); }
        catch (err) { setError((err as Error).message); }
        finally { setLoading(false); }
    }, []);
    useEffect(() => { void refresh(); }, [refresh]);

    const create = async () => {
        if (busy || !canCreate) return false;
        setBusy(true);
        try {
            await createCollectionPoint(form);
            setCreating(false); setForm(initialForm); await refresh();
        }
        finally { setBusy(false); }
    };
    const remove = async (point: CollectionPoint) => {
        await deleteCollectionPoint(point.id);
        await refresh();
    };
    const collect = async (point: CollectionPoint) => {
        await markCollectionPointCollected(point.id);
        await refresh();
    };

    return <div className="dashboard-card" style={{ maxWidth: '100%', minWidth: 0 }}>
        <h2 className="green-header">Collection Point Status</h2>
        {canCreate && <div style={{ marginBottom: '1rem' }}><ActionButton actionType="approve" actionName="Open collection point form" action={() => setCreating(true)}>Add Collection Point</ActionButton></div>}
        {error && <p role="alert">{error} <ActionButton actionName="Refresh collection points" action={refresh}>Retry</ActionButton></p>}
        {loading ? <p>Loading collection points...</p> : !error && (points.length ? <div style={{ overflowX: 'auto' }}><table className="data-table" style={{ width: '100%' }}>
            <thead><tr><th>Collection point</th><th>PTJ</th><th>Location</th><th>Fill level</th><th>Status</th><th>Collection readiness</th><th>Updated</th><th>Actions</th></tr></thead>
            <tbody>{points.map(point => <tr key={point.id}><td>{point.name}</td><td>{point.ptj}</td><td>{point.location}</td><td><progress value={point.fillLevel} max={100} aria-label={`${point.name} fill level`} /> {point.fillLevel}%</td><td>{point.status}</td><td>{point.readyForCollection ? 'Ready' : `Not ready${point.notReadyReason ? ` — ${point.notReadyReason}` : ''}`}</td><td>{new Date(point.updatedAt).toLocaleString()}</td><td><div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', whiteSpace: 'nowrap' }}>
                {(isAdmin || role === 'truck_driver') && <ActionButton actionType="approve" size="small" disabled={busy || !point.readyForCollection || point.fillLevel === 0} actionName={`Mark ${point.name} as collected`} showSuccess action={() => collect(point)} confirmationMessage={`Mark ${point.name} as collected and reset its fill level to 0%?`}>Collected</ActionButton>}
                {isAdmin && <ActionButton actionType="reject" disabled={busy} actionName={`Delete ${point.name}`} showSuccess action={() => remove(point)} confirmationMessage={`Delete this collection point permanently: ${point.name}`} size="small" countdownSeconds={3}>Delete</ActionButton>}
            </div></td></tr>)}</tbody>
        </table></div> : <p>No collection points available.</p>)}
        {canCreate && creating && <div role="dialog" aria-modal="true" aria-label="Add collection point" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', display: 'grid', placeItems: 'center', zIndex: 1000 }}>
            <form ref={formRef} onSubmit={event => event.preventDefault()} className="dashboard-card" style={{ background: 'white', padding: '2rem', width: 'min(90vw, 480px)', maxHeight: '85vh', overflowY: 'auto' }}>
                <h3>Add Collection Point</h3>
                {([['name', 'Collection Point Name'], ['ptj', 'PTJ / Faculty / College'], ['location', 'Location details'], ['ownerEmail', 'Assigned PTJ account email']] as const).map(([key, label]) => <div key={key} className="form-group"><label className="form-label" htmlFor={`collection-${key}`} style={{ color: '#000000' }}>{label}</label><input id={`collection-${key}`} className="form-input" required type={key === 'ownerEmail' ? 'email' : 'text'} value={form[key]} onChange={e => setForm(prev => ({ ...prev, [key]: e.target.value }))} /></div>)}
                {([['capacityLitres', 'Capacity (litres)'], ['thresholdPercent', 'Collection threshold (%)'], ['fillLevel', 'Initial fill level (%)']] as const).map(([key, label]) => <div key={key} className="form-group"><label className="form-label" htmlFor={`collection-${key}`} style={{ color: '#000000' }}>{label}</label><input id={`collection-${key}`} className="form-input" required type="number" min={key === 'capacityLitres' ? 1 : 0} max={key === 'capacityLitres' ? undefined : 100} value={form[key]} onChange={e => setForm(prev => ({ ...prev, [key]: Number(e.target.value) }))} /></div>)}
                <div style={{ display: 'flex', gap: '.5rem' }}><ActionButton type="submit" actionType="approve" disabled={busy} actionName="Create collection point" showSuccess action={() => formRef.current?.reportValidity() ? create() : false}>Create</ActionButton><ActionButton disabled={busy} actionName="Close collection point form" action={() => setCreating(false)}>Cancel</ActionButton></div>
            </form>
        </div>}
    </div>;
}

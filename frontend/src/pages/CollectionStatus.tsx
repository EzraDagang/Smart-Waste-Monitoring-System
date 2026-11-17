import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNotification } from '../context/NotificationContext';
import { createCollectionPoint, deleteCollectionPoint, getCollectionPoints, type CollectionPoint, type NewCollectionPoint } from '../services/collectionService';

const initialForm: NewCollectionPoint = { name: '', ptj: '', location: '', ownerEmail: '', capacityLitres: 660, thresholdPercent: 75, fillLevel: 0 };

export default function CollectionStatus() {
    const { role } = useAuth();
    const { showToast, showModal } = useNotification();
    const isAdmin = role === 'admin' || role === 'super_admin';
    const canCreate = role === 'super_admin';
    const [points, setPoints] = useState<CollectionPoint[]>([]);
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState('');
    const [ptj, setPtj] = useState('');
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [creating, setCreating] = useState(false);
    const [form, setForm] = useState<NewCollectionPoint>(initialForm);

    const refresh = useCallback(async () => {
        setLoading(true);
        try { setPoints(await getCollectionPoints({ search, status, ptj })); setError(''); }
        catch (err) { setError((err as Error).message); }
        finally { setLoading(false); }
    }, [search, status, ptj]);
    useEffect(() => { void refresh(); }, [refresh]);

    const create = async (event: FormEvent) => {
        event.preventDefault();
        if (busy || !canCreate) return;
        setBusy(true);
        try {
            await createCollectionPoint(form);
            setCreating(false); setForm(initialForm); showToast('Collection point created.'); await refresh();
        } catch (err) { showModal({ title: 'Creation failed', message: (err as Error).message, type: 'error' }); }
        finally { setBusy(false); }
    };
    const remove = (point: CollectionPoint) => {
        if (!isAdmin) return;
        showModal({ title: 'Delete collection point', message: `Delete ${point.name}? This cannot be undone.`, confirmText: 'Delete', onConfirm: () => {
            if (busy) return;
            setBusy(true);
            void (async () => {
                try { await deleteCollectionPoint(point.id); showToast('Collection point deleted.'); await refresh(); }
                catch (err) { showModal({ title: 'Deletion failed', message: (err as Error).message, type: 'error' }); }
                finally { setBusy(false); }
            })();
        } });
    };

    return <div className="dashboard-card" style={{ maxWidth: '100%', minWidth: 0 }}>
        <h2 className="green-header">Collection Point Status</h2>
        <p>Monitor waste levels and collection readiness across campus.</p>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            <input aria-label="Search collection points" placeholder="Search name or location" value={search} onChange={e => setSearch(e.target.value)} />
            <input aria-label="Filter PTJ" placeholder="Filter by PTJ" value={ptj} onChange={e => setPtj(e.target.value)} />
            <select aria-label="Filter status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option>{['Low', 'Moderate', 'High', 'Full'].map(item => <option key={item}>{item}</option>)}</select>
            {canCreate && <button className="btn-action btn-approve" onClick={() => setCreating(true)}>Add Collection Point</button>}
        </div>
        {error && <p role="alert">{error} <button className="btn-action" onClick={() => void refresh()}>Retry</button></p>}
        {loading ? <p>Loading collection points...</p> : !error && (points.length ? <div style={{ overflowX: 'auto' }}><table className="data-table" style={{ width: '100%' }}>
            <thead><tr><th>Collection point</th><th>PTJ</th><th>Location</th><th>Fill level</th><th>Status</th><th>Collection readiness</th><th>Updated</th>{isAdmin && <th>Action</th>}</tr></thead>
            <tbody>{points.map(point => <tr key={point.id}><td>{point.name}</td><td>{point.ptj}</td><td>{point.location}</td><td><progress value={point.fillLevel} max={100} aria-label={`${point.name} fill level`} /> {point.fillLevel}%</td><td>{point.status}</td><td>{point.readyForCollection ? 'Ready' : `Not ready${point.notReadyReason ? ` — ${point.notReadyReason}` : ''}`}</td><td>{new Date(point.updatedAt).toLocaleString()}</td>{isAdmin && <td><button className="btn-action btn-reject" disabled={busy} onClick={() => remove(point)}>Delete</button></td>}</tr>)}</tbody>
        </table></div> : <p>No collection points match your filters.</p>)}
        {canCreate && creating && <div role="dialog" aria-modal="true" aria-label="Add collection point" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', display: 'grid', placeItems: 'center', zIndex: 1000 }}>
            <form onSubmit={create} className="dashboard-card" style={{ background: 'white', padding: '2rem', width: 'min(90vw, 480px)', maxHeight: '85vh', overflowY: 'auto' }}>
                <h3>Add Collection Point</h3>
                {([['name', 'Collection Point Name'], ['ptj', 'PTJ / Faculty / College'], ['location', 'Location details'], ['ownerEmail', 'Assigned PTJ account email']] as const).map(([key, label]) => <label key={key} style={{ display: 'block', marginBottom: '.75rem' }}>{label}<input style={{ display: 'block', width: '100%' }} required type={key === 'ownerEmail' ? 'email' : 'text'} value={form[key]} onChange={e => setForm(prev => ({ ...prev, [key]: e.target.value }))} /></label>)}
                {([['capacityLitres', 'Capacity (litres)'], ['thresholdPercent', 'Collection threshold (%)'], ['fillLevel', 'Initial fill level (%)']] as const).map(([key, label]) => <label key={key} style={{ display: 'block', marginBottom: '.75rem' }}>{label}<input style={{ display: 'block', width: '100%' }} required type="number" min={key === 'capacityLitres' ? 1 : 0} max={key === 'capacityLitres' ? undefined : 100} value={form[key]} onChange={e => setForm(prev => ({ ...prev, [key]: Number(e.target.value) }))} /></label>)}
                <div style={{ display: 'flex', gap: '.5rem' }}><button className="btn-action btn-approve" disabled={busy}>Create</button><button type="button" className="btn-action" disabled={busy} onClick={() => setCreating(false)}>Cancel</button></div>
            </form>
        </div>}
    </div>;
}

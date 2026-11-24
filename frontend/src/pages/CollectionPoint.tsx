import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import ActionButton from '../components/ActionButton';
import FormInput from '../components/form/FormInput.tsx';
import FormModal from '../components/form/FormModal.tsx';
import { createCollectionPoint, deleteCollectionPoint, getCollectionPoints, markCollectionPointCollected, type CollectionPoint, type NewCollectionPoint } from '../services/collectionService';

const initialForm: NewCollectionPoint = { name: '', capacityLitres: 660, fillLevel: 0 };

export default function CollectionPoint() {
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

    useEffect(() => {
        const doRefresh = ()=>{
            void refresh();
        }
        doRefresh()
        }, [refresh]);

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

    function getReadinessText(point: CollectionPoint): string {
        if (point.readyForCollection) {
            return 'Ready';
        }
        return point.notReadyReason
            ? `Not ready — ${point.notReadyReason}`
            : 'Not ready';
    }

    const renderCollectionPoints = () => {
        if (loading) {
            return <p>Loading collection points...</p>;
        }

        if (error) {
            return null;
        }

        if (points.length === 0) {
            return <p>No collection points available.</p>;
        }

        return (
            <div style={{ overflowX: 'auto' }}>
                <table className="data-table" style={{ width: '100%' }}>
                    <thead>
                    <tr>
                        <th>Collection point</th>
                        <th>Fill level</th>
                        <th>Status</th>
                        <th>Collection readiness</th>
                        <th>Actions</th>
                    </tr>
                    </thead>
                    <tbody>
                    {points.map(point => (
                        <tr key={point.id}>
                            <td>{point.name}</td>
                            <td>
                                <progress
                                    value={point.fillLevel}
                                    max={100}
                                    aria-label={`${point.name} fill level`}
                                />{' '}
                                {point.fillLevel}%
                            </td>
                            <td>{point.status}</td>
                            <td>{getReadinessText(point)}</td>
                            <td>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', whiteSpace: 'nowrap' }}>
                                    {(isAdmin || role === 'truck_driver') && (
                                        <ActionButton
                                            actionType="approve"
                                            size="small"
                                            disabled={busy || !point.readyForCollection || point.fillLevel === 0}
                                            actionName={`Mark ${point.name} as collected`}
                                            showSuccess
                                            action={() => collect(point)}
                                            confirmationMessage={`Mark ${point.name} as collected and reset its fill level to 0%?`}
                                        >
                                            Collected
                                        </ActionButton>
                                    )}
                                    {isAdmin && (
                                        <ActionButton
                                            actionType="reject"
                                            disabled={busy}
                                            actionName={`Delete ${point.name}`}
                                            showSuccess
                                            action={() => remove(point)}
                                            confirmationMessage={`Delete this collection point permanently: ${point.name}`}
                                            size="small"
                                            countdownSeconds={3}
                                        >
                                            Delete
                                        </ActionButton>
                                    )}
                                </div>
                            </td>
                        </tr>
                    ))}
                    </tbody>
                </table>
            </div>
        );
    };



    return <div className="dashboard-card" style={{ maxWidth: '100%', minWidth: 0 }}>
        <h2 className="green-header">Collection Point</h2>
        {canCreate && <div style={{ marginBottom: '1rem' }}><ActionButton actionType="approve" actionName="Open collection point form" action={() => setCreating(true)}>Add Collection Point</ActionButton></div>}
        {error && <p role="alert">{error} <ActionButton actionName="Refresh collection points" action={refresh}>Retry</ActionButton></p>}
        {renderCollectionPoints()}
        {canCreate && creating && (
            <FormModal
                title="Add Collection Point"
                formRef={formRef}
                busy={busy}
                submitActionName="Create collection point"
                onSubmit={create}
                onCancel={() => setCreating(false)}
            >
                <FormInput
                    id="collection-name"
                    label="Collection Point Name"
                    required
                    type="text"
                    value={form.name}
                    onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))}
                />
                {([['capacityLitres', 'Capacity (litres)'], ['fillLevel', 'Initial fill level (%)']] as const).map(([key, label]) =>
                    <FormInput
                        key={key}
                        id={`collection-${key}`}
                        label={label}
                        required
                        type="number"
                        min={key === 'capacityLitres' ? 1 : 0}
                        max={key === 'capacityLitres' ? undefined : 100}
                        value={form[key]}
                        onChange={e => setForm(prev => ({ ...prev, [key]: Number(e.target.value) }))}
                    />)}
            </FormModal>
        )}
    </div>;
}

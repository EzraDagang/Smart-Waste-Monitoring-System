import { useCallback, useEffect, useState } from 'react';
import ActionButton from '../components/ActionButton';
import { getCollectionPoints, markCollectionPointCollected, type CollectionPoint } from '../services/collectionService';

export default function CollectionPointPickup() {
    const [points, setPoints] = useState<CollectionPoint[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [busyId, setBusyId] = useState<string | null>(null);

    const refresh = useCallback(async () => {
        setLoading(true);
        try { setPoints((await getCollectionPoints()).filter(point => point.isActive)); setError(''); }
        catch (err) { setError((err as Error).message); }
        finally { setLoading(false); }
    }, []);
    useEffect(() => { void refresh(); }, [refresh]);

    const collect = async (point: CollectionPoint) => {
        if (busyId) return false;
        setBusyId(point.id);
        try {
            const updated = await markCollectionPointCollected(point.id);
            setPoints(previous => previous.map(current => current.id === point.id ? updated : current));
        } finally { setBusyId(null); }
    };

    return <div className="dashboard-card" style={{ maxWidth: '100%', minWidth: 0 }}>
        <h2 className="green-header">Collection Point Pickup</h2>
        {error && <p role="alert">{error} <ActionButton actionName="Refresh collection points" action={refresh}>Retry</ActionButton></p>}
        {loading ? <p>Loading collection points...</p> : !error && (points.length ? <div className="collection-pickup-list">
            {points.map(point => <article key={point.id} className="collection-pickup-card">
                <div><h3>{point.name}</h3><p>{point.status} · {point.fillLevel}% full</p>
                    <progress value={point.fillLevel} max={100} aria-label={`${point.name} fill level`} />
                    <p>{point.readyForCollection ? 'Ready for collection' : point.notReadyReason ? `Not ready — ${point.notReadyReason}` : 'Not ready for collection'}</p>
                </div>
                <div className="collection-pickup-action"><ActionButton actionType="approve" disabled={busyId !== null || !point.readyForCollection || point.fillLevel === 0}
                    actionName={`Mark ${point.name} as collected`} action={() => collect(point)}
                    confirmationMessage={`Mark ${point.name} as collected and reset its fill level to 0%?`}>Mark collected</ActionButton></div>
            </article>)}
        </div> : <p>No collection points available.</p>)}
    </div>;
}

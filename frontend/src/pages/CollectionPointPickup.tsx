import { useState } from 'react';
import ActionButton from '../components/ActionButton';
import { useIsMobile } from '../hooks/useIsMobile';
import { useRealtimeCollectionPoint } from '../hooks/useRealtimeCollectionPoint';
import { markCollectionPointCollected, type CollectionPoint } from '../services/collectionService';

export default function CollectionPointPickup() {
    const { data: points = [], isLoading: loading, error, sync, updateData } = useRealtimeCollectionPoint();
    const [busyId, setBusyId] = useState<string | null>(null);
    const isMobile = useIsMobile();

    const collect = async (point: CollectionPoint) => {
        if (busyId) return false;
        setBusyId(point.id);
        try {
            const updated = await markCollectionPointCollected(point.id);
            updateData(previous => previous.map(current => current === point ? updated : current));
        } finally { setBusyId(null); }
    };

    const collectButton = (point: CollectionPoint) => <ActionButton actionType="approve" disabled={busyId !== null || !point.readyForCollection || point.fillLevel === 0}
        actionName={`Mark ${point.name} as collected`} action={() => collect(point)}
        confirmationMessage={`Mark ${point.name} as collected and reset its fill level to 0%?`}>Mark collected</ActionButton>;

    return <div className="dashboard-card compact-page" style={{ maxWidth: '100%', minWidth: 0 }}>
        <h2 className="green-header">Collection Point Pickup</h2>
        {error && <p role="alert">{error.message} <ActionButton actionName="Refresh collection points" action={sync}>Retry</ActionButton></p>}
        {loading ? <p>Loading collection points...</p> : !error && (points.length ? <div className="collection-pickup-list">
            {points.map(point => isMobile ? <article key={point.id} className="collection-pickup-card">
                <div className="compact-row"><h3>{point.name}</h3><strong>{point.fillLevel}%</strong></div>
                <progress value={point.fillLevel} max={100} aria-label={`${point.name} fill level`} />
                <div className="compact-row compact-footer">
                    <p>{point.status} · {point.readyForCollection ? 'Ready' : point.notReadyReason ? `Not ready — ${point.notReadyReason}` : 'Not ready'}</p>
                    {collectButton(point)}
                </div>
            </article> : <article key={point.id} className="collection-pickup-card">
                <div><h3>{point.name}</h3><p>{point.status} · {point.fillLevel}% full</p>
                    <progress value={point.fillLevel} max={100} aria-label={`${point.name} fill level`} />
                    <p>{point.readyForCollection ? 'Ready for collection' : point.notReadyReason ? `Not ready — ${point.notReadyReason}` : 'Not ready for collection'}</p>
                </div>
                <div className="collection-pickup-action">{collectButton(point)}</div>
            </article>)}
        </div> : <p>No collection points available.</p>)}
    </div>;
}

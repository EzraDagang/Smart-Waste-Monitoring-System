import { useState } from 'react';
import ActionButton from '../components/ActionButton';
import { supabase } from '../config/supabaseClient';
import { useRealtimeCache } from '../hooks/useRealtimeCache';
import { API_BASE_URL } from '../services/apiFetch';
import { getCollectionPoints, markCollectionPointCollected, type CollectionPoint } from '../services/collectionService';

const collectionPointCache = {
    queryKey: ['collection-point-pickup'],
    fetcher: async () => (await getCollectionPoints()).filter(point => point.isActive),
    streamUrl: `${API_BASE_URL}/collection-points/stream`,
    eventName: 'collection_point_updated',
    includeRow: (point: CollectionPoint) => point.isActive,
    getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token,
};

export default function CollectionPointPickup() {
    const { data: points = [], isLoading: loading, error, sync, updateData } = useRealtimeCache(collectionPointCache);
    const [busyId, setBusyId] = useState<string | null>(null);

    const collect = async (point: CollectionPoint) => {
        if (busyId) return false;
        setBusyId(point.id);
        try {
            const updated = await markCollectionPointCollected(point.id);
            updateData(previous => previous.map(current => current === point ? updated : current));
        } finally { setBusyId(null); }
    };

    return <div className="dashboard-card" style={{ maxWidth: '100%', minWidth: 0 }}>
        <h2 className="green-header">Collection Point Pickup</h2>
        {error && <p role="alert">{error.message} <ActionButton actionName="Refresh collection points" action={sync}>Retry</ActionButton></p>}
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

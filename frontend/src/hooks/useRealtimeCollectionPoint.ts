import { supabase } from '../config/supabaseClient';
import { API_BASE_URL } from '../services/apiFetch';
import { getCollectionPoints, type CollectionPoint } from '../services/collectionService';
import { useRealtimeCache } from './useRealtimeCache';

const collectionPointCache = {
    queryKey: ['collection-point-pickup'],
    fetcher: async () => (await getCollectionPoints()).filter(point => point.isActive),
    streamUrl: `${API_BASE_URL}/collection-points/stream`,
    eventName: 'collection_point_updated',
    includeRow: (point: CollectionPoint) => point.isActive,
    getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token,
};

export function useRealtimeCollectionPoint() {
    return useRealtimeCache(collectionPointCache);
}

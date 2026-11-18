import { describe, expect, it } from 'vitest';
import collectionService from '../services/collectionService.js';

describe('collection point mock service', () => {
    it('filters collection points by status and PTJ', () => {
        expect(collectionService.list(undefined, 'High', 'Engineering').map(point => point.id)).toEqual(['cp-001']);
        expect(collectionService.list('library').map(point => point.id)).toEqual(['cp-004']);
    });

    it('creates, updates and deletes an in-memory collection point', () => {
        const point = collectionService.create({ name: 'Test bay', ptj: 'Test PTJ', location: 'Campus', ownerEmail: 'Ptj@um.edu.my', capacityLitres: 660, thresholdPercent: 75, fillLevel: 10 });
        try {
            expect(collectionService.forOwner('ptj@um.edu.my').some(item => item.id === point.id)).toBe(true);
            expect(collectionService.updateLevel(point.id, { fillLevel: 80, readyForCollection: true, notReadyReason: null }).status).toBe('High');
            const updated = collectionService.updateLevel(point.id, { fillLevel: 95, readyForCollection: false, notReadyReason: 'Blocked' });
            expect(updated).toMatchObject({ status: 'Full', readyForCollection: false, notReadyReason: 'Blocked' });
            expect(collectionService.list().find(item => item.id === point.id)?.fillLevel).toBe(95);
        } finally {
            collectionService.remove(point.id);
        }
        expect(collectionService.list().some(item => item.id === point.id)).toBe(false);
        expect(() => collectionService.remove(point.id)).toThrow('not found');
    });

    it('resets a ready point after collection and rejects invalid repeats', () => {
        const point = collectionService.create({ name: 'Collection test', ptj: 'Test PTJ', location: 'Campus', ownerEmail: 'test@um.edu.my', capacityLitres: 660, thresholdPercent: 75, fillLevel: 87 });
        try {
            const collected = collectionService.markCollected(point.id);
            expect(collected).toMatchObject({ fillLevel: 0, status: 'Low', readyForCollection: true, notReadyReason: null });
            expect(() => collectionService.markCollected(point.id)).toThrow('already been collected');
            collectionService.updateLevel(point.id, { fillLevel: 60, readyForCollection: false, notReadyReason: 'Blocked' });
            expect(() => collectionService.markCollected(point.id)).toThrow('not ready');
        } finally {
            collectionService.remove(point.id);
        }
        expect(() => collectionService.markCollected(point.id)).toThrow('not found');
    });
});

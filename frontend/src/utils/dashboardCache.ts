import { queryClient } from './queryClient';

export const dashboardFreshTime = 60_000;
export const dashboardKeys = {
    all: ['dashboard'] as const,
    waste: ['dashboard', 'waste'] as const,
    accounts: ['dashboard', 'accounts'] as const,
};

export async function refreshDashboardAfter<T>(write: Promise<T>, group: 'waste' | 'accounts'): Promise<T> {
    const result = await write;
    await queryClient.invalidateQueries({ queryKey: dashboardKeys[group] });
    return result;
}

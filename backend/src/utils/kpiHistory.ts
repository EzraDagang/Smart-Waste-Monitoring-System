export type KpiHistoryPoint = { date: string; target: number; value?: number };

export function buildKpiHistory(startDate: string, endDate: string, targetValue: number, observations: { date: string; value: number }[], aggregation: 'sum' | 'average' | 'count' = 'sum'): KpiHistoryPoint[] {
    const start = Date.parse(`${startDate}T00:00:00Z`);
    const end = Date.parse(`${endDate}T00:00:00Z`);
    const dailyValues = new Map(observations.map(point => [point.date, point.value]));
    const history: KpiHistoryPoint[] = [];
    const day = 24 * 60 * 60 * 1000;

    for (let time = start; time <= end; time += day) {
        const date = new Date(time).toISOString().slice(0, 10);
        const elapsed = (time - start) / Math.max(1, end - start);
        const value = dailyValues.get(date);
        history.push({ date, target: aggregation === 'average' || start === end ? targetValue : targetValue * elapsed, ...(value === undefined ? {} : { value }) });
    }

    return history;
}

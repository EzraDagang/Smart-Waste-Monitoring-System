import { apiFetch } from './apiFetch';
import type { CreateKpiInput, KpiTarget, UpdateKpiInput } from '../types/kpi';

export const kpiService = {
  async getKpiTargets(): Promise<KpiTarget[]> {
    return apiFetch('/kpi-targets') as Promise<KpiTarget[]>;
  },
  async createKpiTarget(data: CreateKpiInput): Promise<KpiTarget> {
    return apiFetch('/kpi-targets', {
      method: 'POST',
      body: JSON.stringify(data),
    }) as Promise<KpiTarget>;
  },
  async updateKpiTarget(id: string, data: UpdateKpiInput): Promise<KpiTarget> {
    return apiFetch(`/kpi-targets/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }) as Promise<KpiTarget>;
  },
  async setKpiTargetArchived(id: string, archived: boolean): Promise<void> {
    await apiFetch(`/kpi-targets/${encodeURIComponent(id)}/archive`, {
      method: 'PATCH',
      body: JSON.stringify({ archived }),
    });
  },
  async deleteKpiTarget(id: string): Promise<void> {
    await apiFetch(`/kpi-targets/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
};

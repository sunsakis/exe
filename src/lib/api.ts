const BASE = "/api";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || res.statusText);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export interface Automation {
  id: string;
  title: string;
  prompt: string;
  frequency: string;
  cron: string;
  status: string;
  created_at: string;
  updated_at: string;
  last_execution: Execution | null;
}

export interface Execution {
  id: string;
  automation_id: string;
  status: string;
  result: string | null;
  error: string | null;
  tokens_used: number;
  started_at: string;
  completed_at: string | null;
}

export interface HealingLog {
  id: string;
  automation_id: string;
  execution_id: string | null;
  issue: string;
  resolution: string;
  succeeded: number;
  created_at: string;
}

export interface Stats {
  total: number;
  active: number;
  paused: number;
  errored: number;
  healthy: number;
}

export const api = {
  automations: {
    list: () => request<Automation[]>("/automations"),
    get: (id: string) => request<Automation>(`/automations/${id}`),
    create: (prompt: string, frequency: string) =>
      request<Automation>("/automations", {
        method: "POST",
        body: JSON.stringify({ prompt, frequency }),
      }),
    update: (id: string, data: { prompt?: string; frequency?: string; status?: string }) =>
      request<Automation>(`/automations/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    delete: (id: string) =>
      request<void>(`/automations/${id}`, { method: "DELETE" }),
    run: (id: string) =>
      request<{ result: string }>(`/automations/${id}/run`, { method: "POST" }),
  },
  executions: {
    list: (automationId: string, limit = 20) =>
      request<Execution[]>(`/automations/${automationId}/executions?limit=${limit}`),
  },
  healing: {
    list: (automationId: string) =>
      request<HealingLog[]>(`/automations/${automationId}/healing`),
  },
  stats: () => request<Stats>("/stats"),
};

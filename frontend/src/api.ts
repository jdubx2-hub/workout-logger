export type Workout = {
  id: string;
  activity_type: string;
  started_at: string | null;
  local_date: string;
  timezone: string | null;
  duration_seconds: number | null;
  distance_m: number | null;
  elevation_gain_m: number | null;
  source: string;
  source_record_id: string | null;
  pack_weight_lb: number | null;
  session_rpe: number | null;
  notes: string | null;
  response: "better" | "unchanged" | "worse" | null;
  response_body_area: string | null;
  response_notes: string | null;
};

export type TrainingSummary = {
  total_workouts: number;
  first_date: string | null;
  last_date: string | null;
  distance_m: number;
  elevation_gain_m: number;
  activities: { activity_type: string; count: number }[];
  hike_walk: {
    total: number;
    needs_enrichment: number;
    missing_pack: number;
    missing_rpe: number;
    missing_gain: number;
  };
  sources: Record<string, number>;
};

export type ChartData = {
  first_date: string | null;
  last_date: string | null;
  items: { bucket: string; activity_type: string; distance_m: number; elevation_gain_m: number; duration_seconds: number; workout_count: number }[];
};

export type WorkoutInput = {
  activity_type: string;
  local_date: string;
  distance_m?: number | null;
  elevation_gain_m?: number | null;
  duration_seconds?: number | null;
  pack_weight_lb?: number | null;
  session_rpe?: number | null;
  notes?: string | null;
};

const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:8000/api/v1";

function formatApiError(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail.map((item) => {
      if (!item || typeof item !== "object") return String(item);
      const error = item as { loc?: unknown[]; msg?: unknown };
      const field = Array.isArray(error.loc)
        ? error.loc.filter((part) => part !== "body").join(".")
        : "";
      const message = typeof error.msg === "string" ? error.msg : "Invalid value";
      return field ? field + ": " + message : message;
    }).join("; ");
  }
  return "The server rejected the request. Please check the entered values.";
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    throw new Error(formatApiError(detail?.detail) || `Request failed (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const api = {
  listWorkouts: (params: { limit: number; offset: number; from?: string; to?: string; activity_type?: string; needs_enrichment?: boolean }) => {
    const query = new URLSearchParams({ limit: String(params.limit), offset: String(params.offset) });
    if (params.from) query.set("from", params.from);
    if (params.to) query.set("to", params.to);
    if (params.activity_type) query.set("activity_type", params.activity_type);
    if (params.needs_enrichment) query.set("needs_enrichment", "true");
    return request<{ items: Workout[]; count: number; total_count: number; limit: number; offset: number }>(`/workouts?${query.toString()}`);
  },
  trainingSummary: () => request<TrainingSummary>("/training-summary"),
  chartData: (params: { grain: "day" | "week"; from?: string; to?: string }) => {
    const query = new URLSearchParams({ grain: params.grain });
    if (params.from) query.set("from", params.from);
    if (params.to) query.set("to", params.to);
    return request<ChartData>(`/chart-data?${query.toString()}`);
  },
  createWorkout: (input: WorkoutInput) =>
    request<Workout>("/workouts", { method: "POST", body: JSON.stringify(input) }),
  updateWorkout: (id: string, input: Partial<WorkoutInput>) =>
    request<Workout>(`/workouts/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  deleteWorkout: (id: string) => request<void>(`/workouts/${id}`, { method: "DELETE" }),
};

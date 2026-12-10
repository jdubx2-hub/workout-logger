export type Workout = {
  id: string;
  activity_type: string;
  started_at: string | null;
  local_date: string;
  timezone: string | null;
  duration_seconds: number | null;
  distance_m: number | null;
  elevation_gain_m: number | null;
  max_elevation_m: number | null;
  source: string;
  source_record_id: string | null;
  pack_weight_lb: number | null;
  session_rpe: number | null;
  notes: string | null;
  response: "better" | "unchanged" | "worse" | null;
  response_body_area: string | null;
  response_notes: string | null;
};

export type WorkoutInput = {
  activity_type: string;
  local_date: string;
  distance_m?: number | null;
  elevation_gain_m?: number | null;
  max_elevation_m?: number | null;
  duration_seconds?: number | null;
  pack_weight_lb?: number | null;
  session_rpe?: number | null;
  notes?: string | null;
};

const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:8000/api/v1";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    throw new Error(detail?.detail ?? `Request failed (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const api = {
  listWorkouts: () => request<{ items: Workout[]; count: number }>("/workouts?limit=20"),
  createWorkout: (input: WorkoutInput) =>
    request<Workout>("/workouts", { method: "POST", body: JSON.stringify(input) }),
  updateWorkout: (id: string, input: Partial<WorkoutInput>) =>
    request<Workout>(`/workouts/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
  deleteWorkout: (id: string) => request<void>(`/workouts/${id}`, { method: "DELETE" }),
};

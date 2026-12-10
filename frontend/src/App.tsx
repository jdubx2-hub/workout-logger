import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Activity, Bike, CalendarDays, Footprints, Plus, RefreshCw, Save, Trash2, X } from "lucide-react";
import { api, type Workout, type WorkoutInput } from "./api";

const today = new Date().toLocaleDateString("en-CA");

function formatDistance(meters: number | null) {
  return meters == null ? "—" : `${(meters / 1609.344).toFixed(1)} mi`;
}
function formatGain(meters: number | null) {
  return meters == null ? "—" : `${Math.round(meters * 3.28084).toLocaleString()} ft`;
}
function formatMaxElevation(meters: number | null) {
  return meters == null ? "—" : `${Math.round(meters * 3.28084).toLocaleString()} ft`;
}
function formatDuration(seconds: number | null) {
  if (seconds == null) return "—";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}
function prettyDate(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
function activityIcon(type: string) {
  const normalized = type.toLowerCase();
  if (normalized.includes("bike") || normalized.includes("cycl")) return <Bike size={17} />;
  if (normalized.includes("run") || normalized.includes("hike") || normalized.includes("walk")) return <Footprints size={17} />;
  return <Activity size={17} />;
}

const emptyForm = (): WorkoutInput => ({
  activity_type: "Hike",
  local_date: today,
  distance_m: null,
  elevation_gain_m: null,
  max_elevation_m: null,
  duration_seconds: null,
  pack_weight_lb: null,
  session_rpe: null,
  notes: "",
});

export default function App() {
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Workout | null>(null);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [form, setForm] = useState<WorkoutInput>(emptyForm());

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const result = await api.listWorkouts();
      setWorkouts(result.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load workouts");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void refresh(); }, []);

  const totals = useMemo(() => ({
    count: workouts.length,
    miles: workouts.reduce((sum, item) => sum + (item.distance_m ?? 0), 0) / 1609.344,
    gain: workouts.reduce((sum, item) => sum + (item.elevation_gain_m ?? 0), 0) * 3.28084,
  }), [workouts]);

  function startCreate() {
    setForm(emptyForm());
    setEditing(null);
    setCreating(true);
  }

  function startEdit(workout: Workout) {
    setForm({
      activity_type: workout.activity_type,
      local_date: workout.local_date,
      distance_m: workout.distance_m,
      elevation_gain_m: workout.elevation_gain_m,
      max_elevation_m: workout.max_elevation_m,
      duration_seconds: workout.duration_seconds,
      pack_weight_lb: workout.pack_weight_lb,
      session_rpe: workout.session_rpe,
      notes: workout.notes ?? "",
    });
    setEditing(workout);
    setCreating(false);
  }

  type NumericWorkoutField = "distance_m" | "elevation_gain_m" | "max_elevation_m" | "duration_seconds" | "pack_weight_lb" | "session_rpe";

  function setNumber(field: NumericWorkoutField, value: string) {
    setForm(current => ({ ...current, [field]: value === "" ? null : Number(value) }));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (editing) await api.updateWorkout(editing.id, form);
      else await api.createWorkout(form);
      setEditing(null);
      setCreating(false);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save workout");
    } finally {
      setSaving(false);
    }
  }

  async function deleteWorkout(workout: Workout) {
    const label = `${workout.activity_type} on ${prettyDate(workout.local_date)}`;
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return;
    setDeletingId(workout.id);
    setError("");
    try {
      await api.deleteWorkout(workout.id);
      if (editing?.id === workout.id) {
        setEditing(null);
        setCreating(false);
      }
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete workout");
    } finally {
      setDeletingId(null);
    }
  }

  const isFormOpen = creating || editing !== null;

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark"><Activity size={18} /></span><span>workout<span className="brand-light">logger</span></span></a>
        <div className="top-actions"><span className="private-label"><span className="status-dot" /> Personal log</span><button className="icon-button" onClick={() => void refresh()} aria-label="Refresh"><RefreshCw size={17} /></button></div>
      </header>

      <section className="page-heading">
        <div>
          <div className="eyebrow">TRAINING JOURNAL</div>
          <h1>Your workouts</h1>
          <p className="subheading">A simple record of the work you put in.</p>
        </div>
        <button className="primary-button" onClick={startCreate}><Plus size={17} /> Log workout</button>
      </section>

      <section className="summary-strip" aria-label="Recent workout summary">
        <div className="summary-item"><span className="summary-value">{totals.count}</span><span className="summary-label">Recent sessions</span></div>
        <div className="summary-divider" />
        <div className="summary-item"><span className="summary-value">{totals.miles.toFixed(1)} <small>mi</small></span><span className="summary-label">Distance shown</span></div>
        <div className="summary-divider" />
        <div className="summary-item"><span className="summary-value">{Math.round(totals.gain).toLocaleString()} <small>ft</small></span><span className="summary-label">Elevation shown</span></div>
      </section>

      {isFormOpen && (
        <section className="editor-card">
          <div className="editor-heading">
            <div><div className="eyebrow">{editing ? "UPDATE SESSION" : "NEW SESSION"}</div><h2>{editing ? "Edit workout" : "Log a workout"}</h2></div>
            <button className="icon-button" onClick={() => { setEditing(null); setCreating(false); }} aria-label="Close"><X size={18} /></button>
          </div>
          <form onSubmit={save}>
            <div className="form-grid">
              <label>Activity<select value={form.activity_type} onChange={e => setForm(v => ({ ...v, activity_type: e.target.value }))}><option>Hike</option><option>Run</option><option>Bike</option><option>Gym</option><option>Snowboard</option><option>Swim</option><option>Other</option></select></label>
              <label>Date<input type="date" required value={form.local_date} onChange={e => setForm(v => ({ ...v, local_date: e.target.value }))} /></label>
              <label>Distance <span>(miles)</span><input type="number" min="0" step="0.1" placeholder="e.g. 8.5" value={form.distance_m == null ? "" : (form.distance_m / 1609.344).toString()} onChange={e => setNumber("distance_m", e.target.value === "" ? "" : String(Number(e.target.value) * 1609.344))} /></label>
              <label>Elevation gain <span>(feet)</span><input type="number" min="0" step="50" placeholder="e.g. 2400" value={form.elevation_gain_m == null ? "" : Math.round(form.elevation_gain_m * 3.28084).toString()} onChange={e => setNumber("elevation_gain_m", e.target.value === "" ? "" : String(Number(e.target.value) / 3.28084))} /></label>
              <label>Max elevation <span>(feet)</span><input type="number" min="0" step="50" placeholder="e.g. 10,800" value={form.max_elevation_m == null ? "" : Math.round(form.max_elevation_m * 3.28084).toString()} onChange={e => setNumber("max_elevation_m", e.target.value === "" ? "" : String(Number(e.target.value) / 3.28084))} /></label>
              <label>Duration <span>(minutes)</span><input type="number" min="0" step="5" placeholder="e.g. 180" value={form.duration_seconds == null ? "" : Math.round(form.duration_seconds / 60).toString()} onChange={e => setNumber("duration_seconds", e.target.value === "" ? "" : String(Number(e.target.value) * 60))} /></label>
              <label>Pack weight <span>(lb)</span><input type="number" min="0" step="0.5" placeholder="e.g. 18" value={form.pack_weight_lb ?? ""} onChange={e => setNumber("pack_weight_lb", e.target.value)} /></label>
              <label>Effort <span>(RPE 1–10)</span><input type="number" min="1" max="10" step="1" placeholder="e.g. 6" value={form.session_rpe ?? ""} onChange={e => setNumber("session_rpe", e.target.value)} /></label>
              <label className="wide-field">Notes<textarea rows={2} placeholder="Anything worth remembering about this session…" value={form.notes ?? ""} onChange={e => setForm(v => ({ ...v, notes: e.target.value }))} /></label>
            </div>
            <div className="form-footer"><span className="helper-text">Only fill in what you know. You can add details later.</span><button className="primary-button" disabled={saving}>{saving ? "Saving…" : <><Save size={16} /> Save workout</>}</button></div>
          </form>
        </section>
      )}

      <section className="inbox-section">
        <div className="section-heading"><div><h2>Recent activity</h2><span className="section-caption">Latest 20 sessions</span></div><span className="count-pill">{workouts.length}</span></div>
        {error && <div className="error-banner">{error}<span>Is the API running on localhost:8000?</span></div>}
        {loading ? <div className="empty-state">Loading workouts…</div> : workouts.length === 0 ? (
          <div className="empty-state"><div className="empty-icon"><CalendarDays size={22} /></div><h3>No workouts yet</h3><p>Log your first session to start building your training history.</p><button className="secondary-button" onClick={startCreate}><Plus size={16} /> Add first workout</button></div>
        ) : (
          <div className="workout-list">
            <div className="list-header"><span>SESSION</span><span>DISTANCE</span><span>GAIN</span><span>MAX ELEV.</span><span>TIME</span><span>PACK</span><span>RPE</span><span /></div>
            {workouts.map(workout => (
              <div className="workout-row" key={workout.id} role="button" tabIndex={0} onClick={() => startEdit(workout)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); startEdit(workout); } }}>
                <span className="session-cell"><span className="activity-icon">{activityIcon(workout.activity_type)}</span><span className="session-info"><strong>{workout.activity_type}</strong><small>{prettyDate(workout.local_date)} <i className={workout.source === "oura" ? "source-tag" : "source-manual"}>{workout.source === "oura" ? "OURA" : "MANUAL"}</i></small></span></span>
                <span className="data-cell">{formatDistance(workout.distance_m)}</span>
                <span className="data-cell">{formatGain(workout.elevation_gain_m)}</span>
                <span className="data-cell">{formatMaxElevation(workout.max_elevation_m)}</span>
                <span className="data-cell muted-cell">{formatDuration(workout.duration_seconds)}</span>
                <span className="data-cell">{workout.pack_weight_lb == null ? "—" : `${workout.pack_weight_lb} lb`}</span>
                <span className="data-cell">{workout.session_rpe == null ? "—" : <span className="rpe-value">{workout.session_rpe}</span>}</span>
                <button className="delete-button" type="button" aria-label={`Delete ${workout.activity_type} on ${prettyDate(workout.local_date)}`} title="Delete workout" disabled={deletingId === workout.id} onClick={event => { event.stopPropagation(); void deleteWorkout(workout); }}><Trash2 size={16} /></button>
              </div>
            ))}
          </div>
        )}
      </section>
      <footer><span>WORKOUT LOGGER</span><span>Small steps, consistent progress.</span></footer>
    </main>
  );
}

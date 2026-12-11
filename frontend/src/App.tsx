import { useEffect, useState, type FormEvent } from "react";
import { Activity, Bike, CalendarDays, Footprints, Plus, RefreshCw, Save, Trash2, X } from "lucide-react";
import { api, type Workout, type WorkoutInput, type TrainingSummary } from "./api";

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
  const [summary, setSummary] = useState<TrainingSummary | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [activityType, setActivityType] = useState("");
  const [needsEnrichment, setNeedsEnrichment] = useState(false);
  const pageSize = 25;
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
      const [result, wholeHistory] = await Promise.all([
        api.listWorkouts({
          limit: pageSize,
          offset: page * pageSize,
          from: dateFrom || undefined,
          to: dateTo || undefined,
          activity_type: activityType || undefined,
          needs_enrichment: needsEnrichment,
        }),
        api.trainingSummary(),
      ]);
      setWorkouts(result.items);
      setTotalCount(result.total_count);
      setSummary(wholeHistory);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load workouts");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void refresh(); }, [page, dateFrom, dateTo, activityType, needsEnrichment]);

  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const firstVisible = totalCount === 0 ? 0 : page * pageSize + 1;
  const lastVisible = Math.min((page + 1) * pageSize, totalCount);
  const dateRange = summary?.first_date && summary?.last_date
    ? `${prettyDate(summary.first_date)} – ${prettyDate(summary.last_date)}`
    : "No history yet";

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

      <section className="summary-strip" aria-label="Whole workout history summary">
        <div className="summary-item"><span className="summary-value">{summary?.total_workouts ?? "—"}</span><span className="summary-label">Total workouts</span></div>
        <div className="summary-divider" />
        <div className="summary-item"><span className="summary-value summary-date">{dateRange}</span><span className="summary-label">Full date range</span></div>
        <div className="summary-divider" />
        <div className="summary-item"><span className="summary-value">{summary ? (summary.distance_m / 1609.344).toFixed(1) : "—"} <small>mi</small></span><span className="summary-label">Total distance</span></div>
        <div className="summary-divider" />
        <div className="summary-item"><span className="summary-value">{summary ? Math.round(summary.elevation_gain_m * 3.28084).toLocaleString() : "—"} <small>ft</small></span><span className="summary-label">Elevation gain logged</span></div>
      </section>
      {summary && (
        <section className="history-insights">
          <div className="insight-panel">
            <div className="insight-title">ACTIVITY MIX <span>{summary.activities.length} types</span></div>
            <div className="activity-breakdown">
              {summary.activities.map(item => (
                <button key={item.activity_type} className={activityType === item.activity_type ? "activity-chip selected" : "activity-chip"} onClick={() => { setActivityType(current => current === item.activity_type ? "" : item.activity_type); setPage(0); }}>
                  <strong>{item.count}</strong> {item.activity_type}
                </button>
              ))}
            </div>
          </div>
          <button className={needsEnrichment ? "attention-panel selected" : "attention-panel"} onClick={() => { setNeedsEnrichment(value => !value); setPage(0); }}>
            <span><strong>{summary.hike_walk.needs_enrichment}</strong><small> of {summary.hike_walk.total} hikes & walks need details</small></span>
            <span className="attention-action">{needsEnrichment ? "Clear filter" : "Review"}</span>
          </button>
        </section>
      )}

      {creating && (
        <section className="editor-card">
          <div className="editor-heading">
            <div><div className="eyebrow">NEW SESSION</div><h2>Log a workout</h2></div>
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
        <div className="section-heading"><div><h2>Workout history</h2><span className="section-caption">Browse your complete history · {summary?.total_workouts ?? "—"} total records</span></div><span className="count-pill">{totalCount} matches</span></div>
        <div className="filter-bar">
          <label>From<input type="date" value={dateFrom} max={dateTo || undefined} onChange={event => { setDateFrom(event.target.value); setPage(0); }} /></label>
          <label>To<input type="date" value={dateTo} min={dateFrom || undefined} onChange={event => { setDateTo(event.target.value); setPage(0); }} /></label>
          <label>Activity<select value={activityType} onChange={event => { setActivityType(event.target.value); setPage(0); }}><option value="">All activities</option>{(summary?.activities ?? []).map(item => <option key={item.activity_type} value={item.activity_type}>{item.activity_type} ({item.count})</option>)}</select></label>
          <label className="attention-filter"><input type="checkbox" checked={needsEnrichment} onChange={event => { setNeedsEnrichment(event.target.checked); setPage(0); }} /> Needs details</label>
          <button className="clear-filters" onClick={() => { setDateFrom(""); setDateTo(""); setActivityType(""); setNeedsEnrichment(false); setPage(0); }}>Clear filters</button>
        </div>
        {error && <div className="error-banner">{error}<span>Is the API running on localhost:8000?</span></div>}
        {loading ? <div className="empty-state">Loading workouts…</div> : workouts.length === 0 ? (
          <div className="empty-state"><div className="empty-icon"><CalendarDays size={22} /></div><h3>{summary?.total_workouts ? "No matching workouts" : "No workouts yet"}</h3><p>{summary?.total_workouts ? "Try adjusting or clearing your filters." : "Log your first session to start building your training history."}</p>{summary?.total_workouts ? <button className="secondary-button" onClick={() => { setDateFrom(""); setDateTo(""); setActivityType(""); setNeedsEnrichment(false); }}>Clear filters</button> : <button className="secondary-button" onClick={startCreate}><Plus size={16} /> Add first workout</button>}</div>
        ) : (
          <div className="workout-list">
            <div className="list-header"><span>SESSION</span><span>DISTANCE</span><span>GAIN</span><span>MAX ELEV.</span><span>TIME</span><span>PACK</span><span>RPE</span><span /></div>
            {workouts.map(workout => (
              <div className="workout-entry" key={workout.id}>
                <div className={editing?.id === workout.id ? "workout-row active" : "workout-row"} role="button" tabIndex={0} aria-expanded={editing?.id === workout.id} onClick={() => startEdit(workout)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); startEdit(workout); } }}>
                  <span className="session-cell"><span className="activity-icon">{activityIcon(workout.activity_type)}</span><span className="session-info"><strong>{workout.activity_type}</strong><small>{prettyDate(workout.local_date)} <i className={workout.source === "oura" ? "source-tag" : "source-manual"}>{workout.source === "oura" ? "OURA" : "MANUAL"}</i>{(workout.activity_type.toLowerCase().includes("hike") || workout.activity_type.toLowerCase().includes("walk")) && (workout.pack_weight_lb == null || workout.session_rpe == null || workout.elevation_gain_m == null || workout.max_elevation_m == null) ? <i className="needs-tag">NEEDS DETAILS</i> : null}</small></span></span>
                  <span className="data-cell">{formatDistance(workout.distance_m)}</span>
                  <span className="data-cell">{formatGain(workout.elevation_gain_m)}</span>
                  <span className="data-cell">{formatMaxElevation(workout.max_elevation_m)}</span>
                  <span className="data-cell muted-cell">{formatDuration(workout.duration_seconds)}</span>
                  <span className="data-cell">{workout.pack_weight_lb == null ? "—" : `${workout.pack_weight_lb} lb`}</span>
                  <span className="data-cell">{workout.session_rpe == null ? "—" : <span className="rpe-value">{workout.session_rpe}</span>}</span>
                  <button className="delete-button" type="button" aria-label={`Delete ${workout.activity_type} on ${prettyDate(workout.local_date)}`} title="Delete workout" disabled={deletingId === workout.id} onClick={event => { event.stopPropagation(); void deleteWorkout(workout); }}><Trash2 size={16} /></button>
                </div>
                {editing?.id === workout.id && (
                  <section className="inline-editor-card" aria-label={`Edit ${workout.activity_type}`}>
                    <div className="editor-heading">
                      <div><div className="eyebrow">UPDATE SESSION</div><h2>Edit {workout.activity_type.toLowerCase()}</h2></div>
                      <button className="icon-button" type="button" onClick={() => setEditing(null)} aria-label="Close editor"><X size={18} /></button>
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
                      <div className="form-footer"><span className="helper-text">Update the details for this session.</span><div className="editor-actions"><button className="secondary-button" type="button" onClick={() => setEditing(null)}>Cancel</button><button className="primary-button" disabled={saving}>{saving ? "Saving…" : <><Save size={16} /> Save changes</>}</button></div></div>
                    </form>
                  </section>
                )}
              </div>
            ))}
          </div>
        )}
        {!loading && totalCount > 0 && (
          <div className="pagination-bar">
            <span>Showing {firstVisible}–{lastVisible} of {totalCount} matching workouts</span>
            <div className="pagination-controls">
              <button className="secondary-button" disabled={page === 0} onClick={() => setPage(value => Math.max(0, value - 1))}>Previous</button>
              <span>Page {page + 1} of {pageCount}</span>
              <button className="secondary-button" disabled={page + 1 >= pageCount} onClick={() => setPage(value => value + 1)}>Next</button>
            </div>
          </div>
        )}
      </section>
      <footer><span>WORKOUT LOGGER</span><span>Small steps, consistent progress.</span></footer>
    </main>
  );
}

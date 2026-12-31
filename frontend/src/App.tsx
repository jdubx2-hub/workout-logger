import { useEffect, useState, type FormEvent } from "react";
import { Activity, Bike, CalendarDays, Footprints, Plus, RefreshCw, Save, Trash2, X } from "lucide-react";
import { api, type Workout, type WorkoutInput, type TrainingSummary, type ChartData } from "./api";

const today = new Date().toLocaleDateString("en-CA");

function formatDistance(meters: number | null) {
  return meters == null ? "—" : `${(meters / 1609.344).toFixed(1)} mi`;
}
function formatGain(meters: number | null) {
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
  duration_seconds: null,
  pack_weight_lb: null,
  session_rpe: null,
  notes: "",
});


type ChartMode = "foot" | "all";
type ChartMetric = "miles" | "minutes" | "elevation";

function TrainingChart({ data, mode, metric, grain, showElevation, selectedTypes }: {
  data: ChartData | null; mode: ChartMode; metric: ChartMetric; grain: "day" | "week";
  showElevation: boolean; selectedTypes: string[];
}) {
  const rows = data?.items ?? [];
  const buckets = [...new Set(rows.map(row => row.bucket))].sort();
  const types = [...new Set(rows.map(row => row.activity_type))].sort();
  const foot = (type: string) => /hike|walk/i.test(type);
  const activeTypes = types.filter(type => selectedTypes.includes(type));
  const values: Record<string, number>[] = buckets.map(bucket => {
    const matching = rows.filter(row => row.bucket === bucket);
    if (mode === "all") return Object.fromEntries(activeTypes.map(type => [type, matching.filter(row => row.activity_type === type).reduce((sum, row) => sum + (row.duration_seconds || 0) / 60, 0)]));
    return {
      primary: matching.filter(row => foot(row.activity_type)).reduce((sum, row) => sum + (metric === "miles" ? row.distance_m / 1609.344 : metric === "minutes" ? row.duration_seconds / 60 : row.elevation_gain_m * 3.28084), 0),
      elevation: matching.filter(row => foot(row.activity_type)).reduce((sum, row) => sum + row.elevation_gain_m * 3.28084, 0),
    };
  });
  const width = 900, height = 270, left = 48, right = 22, top = 16, bottom = 35;
  const plotW = width - left - right, plotH = height - top - bottom;
  const max = Math.max(1, ...values.map(v => mode === "all" ? activeTypes.reduce((sum, type) => sum + (v[type] as number || 0), 0) : v.primary as number));
  const x = (i: number) => left + (buckets.length <= 1 ? plotW / 2 : i * plotW / (buckets.length - 1));
  const y = (v: number, scale = max) => top + plotH - v / Math.max(1, scale) * plotH;
  const areaPath = (points: number[]) => points.length ? `M ${x(0)} ${y(0)} L ${points.map((v,i)=>`${x(i)} ${y(v)}`).join(" L ")} L ${x(points.length-1)} ${y(0)} Z` : "";
  const colors = ["#52785b","#8ba58a","#c18b61","#7898a9","#a78bb7","#c1a64f","#87908a","#bd7770"];
  const dateLabel = (value: string) => new Date(value + "T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric",year:grain==="week"?"2-digit":undefined});
  const primary = values.map(v => v.primary as number || 0);
  const elevation = values.map(v => v.elevation as number || 0);
  const elevationMax = Math.max(1,...elevation);
  let cumulative = buckets.map(() => 0);
  const stacked = activeTypes.map((type,index) => {
    const lower = [...cumulative];
    const upper = buckets.map((bucket,i) => lower[i] + (values[i][type] as number || 0));
    cumulative = upper;
    const topPoints = upper.map((v,i)=>`${x(i)} ${y(v,max)}`);
    const bottomPoints = lower.map((v,i)=>`${x(i)} ${y(v,max)}`).reverse();
    return {type,color:colors[index%colors.length],path: buckets.length ? `M ${topPoints.join(" L ")} L ${bottomPoints.join(" L ")} Z` : ""};
  });
  if (!buckets.length) return <div className="chart-empty">No workouts in this date range yet.</div>;
  return <div className="chart-wrap">
    <svg className="training-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={mode === "all" ? "Stacked workout duration by date" : `Foot activity ${metric} by date`}>
      {[0,0.25,0.5,0.75,1].map(t=><g key={t}><line x1={left} x2={width-right} y1={top+plotH*(1-t)} y2={top+plotH*(1-t)} stroke="#e9ece5" strokeDasharray="3 5"/><text x={left-9} y={top+plotH*(1-t)+4} textAnchor="end" fill="#92998e" fontSize="10">{Math.round(max*t).toLocaleString()}</text></g>)}
      {mode === "all" ? stacked.map(s=><path key={s.type} d={s.path} fill={s.color} fillOpacity=".82" stroke={s.color} strokeWidth="1"/>) : <>
        <path d={areaPath(primary)} fill="#52785b" fillOpacity=".2" stroke="#52785b" strokeWidth="2.5"/>
        {showElevation && <polyline points={elevation.map((v,i)=>`${x(i)},${top+plotH-v/elevationMax*plotH}`).join(" ")} fill="none" stroke="#c18b61" strokeWidth="2.2" strokeDasharray="5 3"/>}
      </>}
      {[0,Math.floor((buckets.length-1)/2),buckets.length-1].filter((v,i,a)=>a.indexOf(v)===i).map(i=><text key={i} x={x(i)} y={height-9} textAnchor={i===0?"start":i===buckets.length-1?"end":"middle"} fill="#858d82" fontSize="10">{dateLabel(buckets[i])}</text>)}
    </svg>
    <div className="chart-legend">{mode === "all" ? activeTypes.map((type,i)=><span key={type}><i style={{background:colors[i%colors.length]}}/>{type}</span>) : <><span><i className="legend-foot"/>Foot activity {metric}</span>{showElevation && <span><i className="legend-elevation"/>Elevation gain (ft)</span>}</>}</div>
  </div>;
}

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
  const [chartData, setChartData] = useState<ChartData | null>(null);
  const [chartMode, setChartMode] = useState<ChartMode>("foot");
  const [chartMetric, setChartMetric] = useState<ChartMetric>("miles");
  const [grain, setGrain] = useState<"day" | "week">("week");
  const [showElevation, setShowElevation] = useState(true);
  const [hasSavedChartTypes, setHasSavedChartTypes] = useState(() => localStorage.getItem("workout-chart-activities") !== null);
  const [selectedTypes, setSelectedTypes] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("workout-chart-activities") || "[]"); } catch { return []; }
  });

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
  useEffect(() => {
    let cancelled = false;
    api.chartData({ grain, from: dateFrom || undefined, to: dateTo || undefined })
      .then(result => { if (!cancelled) setChartData(result); })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : "Unable to load chart data"); });
    return () => { cancelled = true; };
  }, [grain, dateFrom, dateTo, summary?.total_workouts]);
  useEffect(() => {
    if (!chartData) return;
    const available = summary?.activities.map(item => item.activity_type) ?? [...new Set(chartData.items.map(item => item.activity_type))];
    if (!hasSavedChartTypes && available.length) {
      setSelectedTypes(available);
      setHasSavedChartTypes(true);
    } else if (hasSavedChartTypes) {
      setSelectedTypes(current => current.filter(type => available.includes(type)));
    }
  }, [chartData, summary?.activities, hasSavedChartTypes]);
  useEffect(() => {
    if (hasSavedChartTypes) localStorage.setItem("workout-chart-activities", JSON.stringify(selectedTypes));
  }, [selectedTypes, hasSavedChartTypes]);

  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const firstVisible = totalCount === 0 ? 0 : page * pageSize + 1;
  const lastVisible = Math.min((page + 1) * pageSize, totalCount);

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
      duration_seconds: workout.duration_seconds,
      pack_weight_lb: workout.pack_weight_lb,
      session_rpe: workout.session_rpe,
      notes: workout.notes ?? "",
    });
    setEditing(workout);
    setCreating(false);
  }

  type NumericWorkoutField = "distance_m" | "elevation_gain_m" | "duration_seconds" | "pack_weight_lb" | "session_rpe";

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

  const rangeStart = dateFrom || chartData?.first_date;
  const rangeEnd = dateTo || chartData?.last_date;
  const averageBuckets = rangeStart && rangeEnd ? (grain === "day" ? Math.max(1, Math.round((new Date(rangeEnd + "T12:00:00").getTime() - new Date(rangeStart + "T12:00:00").getTime()) / 86400000) + 1) : (() => { const monday = (value: string) => { const d = new Date(value + "T12:00:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); }; return Math.max(1, Math.round((monday(rangeEnd) - monday(rangeStart)) / 604800000) + 1); })()) : 1;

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

      <section className="dashboard-card">
        <div className="chart-heading"><div><div className="eyebrow">YOUR TRAINING, OVER TIME</div><h2>Volume by date</h2><p>See how your effort adds up across activities.</p></div><button className="chart-reset" onClick={() => { setChartMode("foot"); setChartMetric("miles"); setGrain("week"); setShowElevation(true); setSelectedTypes(summary?.activities.map(item=>item.activity_type) ?? []); }}> <RefreshCw size={14}/> Reset chart</button></div>
        <div className="chart-controls">
          <div className="control-group"><span>VIEW</span><div className="segmented"><button className={chartMode==="foot"?"active":""} onClick={()=>setChartMode("foot")}>Foot activity</button><button className={chartMode==="all"?"active":""} onClick={()=>setChartMode("all")}>All activities</button></div></div>
          <div className="control-group"><span>GRAIN</span><div className="segmented"><button className={grain==="day"?"active":""} onClick={()=>setGrain("day")}>Daily</button><button className={grain==="week"?"active":""} onClick={()=>setGrain("week")}>Weekly</button></div></div>
          {chartMode==="foot" && <div className="control-group"><span>METRIC</span><select value={chartMetric} onChange={e=>setChartMetric(e.target.value as ChartMetric)}><option value="miles">Miles</option><option value="minutes">Minutes</option><option value="elevation">Elevation gain</option></select></div>}
          {chartMode==="foot" && chartMetric!=="elevation" && <label className="chart-check"><input type="checkbox" checked={showElevation} onChange={e=>setShowElevation(e.target.checked)}/> Overlay elevation</label>}
          <div className="range-controls"><label>From<input type="date" value={dateFrom} max={dateTo || undefined} onChange={e=>{setDateFrom(e.target.value);setPage(0);}}/></label><label>To<input type="date" value={dateTo} min={dateFrom || undefined} onChange={e=>{setDateTo(e.target.value);setPage(0);}}/></label><button onClick={()=>{setDateFrom("");setDateTo("");setPage(0);}}>All time</button></div>
        </div>
        {chartMode==="all" && <div className="activity-toggles"><span>INCLUDE ACTIVITIES</span>{(summary?.activities ?? []).map(item=>item.activity_type).map(type=><label key={type}><input type="checkbox" checked={selectedTypes.includes(type)} onChange={e=>setSelectedTypes(current=>e.target.checked?[...current,type]:current.filter(value=>value!==type))}/>{type}</label>)}</div>}
        <TrainingChart data={chartData} mode={chartMode} metric={chartMetric} grain={grain} showElevation={showElevation} selectedTypes={selectedTypes}/>
        <div className="chart-stats">
          <div><strong>{chartMode==="all" ? formatDuration((chartData?.items ?? []).filter(item=>selectedTypes.includes(item.activity_type)).reduce((sum,item)=>sum+item.duration_seconds,0)) : chartMetric==="miles" ? ((chartData?.items ?? []).filter(item=>/hike|walk/i.test(item.activity_type)).reduce((sum,item)=>sum+item.distance_m,0)/1609.344).toFixed(1)+" mi" : chartMetric==="minutes" ? formatDuration((chartData?.items ?? []).filter(item=>/hike|walk/i.test(item.activity_type)).reduce((sum,item)=>sum+item.duration_seconds,0)) : Math.round((chartData?.items ?? []).filter(item=>/hike|walk/i.test(item.activity_type)).reduce((sum,item)=>sum+item.elevation_gain_m,0)*3.28084).toLocaleString()+" ft"}</strong><span>Total {chartMode==="all"?"duration":chartMetric}</span></div>
          <div><strong>{chartData?.items.length ? (chartMode==="all" ? (chartData.items.filter(item=>selectedTypes.includes(item.activity_type)).reduce((sum,item)=>sum+item.duration_seconds,0)/60/averageBuckets).toFixed(0)+" min" : chartMetric==="miles" ? ((chartData.items.filter(item=>/hike|walk/i.test(item.activity_type)).reduce((sum,item)=>sum+item.distance_m,0)/1609.344/averageBuckets).toFixed(1)+" mi" : chartMetric==="minutes" ? Math.round(chartData.items.filter(item=>/hike|walk/i.test(item.activity_type)).reduce((sum,item)=>sum+item.duration_seconds,0)/60/averageBuckets)+" min" : Math.round(chartData.items.filter(item=>/hike|walk/i.test(item.activity_type)).reduce((sum,item)=>sum+item.elevation_gain_m,0)*3.28084/averageBuckets)+" ft") : "—"}</strong><span>Average per {grain==="day"?"day":"week"}</span></div>
          <div><strong>{chartData?.items.reduce((sum,item)=>sum+item.workout_count,0) ?? 0}</strong><span>Workouts in range</span></div>
          <div><strong>{chartData?.first_date ? prettyDate(chartData.first_date)+" – "+prettyDate(chartData.last_date!) : "—"}</strong><span>Data coverage</span></div>
        </div>
      </section>

      {creating && (
        <section className="editor-card create-editor-modal" role="dialog" aria-modal="true" aria-labelledby="create-workout-title">
          <div className="editor-heading">
            <div><div className="eyebrow">NEW SESSION</div><h2 id="create-workout-title">Log a workout</h2></div>
            <button type="button" className="icon-button" onClick={() => { setEditing(null); setCreating(false); }} aria-label="Close"><X size={18} /></button>
          </div>
          <form onSubmit={save}>
            <div className="form-grid">
              <label>Activity<select value={form.activity_type} onChange={e => setForm(v => ({ ...v, activity_type: e.target.value }))}><option>Hike</option><option>Run</option><option>Bike</option><option>Gym</option><option>Snowboard</option><option>Swim</option><option>Other</option></select></label>
              <label>Date<input type="date" required value={form.local_date} onChange={e => setForm(v => ({ ...v, local_date: e.target.value }))} /></label>
              <label>Distance <span>(miles)</span><input type="number" min="0" step="0.1" placeholder="e.g. 8.5" value={form.distance_m == null ? "" : (form.distance_m / 1609.344).toString()} onChange={e => setNumber("distance_m", e.target.value === "" ? "" : String(Number(e.target.value) * 1609.344))} /></label>
              <label>Elevation gain <span>(feet)</span><input type="number" min="0" step="50" placeholder="e.g. 2400" value={form.elevation_gain_m == null ? "" : Math.round(form.elevation_gain_m * 3.28084).toString()} onChange={e => setNumber("elevation_gain_m", e.target.value === "" ? "" : String(Number(e.target.value) / 3.28084))} /></label>
              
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
            <div className="list-header"><span>SESSION</span><span>DISTANCE</span><span>GAIN</span><span>TIME</span><span>PACK</span><span>RPE</span><span /></div>
            {workouts.map(workout => (
              <div className="workout-entry" key={workout.id}>
                <div className={editing?.id === workout.id ? "workout-row active" : "workout-row"} role="button" tabIndex={0} aria-expanded={editing?.id === workout.id} onClick={() => startEdit(workout)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); startEdit(workout); } }}>
                  <span className="session-cell"><span className="activity-icon">{activityIcon(workout.activity_type)}</span><span className="session-info"><strong>{workout.activity_type}</strong><small>{prettyDate(workout.local_date)} <i className={workout.source === "apple_health" ? "source-tag" : "source-manual"}>{workout.source === "apple_health" ? "APPLE HEALTH" : "MANUAL"}</i>{(workout.activity_type.toLowerCase().includes("hike") || workout.activity_type.toLowerCase().includes("walk")) && (workout.pack_weight_lb == null || workout.session_rpe == null || workout.elevation_gain_m == null) ? <i className="needs-tag">NEEDS DETAILS</i> : null}</small></span></span>
                  <span className="data-cell">{formatDistance(workout.distance_m)}</span>
                  <span className="data-cell">{formatGain(workout.elevation_gain_m)}</span>
                  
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

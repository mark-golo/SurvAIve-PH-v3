export function MetricCard({ label, value, color }) {
  return (
    <div className="glass rounded-xl p-3">
      <p className="text-xl font-black" style={{ color }}>{value}</p>
      <p className="text-[10px] text-slate-500 mt-0.5 uppercase tracking-wider">{label}</p>
    </div>
  )
}

/**
 * Canonical loading placeholder. Use while data is being fetched.
 *
 * @param {string} [message] - Optional status text (defaults to "Loading…")
 */
export function LoadingState({ message = 'Loading…' }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 gap-3">
      <div className="w-8 h-8 rounded-full border-2 border-slate-700 border-t-[var(--neon-blue)] animate-spin" />
      <p className="text-xs text-slate-400">{message}</p>
    </div>
  )
}

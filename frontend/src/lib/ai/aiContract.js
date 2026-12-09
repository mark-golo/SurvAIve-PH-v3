// Shared intelligence result contract — used by all three approved AI domains.
// Callers spread this into their existing return shape (additive, backward-compatible).
//
// Fields:
//   generatedAt        ISO timestamp of when this result was produced
//   engineVersion      '<engine-id>-v<n>' string for deterministic regression tracing
//   inputRecordIds     IDs of Supabase records used as input (empty when not applicable)
//   factors            Explanation fragments — label, optional value and contribution
//   confidence         0–1 numeric or 'high'/'medium'/'low' string, null when not meaningful
//   limitations        Human-readable reasons the result may be inaccurate or incomplete
//   requiresHumanReview true when the AI output MUST be reviewed before operational use

export function makeContractFields({
  engineId,
  version,
  inputRecordIds = [],
  factors = [],
  confidence = null,
  limitations = [],
  requiresHumanReview = false,
}) {
  return {
    generatedAt:         new Date().toISOString(),
    engineVersion:       `${engineId}-${version}`,
    inputRecordIds,
    factors,
    confidence,
    limitations,
    requiresHumanReview,
  }
}

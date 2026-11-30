import type { Candidate } from "@/shared/types";

/**
 * Small fuzzy matcher. Direct substrings rank highest; otherwise a
 * subsequence match is accepted with a gap penalty. This mirrors the feel of
 * Emacs completion without pulling in a dependency.
 */
export function fuzzyScore(query: string, text: string): number {
  if (!query) return 0;
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  if (!t) return -1;

  const direct = t.indexOf(q);
  if (direct >= 0) {
    return 1000 - direct * 2 - (t.length - q.length) * 0.01;
  }

  let cursor = 0;
  let score = 0;
  let streak = 0;
  let previous = -2;

  for (const char of q) {
    const found = t.indexOf(char, cursor);
    if (found < 0) return -1;
    if (found === previous + 1) {
      streak += 1;
      score += 4 + streak;
    } else {
      streak = 0;
      score += 1;
      score -= Math.min(6, (found - cursor) * 0.15);
    }
    previous = found;
    cursor = found + 1;
  }

  return score + 10 - t.length * 0.01;
}

export function scoreCandidate(query: string, candidate: Candidate): number {
  if (!query) return 0;
  const label = fuzzyScore(query, candidate.label);
  const value = fuzzyScore(query, candidate.value);
  const description = candidate.description ? fuzzyScore(query, candidate.description) * 0.4 : -1;
  return Math.max(label, value, description);
}

export function filterCandidates(
  query: string,
  candidates: Candidate[],
  limit = 60,
): Candidate[] {
  const trimmed = query.trim();
  if (!trimmed) return candidates.slice(0, limit);

  const scored = candidates
    .map((candidate) => ({ candidate, score: scoreCandidate(trimmed, candidate) }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map((entry) => entry.candidate);
}

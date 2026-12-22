// Only cassava locus IDs (Manes.01G000000) are keys of the expression table.
const MANES_ID = /^manes[._]\w+/i;

export const isManesId = (query) => MANES_ID.test(query.trim());

// Resolves to null when the query is not a locus ID or the gene has no data,
// otherwise { status: "ok" | "error", data? }.
export async function lookupExpression(query) {
  const geneId = query.trim();
  if (!isManesId(geneId)) return null;
  try {
    const res = await fetch(`/api/expression/${encodeURIComponent(geneId)}`);
    if (res.ok) return { status: "ok", data: await res.json() };
    if (res.status === 404) return null;
  } catch {
    // Network failure: reported the same way as a server error.
  }
  return { status: "error" };
}

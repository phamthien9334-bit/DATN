// Only cassava locus IDs (Manes.01G000000) are keys of the expression table.
const MANES_ID = /^manes[._]\w+/i;

export const isManesId = (query) => MANES_ID.test(query.trim());

// Resolves to null when the query is not a locus ID or the gene has no data,
// otherwise { status: "ok" | "login" | "denied" | "error", data? }.
export async function lookupExpression(query, token) {
  const geneId = query.trim();
  if (!isManesId(geneId)) return null;
  if (!token) return { status: "login" };

  try {
    const res = await fetch(`/api/expression/${encodeURIComponent(geneId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) return { status: "ok", data: await res.json() };
    if (res.status === 404) return null;
    if (res.status === 401) return { status: "login" };
    if (res.status === 403) return { status: "denied" };
  } catch {
    // Network failure: reported the same way as a server error.
  }
  return { status: "error" };
}

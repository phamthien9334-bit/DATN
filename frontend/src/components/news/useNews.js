import { useEffect, useState } from "react";

// Loads the latest cassava articles: `articles` is research, `domestic` is Vietnamese news. `status` is "loading", "ready" or "error".
export default function useNews(limit = 100) {
  const [state, setState] = useState({ status: "loading", articles: [], domestic: [], updatedAt: null });

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/news?limit=${limit}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => setState({ status: "ready", articles: data.articles, domestic: data.domestic ?? [], updatedAt: data.updated_at * 1000 }))
      .catch((error) => {
        if (error.name !== "AbortError") setState({ status: "error", articles: [], domestic: [], updatedAt: null });
      });
    return () => controller.abort();
  }, [limit]);

  return state;
}

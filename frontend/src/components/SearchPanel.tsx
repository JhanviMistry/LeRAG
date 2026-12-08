import { FormEvent, useState } from "react";
import { searchDocuments } from "../api";
import { ApiError, SearchHit } from "../types";

interface SearchPanelProps {
  token: string;
  matterId: string | null;
  onUnauthorized: () => void;
}

export function SearchPanel({ token, matterId, onUnauthorized }: SearchPanelProps) {
  const [question, setQuestion] = useState("liability cap delayed delivery");
  const [topK, setTopK] = useState(5);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hits, setHits] = useState<SearchHit[] | null>(null);

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const res = await searchDocuments(token, {
        question: question.trim(),
        matter_id: matterId,
        top_k: topK,
      });
      setHits(res);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? err.message : "Search failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="stack">
      <div className="card">
        <h2>Hybrid Retrieval Inspector</h2>
        <p className="muted">
          Inspect Reciprocal Rank Fusion (RRF) across vector similarity and PostgreSQL
          full-text search under the current user&apos;s RLS policy.
        </p>

        <form onSubmit={handleSearch} className="stack">
          <div className="row">
            <label className="field grow">
              <span>Search Query</span>
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                maxLength={1000}
              />
            </label>

            <label className="field narrow">
              <span>Top K</span>
              <input
                type="number"
                min={1}
                max={20}
                value={topK}
                onChange={(e) => setTopK(Number(e.target.value) || 5)}
              />
            </label>
          </div>

          <button type="submit" className="primary-btn" disabled={loading}>
            {loading ? "Searching..." : "Run hybrid search"}
          </button>
        </form>

        {error && <div className="alert alert-error">{error}</div>}
      </div>

      {hits && (
        <div className="stack">
          {hits.length === 0 ? (
            <div className="card">
              <p className="muted">No passages returned for this user and scope.</p>
            </div>
          ) : (
            hits.map((h, idx) => (
              <div key={h.chunk_id} className="card stack">
                <div className="result-header">
                  <strong>
                    #{idx + 1} · {h.citation}
                  </strong>
                  <span className="muted">
                    RRF: {h.score.toFixed(4)} | sim:{" "}
                    {h.similarity === null ? "n/a" : h.similarity.toFixed(3)} | vec#
                    {h.vector_rank ?? "-"} / kw#{h.keyword_rank ?? "-"}
                  </span>
                </div>
                <p className="passage-text">{h.text}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
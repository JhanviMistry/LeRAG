import { FormEvent, useState } from "react";
import { askQuestion } from "../api";
import { ApiError, AskResponse } from "../types";

interface AskPanelProps {
  token: string;
  matterId: string | null;
  onUnauthorized: () => void;
}

const SAMPLE_QUESTIONS = [
  "What is the liability cap for delayed delivery?",
  "What is the recommended settlement range?",
  "Who gets the residuary estate?",
  "Who has been appointed as mediator in the dispute?",
];

export function AskPanel({ token, matterId, onUnauthorized }: AskPanelProps) {
  const [question, setQuestion] = useState(SAMPLE_QUESTIONS[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AskResponse | null>(null);

  async function handleAsk(e: FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const res = await askQuestion(token, {
        question: question.trim(),
        matter_id: matterId,
      });
      setResult(res);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? err.message : "Failed to query /ask.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="stack">
      <div className="card">
        <h2>Cited Question Answering</h2>
        <p className="muted">
          Answers are generated only from RLS-permitted passages and refused if similarity is
          too low or quotes cannot be verified verbatim against retrieved chunks.
        </p>

        <div className="demo-pills">
          {SAMPLE_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              className="pill-btn"
              onClick={() => setQuestion(q)}
            >
              {q}
            </button>
          ))}
        </div>

        <form onSubmit={handleAsk} className="stack">
          <label className="field">
            <span>Question</span>
            <textarea
              rows={3}
              maxLength={1000}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question grounded in your permitted case files..."
            />
          </label>

          <button type="submit" className="primary-btn" disabled={loading}>
            {loading ? "Retrieving & verifying..." : "Ask with citations"}
          </button>
        </form>

        {error && <div className="alert alert-error">{error}</div>}
      </div>

      {result && (
        <div className="card stack">
          <div className="result-header">
            <span
              className={`badge ${
                result.status === "answered" ? "badge-ok" : "badge-warn"
              }`}
            >
              {result.status}
            </span>
            <span className="muted">{result.reason}</span>
          </div>

          {result.claims.length > 0 ? (
            <div className="stack">
              {result.claims.map((c, idx) => (
                <div key={idx} className="claim-box">
                  <p className="claim-text">{c.text}</p>
                  <blockquote className="quote-box">“{c.quote}”</blockquote>
                  <div className="meta-line">
                    Citation: <strong>{c.citation}</strong> (p. {c.page})
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">No verified claims returned for this query.</p>
          )}

          {result.sources.length > 0 && (
            <div>
              <h3>Retrieved Sources (RLS-Scoped)</h3>
              <ul className="source-list">
                {result.sources.map((s, i) => (
                  <li key={`${s.citation}-${i}`}>
                    <span>{s.citation}</span>
                    <span className="muted">
                      similarity:{" "}
                      {s.similarity === null ? "keyword-only" : s.similarity.toFixed(3)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
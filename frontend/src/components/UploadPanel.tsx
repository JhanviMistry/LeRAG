import { FormEvent, useState } from "react";
import { uploadDocument } from "../api";
import { ApiError, Matter } from "../types";

interface UploadPanelProps {
  token: string;
  matters: Matter[];
  selectedMatterId: string | null;
  onUnauthorized: () => void;
}

export function UploadPanel({
  token,
  matters,
  selectedMatterId,
  onUnauthorized,
}: UploadPanelProps) {
  const [matterId, setMatterId] = useState(selectedMatterId || matters[0]?.id || "");
  const [title, setTitle] = useState("");
  const [docType, setDocType] = useState("correspondence");
  const [confidentiality, setConfidentiality] = useState<"standard" | "privileged">(
    "standard"
  );
  const [pageText, setPageText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const effectiveMatterId = matterId || selectedMatterId || matters[0]?.id || "";

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setCreatedId(null);

    const pages = pageText
      .split(/\n---PAGE---\n/i)
      .map((p) => p.trim())
      .filter(Boolean);

    if (!effectiveMatterId) {
      setError("Select a target matter first.");
      return;
    }
    if (pages.length === 0) {
      setError("Enter at least one page of document text.");
      return;
    }

    setLoading(true);
    try {
      const res = await uploadDocument(token, {
        matter_id: effectiveMatterId,
        title: title.trim(),
        doc_type: docType.trim() || "note",
        confidentiality,
        pages,
      });
      setCreatedId(res.document_id);
      setTitle("");
      setPageText("");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? err.message : "Upload failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card">
      <h2>Ingest Case Document</h2>
      <p className="muted">
        Tests <code>app.can_write(matter_id)</code> and database write enforcement. Separate
        multiple pages with a line containing <code>---PAGE---</code>.
      </p>

      <form onSubmit={handleUpload} className="stack">
        <div className="row">
          <label className="field grow">
            <span>Matter</span>
            <select
              value={effectiveMatterId}
              onChange={(e) => setMatterId(e.target.value)}
            >
              {matters.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.client_ref})
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Confidentiality</span>
            <select
              value={confidentiality}
              onChange={(e) =>
                setConfidentiality(e.target.value as "standard" | "privileged")
              }
            >
              <option value="standard">standard</option>
              <option value="privileged">privileged</option>
            </select>
          </label>
        </div>

        <div className="row">
          <label className="field grow">
            <span>Document Title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              maxLength={300}
              placeholder="e.g., Supplementary Witness Note"
            />
          </label>

          <label className="field">
            <span>Document Type</span>
            <input
              type="text"
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              required
              maxLength={50}
            />
          </label>
        </div>

        <label className="field">
          <span>Page Content</span>
          <textarea
            rows={6}
            value={pageText}
            onChange={(e) => setPageText(e.target.value)}
            required
            placeholder="Paste page 1 text...&#10;---PAGE---&#10;Paste page 2 text..."
          />
        </label>

        {error && <div className="alert alert-error">{error}</div>}
        {createdId && (
          <div className="alert alert-ok">
            Ingested document ID: <code>{createdId}</code>
          </div>
        )}

        <button type="submit" className="primary-btn" disabled={loading}>
          {loading ? "Chunking, embedding & indexing..." : "Upload document"}
        </button>
      </form>
    </div>
  );
}
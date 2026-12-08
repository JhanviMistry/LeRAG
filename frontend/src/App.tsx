import { useEffect, useState } from "react";
import { getMatters } from "./api";
import { AskPanel } from "./components/AskPanel";
import { LoginPanel } from "./components/LoginPanel";
import { SearchPanel } from "./components/SearchPanel";
import { UploadPanel } from "./components/UploadPanel";
import { Matter, TokenResponse } from "./types";

type Tab = "ask" | "search" | "upload";

export function App() {
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [session, setSession] = useState<TokenResponse | null>(null);
  const [matters, setMatters] = useState<Matter[]>([]);
  const [selectedMatterId, setSelectedMatterId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("ask");
  const [mattersError, setMattersError] = useState<string | null>(null);

  function handleLogout() {
    setSession(null);
    setUserEmail(null);
    setMatters([]);
    setSelectedMatterId(null);
    setMattersError(null);
  }

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    setMattersError(null);

    getMatters(session.access_token)
      .then((rows) => {
        if (cancelled) return;
        setMatters(rows);
        setSelectedMatterId(null);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 401) {
          handleLogout();
        } else {
          setMattersError("Unable to load matters for this session.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [session]);

  if (!session || !userEmail) {
    return (
      <main className="container">
        <header className="topbar">
          <div>
            <h1>LeRAG</h1>
            <p className="muted">Zero-Trust Matter-Isolated Legal RAG Architecture Demo</p>
          </div>
        </header>
        <LoginPanel
          onAuthenticated={(email, token) => {
            setUserEmail(email);
            setSession(token);
          }}
        />
      </main>
    );
  }

  return (
    <main className="container">
      <header className="topbar">
        <div>
          <h1>LeRAG</h1>
          <p className="muted">
            Signed in as <strong>{userEmail}</strong> · TTL {session.expires_in}s
          </p>
        </div>

        <div className="topbar-actions">
          <label className="matter-picker">
            <span>Matter Scope</span>
            <select
              value={selectedMatterId ?? ""}
              onChange={(e) => setSelectedMatterId(e.target.value || null)}
            >
              <option value="">All permitted matters ({matters.length})</option>
              {matters.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.client_ref})
                </option>
              ))}
            </select>
          </label>

          <button type="button" className="secondary-btn" onClick={handleLogout}>
            Sign out
          </button>
        </div>
      </header>

      {mattersError && <div className="alert alert-error">{mattersError}</div>}

      <nav className="tabs" role="tablist">
        <button
          type="button"
          className={activeTab === "ask" ? "tab active" : "tab"}
          onClick={() => setActiveTab("ask")}
        >
          Ask (Cited)
        </button>
        <button
          type="button"
          className={activeTab === "search" ? "tab active" : "tab"}
          onClick={() => setActiveTab("search")}
        >
          Hybrid Search
        </button>
        <button
          type="button"
          className={activeTab === "upload" ? "tab active" : "tab"}
          onClick={() => setActiveTab("upload")}
        >
          Upload Doc
        </button>
      </nav>

      {activeTab === "ask" && (
        <AskPanel
          token={session.access_token}
          matterId={selectedMatterId}
          onUnauthorized={handleLogout}
        />
      )}

      {activeTab === "search" && (
        <SearchPanel
          token={session.access_token}
          matterId={selectedMatterId}
          onUnauthorized={handleLogout}
        />
      )}

      {activeTab === "upload" && (
        <UploadPanel
          token={session.access_token}
          matters={matters}
          selectedMatterId={selectedMatterId}
          onUnauthorized={handleLogout}
        />
      )}
    </main>
  );
}
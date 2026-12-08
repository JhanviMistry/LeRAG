import { FormEvent, useState } from "react";
import { login } from "../api";
import { ApiError, TokenResponse } from "../types";

interface LoginPanelProps {
  onAuthenticated: (email: string, token: TokenResponse) => void;
}

const DEMO_USERS = [
  { label: "Alice (Commercial)", email: "alice@demo-firm.test" },
  { label: "Ben (Private Client)", email: "ben@demo-firm.test" },
  { label: "Chloe (Restricted/Guest)", email: "chloe@demo-firm.test" },
  { label: "Eve (Unassigned)", email: "eve@demo-firm.test" },
];

export function LoginPanel({ onAuthenticated }: LoginPanelProps) {
  const defaultDemoPassword =
    (import.meta.env.VITE_DEMO_PASSWORD as string | undefined) || "";
  const [email, setEmail] = useState("alice@demo-firm.test");
  const [password, setPassword] = useState(defaultDemoPassword);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const token = await login(email, password);
      onAuthenticated(email.trim().toLowerCase(), token);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Could not reach the API server.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card auth-card">
      <h2>Sign in to Matter Workspace</h2>
      <p className="muted">
        Your session token proves identity (<code>sub</code>). Matter visibility and write
        permissions are enforced in PostgreSQL via Row-Level Security.
      </p>

      <div className="demo-pills" aria-label="Quick fill demo accounts">
        {DEMO_USERS.map((u) => (
          <button
            key={u.email}
            type="button"
            className="pill-btn"
            onClick={() => {
              setEmail(u.email);
              setError(null);
            }}
          >
            {u.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="stack">
        <label className="field">
          <span>Firm Email</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="username"
          />
        </label>

        <label className="field">
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
            placeholder="Enter demo password"
          />
        </label>

        {error && <div className="alert alert-error">{error}</div>}

        <button type="submit" className="primary-btn" disabled={loading}>
          {loading ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </div>
  );
}
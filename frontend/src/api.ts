import {
    ApiError,
    AskResponse,
    DocumentUploadPayload,
    DocumentUploadResponse,
    Matter,
    SearchHit,
    TokenResponse,
  } from "./types";
  
  const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, "")
    || "http://127.0.0.1:8000";
  
  async function parseError(res: Response): Promise<string> {
    try {
      const data = await res.json();
      if (typeof data?.detail === "string") return data.detail;
      if (Array.isArray(data?.detail)) {
        return data.detail.map((d: { msg?: string }) => d.msg || "Invalid input").join("; ");
      }
    } catch {
      // ignore non-JSON body
    }
    return `Request failed (${res.status})`;
  }
  
  export async function login(username: string, password: string): Promise<TokenResponse> {
    // OAuth2PasswordRequestForm in FastAPI expects application/x-www-form-urlencoded
    const body = new URLSearchParams();
    body.set("username", username.trim());
    body.set("password", password);
  
    const res = await fetch(`${BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!res.ok) {
      throw new ApiError(res.status, await parseError(res));
    }
    return res.json();
  }
  
  async function authedFetch<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: {
        ...(init.headers || {}),
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      throw new ApiError(res.status, await parseError(res));
    }
    return res.json();
  }
  
  export function getMatters(token: string): Promise<Matter[]> {
    return authedFetch<Matter[]>("/matters", token);
  }
  
  export function searchDocuments(
    token: string,
    payload: { question: string; matter_id: string | null; top_k: number }
  ): Promise<SearchHit[]> {
    return authedFetch<SearchHit[]>("/search", token, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  }
  
  export function askQuestion(
    token: string,
    payload: { question: string; matter_id: string | null }
  ): Promise<AskResponse> {
    return authedFetch<AskResponse>("/ask", token, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  }
  
  export function uploadDocument(
    token: string,
    payload: DocumentUploadPayload
  ): Promise<DocumentUploadResponse> {
    return authedFetch<DocumentUploadResponse>("/documents", token, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  }
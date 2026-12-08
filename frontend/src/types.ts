export interface TokenResponse {
    access_token: string;
    token_type: string;
    expires_in: number;
  }
  
  export interface Matter {
    id: string;
    name: string;
    client_ref: string;
  }
  
  export interface SearchHit {
    chunk_id: string;
    document_id: string;
    citation: string;
    page: number;
    text: string;
    score: number;
    similarity: number | null;
    vector_rank: number | null;
    keyword_rank: number | null;
  }
  
  export interface Claim {
    text: string;
    quote: string;
    citation: string;
    page: number;
  }
  
  export interface SourceSummary {
    citation: string;
    similarity: number | null;
  }
  
  export type AnswerStatus =
    | "answered"
    | "refused_low_confidence"
    | "not_found"
    | "refused_unverified"
    | string;
  
  export interface AskResponse {
    status: AnswerStatus;
    reason: string;
    claims: Claim[];
    sources: SourceSummary[];
  }
  
  export interface DocumentUploadPayload {
    matter_id: string;
    title: string;
    doc_type: string;
    confidentiality: "standard" | "privileged";
    pages: string[];
  }
  
  export interface DocumentUploadResponse {
    document_id: string;
  }
  
  export class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) {
      super(message);
      this.status = status;
    }
  }
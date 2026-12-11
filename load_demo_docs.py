"""Reload the demo database so EVERY chunk goes through the real ingestion pipeline."""
import sys
sys.path.insert(0, "scripts")

import psycopg
import seed as S
from app.ingest import ingest_document

# 1. Reset users, matters, members and walls (this also inserts placeholder chunks, removed next).
with psycopg.connect(S.ADMIN_DSN) as conn:
    S.seed(conn)
    conn.execute("DELETE FROM chunks")
    conn.execute("DELETE FROM documents")
    conn.commit()

# 2. Ingest each synthetic document the way a real upload would be ingested.
uploader = {"A": "alice", "B": "ben"}
for key, (matter, title, doc_type, confidentiality, pages) in S.DOCS.items():
    doc_id = ingest_document(
        matter_id=S.MID[matter], title=title, doc_type=doc_type,
        confidentiality=confidentiality, pages=pages, uploaded_by=S.UID[uploader[matter]],
    )
    print(f"ingested {key}: {doc_id}")
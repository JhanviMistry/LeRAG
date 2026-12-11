"""The single doorway to the database.

Mints a signed identity

Every read goes through user_session(). It:
  1. mints a short-lived SIGNED identity for the user (this also validates that the id is a real UUID),
  2. opens a transaction,
  3. hands the signed identity to Postgres for THIS transaction only.
Postgres verifies the signature itself (db/init/003_signed_identity.sql). A bug in this application
cannot make the database believe in a user whose identity was not signed with the secret.
"""
import hashlib
import hmac
import os
import time
from contextlib import contextmanager
from uuid import UUID

import psycopg

APP_DSN = os.environ.get("APP_DSN", "postgresql://app_user:app_user_dev@localhost:5432/legalrag")
INGEST_DSN = os.environ.get("INGEST_DSN", "postgresql://ingest_svc:ingest_svc_dev@localhost:5432/legalrag")

IDENTITY_TTL_SECONDS = 60   # an identity token is only good for a minute


def mint_identity(user_id, *, ttl: int = IDENTITY_TTL_SECONDS, secret: str | None = None) -> str:
    """'<user uuid>.<expiry>.<signature>'. The database recomputes the signature and compares."""
    secret = secret or os.environ.get("IDENTITY_SECRET")
    if not secret:
        raise RuntimeError("IDENTITY_SECRET is not set; the application cannot sign identities")
    uid = str(UUID(str(user_id)))                      # raises ValueError if it is not a valid UUID
    payload = f"{uid}.{int(time.time()) + ttl}"
    signature = hmac.new(secret.encode(), payload.encode(), hashlib.sha256).hexdigest()
    return f"{payload}.{signature}"


@contextmanager
def user_session(user_id, dsn: str = APP_DSN):
    identity = mint_identity(user_id)
    with psycopg.connect(dsn) as conn:
        with conn.transaction():
            # The third argument, true, means "local": the setting disappears when the transaction ends,
            # so with a connection pool one user's identity cannot leak into the next request.
            conn.execute("SELECT set_config('app.identity', %s, true)", (identity,))
            yield conn


''' 
Passing the user ID

"""The single doorway to the database.

Every read goes through user_session(). It does three things:
  1. validates the user id is a real UUID (rejects junk early),
  2. opens a transaction,
  3. tells Postgres who is asking, for THIS transaction only.
Row-Level Security then filters every query automatically.
"""
import os
from contextlib import contextmanager
from uuid import UUID

import psycopg

APP_DSN = os.environ.get("APP_DSN", "postgresql://app_user:app_user_dev@localhost:5432/legalrag")
INGEST_DSN = os.environ.get("INGEST_DSN", "postgresql://ingest_svc:ingest_svc_dev@localhost:5432/legalrag")


@contextmanager
def user_session(user_id, dsn: str = APP_DSN):
    uid = str(UUID(str(user_id)))  # raises ValueError if it isn't a valid UUID
    with psycopg.connect(dsn) as conn:
        with conn.transaction():
            # The third argument, true, means "local": the setting disappears when the
            # transaction ends. This matters once we use a connection pool, because it
            # stops one user's identity leaking into the next user's request.
            conn.execute("SELECT set_config('app.user_id', %s, true)", (uid,))
            yield conn

'''
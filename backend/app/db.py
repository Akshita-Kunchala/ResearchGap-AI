import psycopg
from pgvector.psycopg import register_vector
from psycopg.rows import dict_row
from app.config import settings


def connect():
    """Open a PostgreSQL connection and register the pgvector adapter."""
    conn = psycopg.connect(settings().database_url, row_factory=dict_row)
    try:
        register_vector(conn)
    except Exception:
        conn.close()
        raise
    return conn


def init_db():
    """Create the pgvector extension first, then initialize/migrate application tables."""
    # The vector extension must exist before register_vector() can discover its SQL type.
    with psycopg.connect(settings().database_url, row_factory=dict_row) as conn:
        conn.execute("CREATE EXTENSION IF NOT EXISTS vector")
        register_vector(conn)
        conn.execute("""CREATE TABLE IF NOT EXISTS users (
            id UUID PRIMARY KEY, email TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL,
            password_hash TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())""")
        conn.execute("""CREATE TABLE IF NOT EXISTS papers (
            id UUID PRIMARY KEY, filename TEXT NOT NULL, title TEXT NOT NULL, authors TEXT,
            published_year INTEGER, uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW())""")
        conn.execute("ALTER TABLE papers ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES users(id) ON DELETE CASCADE")
        conn.execute("""CREATE TABLE IF NOT EXISTS chunks (
            id UUID PRIMARY KEY, paper_id UUID NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
            page_number INTEGER NOT NULL, chunk_index INTEGER NOT NULL, content TEXT NOT NULL,
            embedding VECTOR(384) NOT NULL)""")
        conn.execute("CREATE INDEX IF NOT EXISTS chunks_paper_id_idx ON chunks(paper_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS papers_owner_id_idx ON papers(owner_id)")
        conn.execute("""CREATE TABLE IF NOT EXISTS analyses (
            id UUID PRIMARY KEY, owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            topic TEXT NOT NULL, result JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())""")
        conn.execute("CREATE INDEX IF NOT EXISTS analyses_owner_created_idx ON analyses(owner_id, created_at DESC)")

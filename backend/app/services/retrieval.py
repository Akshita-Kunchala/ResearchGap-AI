from app.db import connect
from pgvector import Vector
from app.services.embeddings import embed_query

def retrieve(topic: str, top_k: int, year_from: int, year_to: int, owner_id: str | None = None) -> list[dict]:
    vec = embed_query(topic)
    sql = '''
    SELECT c.id AS chunk_id, c.paper_id, p.title, p.filename, c.page_number,
           c.content, (c.embedding <=> %s) AS distance
    FROM chunks c JOIN papers p ON p.id=c.paper_id
    WHERE (p.published_year BETWEEN %s AND %s OR p.published_year IS NULL)
      AND p.owner_id = %s
    ORDER BY c.embedding <=> %s LIMIT %s
    '''
    with connect() as conn:
        rows = conn.execute(sql, (Vector(vec), year_from, year_to, owner_id, Vector(vec), top_k)).fetchall()
    return [dict(row) for row in rows]

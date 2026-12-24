from functools import lru_cache
from fastembed import TextEmbedding
from app.config import settings

@lru_cache(maxsize=1)
def model():
    return TextEmbedding(settings().embedding_model)

def embed_texts(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []
    return [v.tolist() for v in model().embed(texts, batch_size=8)]

def embed_query(text: str) -> list[float]:
    return embed_texts([text])[0]

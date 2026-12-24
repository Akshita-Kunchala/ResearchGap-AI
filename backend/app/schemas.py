from typing import Literal
from pydantic import BaseModel, Field

class AnalysisRequest(BaseModel):
    topic: str = Field(min_length=5, max_length=1000)
    year_from: int = Field(default=1900, ge=1900, le=2100)
    year_to: int = Field(default=2100, ge=1900, le=2100)
    top_k: int = Field(default=12, ge=3, le=30)
    mode: Literal["local", "gemini"] | None = None  # None = server default

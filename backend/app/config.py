from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parents[2] / ".env"

class Settings(BaseSettings):
    database_url: str = "postgresql://researchgap:researchgap_dev_password@localhost:5432/researchgap"
    embedding_model: str = "sentence-transformers/all-MiniLM-L6-v2"
    llm_provider: str = "none"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    cors_origins: str = "http://localhost:3000"
    max_upload_mb: int = 25
    enable_docs: bool = False
    jwt_secret_key: str = "CHANGE_THIS_SECRET_BEFORE_DEPLOYMENT"
    model_config = SettingsConfigDict(env_file=str(ENV_FILE), extra="ignore")

@lru_cache
def settings() -> Settings:
    return Settings()

_BAD_SECRETS = {"", "CHANGE_THIS_SECRET_BEFORE_DEPLOYMENT", "replace-with-a-random-secret"}

def require_strong_secret() -> None:
    s = settings().jwt_secret_key
    if s in _BAD_SECRETS or len(s) < 32:
        raise RuntimeError(
            "JWT_SECRET_KEY is missing, a placeholder, or shorter than 32 characters. "
            "Generate one with: python -c \"import secrets; print(secrets.token_urlsafe(48))\""
        )

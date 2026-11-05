"""Runtime settings, read from environment variables prefixed with VASTRA_ (or backend/.env)."""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="VASTRA_", extra="ignore")

    app_name: str = "VASTRA AI"
    database_url: str = "sqlite:///./vastra.db"
    storage_dir: str = "./storage"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    max_upload_mb: int = 15
    worker_threads: int = 2

    # Model gateway. demo | gemini | openrouter | openai_compatible
    llm_provider: str = "demo"
    llm_model: str = "gemini-2.5-flash-lite"
    llm_api_key: str = ""
    llm_base_url: str = ""
    llm_price_in_per_m: float = 0.10
    llm_price_out_per_m: float = 0.40
    llm_image_max_px: int = 768
    llm_timeout_s: float = 60.0

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def resolved_base_url(self) -> str:
        if self.llm_base_url:
            return self.llm_base_url.rstrip("/")
        return {
            "gemini": "https://generativelanguage.googleapis.com/v1beta",
            "openrouter": "https://openrouter.ai/api/v1",
            "openai_compatible": "http://localhost:11434/v1",
        }.get(self.llm_provider, "")

    @property
    def model_revision(self) -> str:
        return "demo/simulated" if self.llm_provider == "demo" else f"{self.llm_provider}/{self.llm_model}"


@lru_cache
def get_settings() -> Settings:
    return Settings()

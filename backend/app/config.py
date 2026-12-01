import os
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError


Environment = Literal["development", "test", "production"]
LOCAL_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]


def check_database_environment(environment: Environment, database_name: str) -> None:
    if environment == "test" and not database_name.endswith("_test"):
        raise ValueError("Use a dedicated database whose name ends in _test.")
    if environment == "production" and database_name.endswith("_test"):
        raise ValueError("Production requires a database outside the test environment.")


def is_https_origin(origin: str) -> bool:
    parsed = urlsplit(origin)
    parsed.port  # Validate an explicit port if present.
    return (
        parsed.scheme == "https"
        and bool(parsed.hostname)
        and not any(character.isspace() for character in origin)
        and parsed.username is None
        and parsed.password is None
        and not (parsed.path or parsed.query or parsed.fragment)
        and origin == f"https://{parsed.netloc}"
    )


class Settings(BaseSettings):
    civora_env: Environment
    database_url: SecretStr
    jwt_secret_key: SecretStr
    jwt_algorithm: Literal["HS256", "HS384", "HS512"] = "HS256"
    access_token_expire_minutes: int = Field(default=30, gt=0)
    cors_origins: list[str] | None = None

    model_config = SettingsConfigDict(
        env_file_encoding="utf-8",
        extra="ignore",
        hide_input_in_errors=True,
    )

    @model_validator(mode="after")
    def validate_environment(self):
        try:
            database = make_url(self.database_url.get_secret_value())
        except ArgumentError:
            raise ValueError("Set a valid PostgreSQL database URL.") from None
        if database.drivername != "postgresql+psycopg" or not database.database:
            raise ValueError("Use a postgresql+psycopg URL with an explicit database name.")

        check_database_environment(self.civora_env, database.database)

        if self.civora_env == "production":
            if database.password == "YOUR_PASSWORD":
                raise ValueError("Set DATABASE_URL to the production database and credentials.")
            secret = self.jwt_secret_key.get_secret_value()
            minimum = int(self.jwt_algorithm[2:]) // 8
            if (
                len(secret.encode()) < minimum
                or secret != secret.strip()
                or secret.upper().startswith(("REPLACE_WITH_", "YOUR_", "CHANGE_ME"))
            ):
                raise ValueError(f"Set JWT_SECRET_KEY to a generated key of at least {minimum} bytes.")
            if any(not is_https_origin(origin) for origin in self.cors_origins or []):
                raise ValueError("Set production CORS origins to exact HTTPS origins.")
        return self

    @property
    def allowed_origins(self) -> list[str]:
        if self.cors_origins is not None:
            return self.cors_origins
        return [] if self.civora_env == "production" else LOCAL_CORS_ORIGINS


class TestSettings(Settings):
    model_config = SettingsConfigDict(env_prefix="CIVORA_TEST_")


def load_settings() -> Settings:
    # The process selects the environment before any dotenv file is read.
    environment = os.getenv("CIVORA_ENV", "production")
    if environment == "test":
        return TestSettings(civora_env="test", _env_file=".env.test")
    return Settings(
        civora_env=environment,
        _env_file=".env" if environment == "development" else None,
    )


settings = load_settings()

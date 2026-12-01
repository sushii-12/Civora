import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


BACKEND = Path(__file__).resolve().parents[1]
SOURCE = "from app.config import settings; print(settings.civora_env, settings.allowed_origins)"
KEY = "long-ephemeral-key-for-a-configuration-test-only"
PRODUCTION_DB = "postgresql+psycopg://app:password@localhost/civora"


class EnvironmentTests(unittest.TestCase):
    def settings(self, directory, **values):
        return subprocess.run(
            [sys.executable, "-c", SOURCE],
            cwd=directory,
            env={"PATH": os.environ["PATH"], "PYTHONPATH": str(BACKEND), **values},
            text=True,
            capture_output=True,
            check=False,
        )

    def test_production_ignores_dotenv_and_has_no_default_cors(self):
        with tempfile.TemporaryDirectory() as directory:
            Path(directory, ".env").write_text(
                f"CIVORA_ENV=development\nDATABASE_URL={PRODUCTION_DB}\nJWT_SECRET_KEY={KEY}\n"
            )
            self.assertNotEqual(self.settings(directory).returncode, 0)
            result = self.settings(directory, DATABASE_URL=PRODUCTION_DB, JWT_SECRET_KEY=KEY)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(result.stdout.strip(), "production []")

    def test_production_rejects_test_database_placeholder_key_and_dev_cors(self):
        for changes in (
            {"DATABASE_URL": PRODUCTION_DB + "_test"},
            {"JWT_SECRET_KEY": "REPLACE_WITH_A_LOCAL_RANDOM_SECRET"},
            {"CORS_ORIGINS": '["http://localhost:5173"]'},
            {"CORS_ORIGINS": '["https://example.org/subpath"]'},
        ):
            with self.subTest(changes=changes), tempfile.TemporaryDirectory() as directory:
                result = self.settings(directory, **{"DATABASE_URL": PRODUCTION_DB, "JWT_SECRET_KEY": KEY, **changes})
                self.assertNotEqual(result.returncode, 0)
                self.assertNotIn(KEY, result.stderr)
        with tempfile.TemporaryDirectory() as directory:
            result = self.settings(directory, DATABASE_URL=PRODUCTION_DB, JWT_SECRET_KEY=KEY,
                                   CORS_ORIGINS='["https://civora.example.org"]')
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("https://civora.example.org", result.stdout)

    def test_test_mode_requires_its_own_credentials_and_database(self):
        with tempfile.TemporaryDirectory() as directory:
            defaults = {"CIVORA_ENV": "test", "DATABASE_URL": PRODUCTION_DB, "JWT_SECRET_KEY": KEY}
            self.assertNotEqual(self.settings(directory, **defaults).returncode, 0)
            file = Path(directory, ".env.test")
            file.write_text(f"CIVORA_TEST_DATABASE_URL={PRODUCTION_DB}\nCIVORA_TEST_JWT_SECRET_KEY={KEY}\n")
            self.assertIn("ends in _test", self.settings(directory, **defaults).stderr)
            file.write_text(f"CIVORA_TEST_DATABASE_URL={PRODUCTION_DB}_test\nCIVORA_TEST_JWT_SECRET_KEY={KEY}\n")
            result = self.settings(directory, **defaults)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("test [", result.stdout)

    def test_development_loads_its_dotenv(self):
        with tempfile.TemporaryDirectory() as directory:
            Path(directory, ".env").write_text(f"DATABASE_URL={PRODUCTION_DB}\nJWT_SECRET_KEY={KEY}\n")
            result = self.settings(directory, CIVORA_ENV="development")
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("http://localhost:5173", result.stdout)

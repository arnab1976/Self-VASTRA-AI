import os
import sys
import tempfile
from pathlib import Path

_tmp = tempfile.mkdtemp(prefix="vastra-test-")
os.environ["VASTRA_DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["VASTRA_STORAGE_DIR"] = f"{_tmp}/storage"
os.environ["VASTRA_LLM_PROVIDER"] = "demo"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

SAMPLES = Path(__file__).resolve().parents[2] / "frontend" / "public" / "samples"

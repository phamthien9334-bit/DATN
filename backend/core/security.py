"""Read backend/.env and the repository .env into os.environ."""
import os


def load_env_files():
    """Load key=value pairs from root .env and backend/.env if not already in os.environ."""
    backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    root_dir = os.path.dirname(backend_dir)
    for env_path in (os.path.join(backend_dir, ".env"), os.path.join(root_dir, ".env")):
        if os.path.isfile(env_path):
            try:
                with open(env_path, "r", encoding="utf-8") as f:
                    for raw_line in f:
                        line = raw_line.strip()
                        if not line or line.startswith("#") or "=" not in line:
                            continue
                        key, val = line.split("=", 1)
                        key = key.strip()
                        val = val.strip().strip('"').strip("'")
                        if key and key not in os.environ:
                            os.environ[key] = val
            except OSError:
                pass


load_env_files()

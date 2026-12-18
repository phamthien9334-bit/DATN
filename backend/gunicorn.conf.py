import multiprocessing
import os

# Server socket
bind = os.getenv("BIND", "0.0.0.0:8000")
backlog = 2048

# Worker processes
# Formula: (2 x cores) + 1 for optimal CPU utilization
workers = int(os.getenv("WORKERS", multiprocessing.cpu_count() * 2 + 1))
worker_class = "uvicorn.workers.UvicornWorker"
worker_connections = 1000

# Concurrency & Recycling
timeout = 120
keepalive = 5
max_requests = 1000
max_requests_jitter = 50

# Logging
accesslog = "-"
errorlog = "-"
loglevel = os.getenv("LOG_LEVEL", "info")

# Process naming
proc_name = "cassava_backend_api"


def on_starting(server):
    """Load the BLAST index once before forking: workers share its memory and
    the first visitor does not wait for it."""
    from services import sequence_store

    try:
        sequence_store.get_index()
    except Exception as error:
        server.log.warning("BLAST index was not preloaded: %s", error)

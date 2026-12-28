"""Private, content-addressed archive for original Health Auto Export requests."""
from __future__ import annotations

import gzip
import hashlib
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path


def archive_health_auto_export(raw_payload: bytes) -> dict[str, int | str]:
    """Persist the original request body as a private gzip file.

    The SHA-256 filename makes identical retries naturally idempotent. The
    archive is independent of workout normalization and database persistence.
    """
    if not raw_payload:
        raise ValueError("Cannot archive an empty Health Auto Export payload")

    digest = hashlib.sha256(raw_payload).hexdigest()
    received_at = datetime.now(timezone.utc)
    root = Path(
        os.getenv(
            "HEALTH_AUTO_EXPORT_ARCHIVE_DIR",
            Path(__file__).resolve().parents[1] / "data" / "archive" / "apple-health",
        )
    )
    destination_dir = root / received_at.strftime("%Y") / received_at.strftime("%m") / received_at.strftime("%d")
    destination_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
    try:
        destination_dir.chmod(0o700)
    except OSError:
        pass

    destination = destination_dir / f"{digest}.json.gz"
    compressed = gzip.compress(raw_payload, compresslevel=6, mtime=0)

    if not destination.exists():
        temp_path: str | None = None
        try:
            with tempfile.NamedTemporaryFile(
                mode="wb", prefix=".archive-", suffix=".tmp", dir=destination_dir, delete=False
            ) as temp_file:
                temp_path = temp_file.name
                temp_file.write(compressed)
                temp_file.flush()
                os.fsync(temp_file.fileno())
            os.chmod(temp_path, 0o600)
            # Atomic replacement prevents readers from seeing a partial gzip file.
            if not destination.exists():
                os.replace(temp_path, destination)
                temp_path = None
        finally:
            if temp_path and os.path.exists(temp_path):
                os.unlink(temp_path)

    return {
        "archive_id": digest,
        "compressed_bytes": destination.stat().st_size,
    }

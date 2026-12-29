"""The hand-entered species lists, read by both the builder and the repair script."""

from __future__ import annotations

from pathlib import Path
import sys


def load_curated() -> dict[str, dict]:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import realm_harvesters
    import rebuild_catalog

    lists = (
        realm_harvesters.ICONIC_PLANTS,
        realm_harvesters.ICONIC_FUNGI,
        realm_harvesters.ICONIC_MICROCOSMOS,
        realm_harvesters.ICONIC_DEEP_SEA,
        rebuild_catalog.ICONIC_PREHISTORIC_SPECIES,
        rebuild_catalog.ICONIC_EXTANT_SPECIES,
    )
    return {str(entry["canonical"]).lower(): entry for entries in lists for entry in entries}

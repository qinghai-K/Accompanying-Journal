"""
Smoke test for role_data_service (read/write/history/pack/clear).

Run:
  python scripts/smoke_role_data.py
"""

import asyncio

from app.db.database import init_db
from app.services.role_data_service import (
    clear_role_data,
    get_role_data,
    pack_role_data,
    set_role_data,
)


async def main() -> None:
    init_db()
    rid = "test_role_1"

    d = await get_role_data(rid)
    print("init", d.get("name"), d.get("character"))

    r = await set_role_data(rid, {"name": "N", "persona": "P", "style": "S", "voice_id": "vid1"})
    print("set", r["version"], r["data"].get("voice_id"))

    p = await pack_role_data(rid, include_history=True, include_voice_profile_file=False)
    print("pack", p["current_version"], "hist", len(p.get("history", [])))

    c = await clear_role_data(rid, mode="soft")
    print("clear", c["version"])

    p2 = await pack_role_data(rid, include_history=True, include_voice_profile_file=False)
    print("hist_after_clear", len(p2.get("history", [])))


if __name__ == "__main__":
    asyncio.run(main())


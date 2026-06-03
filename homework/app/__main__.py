"""Run backend: python -m app (from repo root with PYTHONPATH set)."""
import asyncio

from app.main import main

if __name__ == "__main__":
    asyncio.run(main())

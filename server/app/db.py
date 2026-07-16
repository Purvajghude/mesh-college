"""Database setup — SQLAlchemy engine + session for a single SQLite file.

The DB file lives next to the server package (server/mesh.db) so the app can
be started from any working directory.
"""

from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

# Load server/.env once, before anything reads os.environ.
_SERVER_DIR = Path(__file__).resolve().parents[1]
load_dotenv(_SERVER_DIR / ".env")

DATABASE_URL = f"sqlite:///{_SERVER_DIR / 'mesh.db'}"

# check_same_thread=False: FastAPI may service a request on any worker thread;
# each request still gets its own session, so this is safe.
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    """Declarative base shared by every model."""


def get_db():
    """FastAPI dependency — yields a session and always closes it."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

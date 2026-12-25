from __future__ import annotations
import os
from datetime import datetime, UTC
from sqlalchemy import (
    String, Integer, DateTime, JSON, Boolean,
    create_engine, event, inspect, text,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(UTC)
    )


class Position(Base):
    __tablename__ = "positions"
    id: Mapped[str] = mapped_column(String(26), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String(36), default="admin", server_default="admin", index=True
    )
    ticker: Mapped[str] = mapped_column(String(10), index=True)
    shares: Mapped[str] = mapped_column(String(32))
    currency: Mapped[str] = mapped_column(String(3))
    price: Mapped[str | None] = mapped_column(String(32), nullable=True)
    dividend: Mapped[str | None] = mapped_column(String(32), nullable=True)
    ratio: Mapped[str | None] = mapped_column(String(32), nullable=True)
    cost_basis: Mapped[str | None] = mapped_column(String(32), nullable=True)
    version: Mapped[int] = mapped_column(Integer, default=0)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class Snapshot(Base):
    __tablename__ = "snapshots"
    id: Mapped[str] = mapped_column(String(26), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String(36), default="admin", server_default="admin", index=True
    )
    as_of: Mapped[str] = mapped_column(String(10))
    gold_price_per_gram: Mapped[str] = mapped_column(String(32))
    fx_rates: Mapped[dict] = mapped_column(JSON, default=dict)
    ruleset: Mapped[str] = mapped_column(String(64))


class Audit(Base):
    __tablename__ = "audit"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    actor: Mapped[str] = mapped_column(String(64))
    field: Mapped[str] = mapped_column(String(128))
    old: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    new: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(UTC))


PositionModel = Position
SnapshotModel = Snapshot
AuditModel = Audit

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./ledger.db")
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
)


@event.listens_for(engine, "connect")
def _pragmas(dbapi_conn, _):
    cur = dbapi_conn.cursor()
    cur.execute("PRAGMA foreign_keys=ON")
    cur.execute("PRAGMA journal_mode=WAL")
    cur.execute("PRAGMA busy_timeout=5000")
    cur.close()


SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def ensure_schema():
    """Create new tables and add user_id columns to existing tables."""
    Base.metadata.create_all(engine)
    insp = inspect(engine)
    tables = set(insp.get_table_names())
    with engine.begin() as conn:
        if "positions" in tables:
            cols = {c["name"] for c in insp.get_columns("positions")}
            if "user_id" not in cols:
                conn.execute(text(
                    "ALTER TABLE positions ADD COLUMN user_id VARCHAR(36) DEFAULT 'admin'"
                ))
                conn.execute(text(
                    "UPDATE positions SET user_id = 'admin' WHERE user_id IS NULL OR user_id = ''"
                ))
        if "snapshots" in tables:
            cols = {c["name"] for c in insp.get_columns("snapshots")}
            if "user_id" not in cols:
                conn.execute(text(
                    "ALTER TABLE snapshots ADD COLUMN user_id VARCHAR(36) DEFAULT 'admin'"
                ))
                conn.execute(text(
                    "UPDATE snapshots SET user_id = 'admin' WHERE user_id IS NULL OR user_id = ''"
                ))
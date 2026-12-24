from __future__ import annotations
import os
from datetime import datetime, UTC
from sqlalchemy import String, Integer, DateTime, JSON, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker


class Base(DeclarativeBase):
    pass


class Position(Base):
    __tablename__ = "positions"
    id: Mapped[str] = mapped_column(String(26), primary_key=True)
    ticker: Mapped[str] = mapped_column(String(10), index=True)
    shares: Mapped[str] = mapped_column(String(32))
    currency: Mapped[str] = mapped_column(String(3), default="USD")
    price: Mapped[str | None] = mapped_column(String(32), nullable=True)
    dividend: Mapped[str | None] = mapped_column(String(32), nullable=True)
    ratio: Mapped[str | None] = mapped_column(String(32), nullable=True)
    cost_basis: Mapped[str | None] = mapped_column(String(32), nullable=True)
    version: Mapped[int] = mapped_column(Integer, default=0)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class Snapshot(Base):
    __tablename__ = "snapshots"
    id: Mapped[str] = mapped_column(String(26), primary_key=True)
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

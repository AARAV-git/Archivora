import uuid
from datetime import datetime

import sqlalchemy as sa
from sqlalchemy import func
from sqlalchemy.orm import Mapped, mapped_column


class UUIDPk:
    id: Mapped[uuid.UUID] = mapped_column(sa.Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4,
                                          server_default=func.gen_random_uuid())


class Timestamps:
    created_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), server_default=func.now(),
                                                 onupdate=func.now(), nullable=False)


def enum_col(enum_cls, **kw):
    """Stored as VARCHAR (no native PG enum => adding a value never needs an ALTER TYPE)."""
    return sa.Enum(enum_cls, native_enum=False, length=32, validate_strings=True,
                   values_callable=lambda e: [m.value for m in e], create_constraint=False, **kw)

from sqlalchemy import JSON
from sqlalchemy.orm import Mapped, mapped_column
from ..db import Base


class SeasonalSettings(Base):
    __tablename__ = "seasonal_settings"
    id: Mapped[int] = mapped_column(primary_key=True)
    config: Mapped[dict] = mapped_column(JSON)

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class TaskRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")

    task_id: str = Field(min_length=1)
    project_id: str = Field(min_length=1)
    status: str = Field(min_length=1)
    created_at: datetime
    assignee_id: str | None = None
    due_at: datetime | None = None
    completed_at: datetime | None = None
    estimate_hours: float = Field(default=0, ge=0, allow_inf_nan=False)


class AnalyticsRequest(BaseModel):
    tasks: list[TaskRecord] = Field(max_length=10000)


class EmailJobRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    recipient: str = Field(
        min_length=3,
        max_length=254,
        pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$",
    )
    subject: str = Field(min_length=1, max_length=200)
    text: str = Field(min_length=1, max_length=10000)


class ReminderJobRequest(EmailJobRequest):
    task_id: str = Field(min_length=1, max_length=128)
    run_at: datetime

    @field_validator("run_at")
    @classmethod
    def require_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("run_at must include a timezone")
        return value

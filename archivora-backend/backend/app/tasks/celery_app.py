"""Celery application (Redis broker). Run a worker with:
    celery -A app.tasks.celery_app.celery_app worker -Q archivora -l info --concurrency 2
Optional periodic maintenance:
    celery -A app.tasks.celery_app.celery_app beat -l info
"""
from __future__ import annotations

from celery import Celery
from celery.schedules import crontab
from celery.signals import worker_process_init

from app.config import get_settings
from app.core.logging import configure_logging

s = get_settings()
celery_app = Celery("archivora", broker=s.broker_url, include=[
    "app.tasks.ingestion_tasks", "app.tasks.extraction_tasks", "app.tasks.analysis_tasks",
    "app.tasks.embedding_tasks", "app.tasks.callbacks", "app.tasks.maintenance"])

celery_app.conf.update(
    task_default_queue="archivora",
    task_always_eager=s.celery_task_always_eager,
    task_eager_propagates=False,
    task_acks_late=True,                 # a crashed worker's task is redelivered; stages are idempotent
    task_reject_on_worker_lost=True,
    worker_prefetch_multiplier=1,        # long tasks: do not hoard
    task_ignore_result=True,             # PostgreSQL is the source of truth, not a result backend
    task_soft_time_limit=s.task_soft_time_limit_seconds,
    task_time_limit=s.task_time_limit_seconds,
    broker_connection_retry_on_startup=True,
    broker_transport_options={"visibility_timeout": 3600, "socket_timeout": 10, "socket_connect_timeout": 10},
    task_serializer="json", accept_content=["json"], timezone="UTC", enable_utc=True,
    beat_schedule={
        "sweep-stuck-jobs": {"task": "archivora.maintenance.sweep_stuck_jobs", "schedule": crontab(minute="*/10")},
        "reconcile-storage": {"task": "archivora.maintenance.reconcile_storage", "schedule": crontab(minute=30, hour=3)},
        "purge-expired-tokens": {"task": "archivora.maintenance.purge_expired_tokens", "schedule": crontab(minute=0, hour=4)},
    },
)


@worker_process_init.connect
def _init_worker(**_):
    from app.db.session import dispose_engine
    configure_logging(s.log_level, s.log_json)
    dispose_engine()  # engines must be created *after* the prefork

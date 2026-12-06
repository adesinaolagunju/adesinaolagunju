"""Compatibility alias for PostgreSQL test settings.

Tests and CI use PostgreSQL-only settings from ``config.test_settings``.
This module is kept for existing invocations.
"""
from .test_settings import *  # noqa: F401,F403

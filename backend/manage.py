#!/usr/bin/env python
"""Django's command-line utility for administrative tasks."""
import os
import sys


def main():
    """Run administrative tasks."""
    # Tests always use the test settings (they never read backend/.env and refuse non-local databases).
    # The default for every other command is the normal settings module.
    from config.db_guard import is_test_invocation
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.test_settings' if is_test_invocation() else 'config.settings')
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            "Couldn't import Django. Are you sure it's installed and "
            "available on your PYTHONPATH environment variable? Did you "
            "forget to activate a virtual environment?"
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == "__main__":
    import sys

    if len(sys.argv) == 2 and sys.argv[1] == "runserver":
        sys.argv.append("8001")

    main()

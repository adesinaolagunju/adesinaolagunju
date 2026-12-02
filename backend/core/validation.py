from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework.exceptions import ValidationError as DRFValidationError

SAFE_FIELD_MESSAGES = {
    'required': 'This field is required.',
    'blank': 'This field may not be blank.',
    'null': 'This field may not be null.',
    'invalid': 'Enter a valid value.',
    'invalid_choice': 'Choose a valid option.',
    'max_length': 'This value is too long.',
    'min_value': 'This value is too low.',
    'max_value': 'This value is too high.',
    'unique': 'This value is already in use.',
}


def _safe_message(code, fallback='Enter a valid value.'):
    if code in SAFE_FIELD_MESSAGES:
        return SAFE_FIELD_MESSAGES[code]
    if isinstance(code, str) and code.startswith('max_length'):
        return SAFE_FIELD_MESSAGES['max_length']
    return fallback


IDENTITY_DATE_MESSAGES = {
    'Dates are only supported for timeline milestones.': ('date_precision', 'Dates are only supported for timeline milestones.'),
    'Date precision is required when a date is supplied.': ('date_precision', 'Choose a date precision or clear the date fields.'),
    'A valid year is required.': ('year', 'Enter a valid year.'),
    'Year precision cannot include a month or day.': ('date_precision', 'Year precision cannot include month or day.'),
    'A valid month is required.': ('month', 'Enter a valid month.'),
    'Month precision cannot include a day.': ('date_precision', 'Month precision cannot include day.'),
    'A valid day is required for the selected month.': ('day', 'Enter a valid day for the selected month.'),
    'A valid calendar date is required.': ('day', 'Enter a valid day for the selected month.'),
}

SAFE_MESSAGES = set(SAFE_FIELD_MESSAGES.values()) | {
    'This slug is already in use.', 'Enter a valid slug.', 'This value is already in use.',
    'Please correct the highlighted fields.', 'Choose a date precision or clear the date fields.',
    'Enter a valid year.', 'Year precision cannot include month or day.',
    'Enter a valid month.', 'Month precision cannot include day.',
    'Enter a valid day for the selected month.',
    'Dates are only supported for timeline milestones.',
}


def normalize_validation_error(exc):
    fields = {}
    if isinstance(exc, DRFValidationError):
        detail = exc.detail
    elif isinstance(exc, DjangoValidationError):
        detail = getattr(exc, 'message_dict', None)
        if detail is None:
            mapped = {}
            for message in exc.messages:
                if message in IDENTITY_DATE_MESSAGES:
                    field, safe = IDENTITY_DATE_MESSAGES[message]
                    mapped.setdefault(field, []).append(safe)
                else:
                    mapped.setdefault('non_field_errors', []).append('Enter a valid value.')
            detail = mapped
    else:
        return {'code': 'validation_error', 'fields': {'non_field_errors': ['Enter a valid value.']}}

    if isinstance(detail, list):
        detail = {'non_field_errors': detail}
    if not isinstance(detail, dict):
        detail = {'non_field_errors': [detail]}

    for field, errors in detail.items():
        if not isinstance(field, str):
            field = 'non_field_errors'
        if field in ('__all__', 'all'):
            field = 'non_field_errors'
        if not isinstance(errors, (list, tuple)):
            errors = [errors]
        safe = []
        for error in errors:
            raw = str(error)
            if raw in IDENTITY_DATE_MESSAGES:
                mapped_field, mapped_message = IDENTITY_DATE_MESSAGES[raw]
                fields.setdefault(mapped_field, [])
                if mapped_message not in fields[mapped_field]:
                    fields[mapped_field].append(mapped_message)
                continue
            # Idempotent: preserve already-safe messages (prevents double-normalization mangling)
            if raw in SAFE_MESSAGES:
                safe.append(raw)
                continue
            code = getattr(error, 'code', 'invalid')
            if field == 'slug' and code == 'unique':
                safe.append('This slug is already in use.')
            elif field == 'slug' and code in ('invalid', 'invalid_slug'):
                safe.append('Enter a valid slug.')
            elif code == 'unique':
                safe.append('This value is already in use.')
            else:
                safe.append(_safe_message(code))
        if safe:
            existing = fields.setdefault(field, [])
            for message in safe[:5]:
                if message not in existing:
                    existing.append(message)
    if not fields:
        fields['non_field_errors'] = ['Enter a valid value.']
    return {'code': 'validation_error', 'fields': fields}

"""Device providers (cloud APIs). Each brand lives in its own module, e.g. providers/withings.py.

Every module offers the same pieces, so main.py can treat them alike:
  PROVIDER, LABEL, ENV, SUPPORTS_DEMO,
  authorize_url(), exchange_code(), refresh_tokens(), fetch_readings(), bmi_readings(),
  and optionally after_connect() for a step right after sign-in.
To add a brand: write providers/<brand>.py and add it to ALL below.
"""
from providers import google_health, polar, withings

ALL = {module.PROVIDER: module for module in (withings, polar, google_health)}

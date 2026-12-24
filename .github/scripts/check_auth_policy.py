#!/usr/bin/env python3
"""Vixrex auth policy guard.

Kalıcı hesap = Google.
Ücretsiz 14 günlük kiralık vitrin denemesi = anonim/misafir.
Şifreli auth yolu üretim koduna geri dönemez.
"""

from pathlib import Path
import re
import tomllib

ROOT = Path(__file__).resolve().parents[2]
SCAN_ROOTS = (ROOT / "lib", ROOT / "public_web" / "src")
CONFIG_TOML = ROOT / "supabase" / "config.toml"
SUFFIXES = {".dart", ".ts", ".tsx", ".js", ".jsx"}

FORBIDDEN = {
    "signInWithPassword": re.compile(r"signInWithPassword\s*\("),
    "password signup": re.compile(r"\.auth\.signUp\s*\("),
    "password reset": re.compile(r"resetPasswordForEmail\s*\("),
    "password update": re.compile(r"updateUser\s*\(\s*\{\s*password\s*:"),
}

errors: list[str] = []

for root in SCAN_ROOTS:
    for path in root.rglob("*"):
        if path.suffix not in SUFFIXES or not path.is_file():
            continue
        text = path.read_text(encoding="utf-8")
        for label, pattern in FORBIDDEN.items():
            if pattern.search(text):
                errors.append(f"{path.relative_to(ROOT)}: yasak şifre auth yolu: {label}")

config_data = tomllib.loads(CONFIG_TOML.read_text(encoding="utf-8"))
email_cfg = config_data.get("auth", {}).get("email", {})
if email_cfg.get("enabled") is not False or "enable_signup" in email_cfg:
    errors.append("supabase/config.toml: [auth.email] enabled = false olmalıdır")
sms_cfg = config_data.get("auth", {}).get("sms", {})
if sms_cfg.get("enabled") is not False or "enable_signup" in sms_cfg:
    errors.append("supabase/config.toml: [auth.sms] enabled = false olmalıdır")

if errors:
    for error in errors:
        print(f"::error::{error}")
    raise SystemExit(1)

print("Auth policy OK: anonim deneme korunuyor; kalıcı hesapta şifreli yol yok.")

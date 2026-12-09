#!/usr/bin/env python3
"""Publish a signed Android App Bundle (.aab) and tr-TR release notes via Official Google Play Developer API v3."""

from __future__ import annotations

import argparse
import base64
import json
import os
import re
import sys
from pathlib import Path
from typing import Any


PLAY_SCOPE = "https://www.googleapis.com/auth/androidpublisher"
VALID_TRACKS = ("production", "internal", "alpha", "beta")
VALID_STATUSES = ("completed", "draft", "inProgress", "halted")
MAX_RELEASE_NOTES_LENGTH = 500
FORBIDDEN_TERMS_RE = re.compile(
    r"\b(yapay\s+zeka|bot|gemini|openai|claude|chatgpt)\b",
    re.IGNORECASE,
)


class PlayPublishError(RuntimeError):
    """Raised when preflight validation or Google Play API publishing fails."""


def parse_service_account_json(raw: str) -> dict[str, Any]:
    """Parse raw or base64-encoded Google Cloud service account JSON credentials."""
    cleaned = (raw or "").strip()
    if not cleaned:
        raise PlayPublishError(
            "GOOGLE_PLAY_SERVICE_ACCOUNT_JSON ortam değişkeni boş."
        )

    decoded_text = cleaned
    if not cleaned.startswith("{"):
        try:
            decoded_bytes = base64.b64decode(cleaned, validate=False)
            decoded_text = decoded_bytes.decode("utf-8").strip()
        except Exception as exc:  # noqa: BLE001
            raise PlayPublishError(
                "GOOGLE_PLAY_SERVICE_ACCOUNT_JSON geçerli JSON veya base64 değil."
            ) from exc

    try:
        payload = json.loads(decoded_text)
    except json.JSONDecodeError as exc:
        raise PlayPublishError(
            "GOOGLE_PLAY_SERVICE_ACCOUNT_JSON JSON olarak ayrıştırılamadı."
        ) from exc

    if not isinstance(payload, dict):
        raise PlayPublishError(
            "GOOGLE_PLAY_SERVICE_ACCOUNT_JSON bir JSON nesnesi olmalıdır."
        )
    if payload.get("type") != "service_account":
        raise PlayPublishError(
            "GOOGLE_PLAY_SERVICE_ACCOUNT_JSON 'type' alanı 'service_account' olmalıdır."
        )
    if not str(payload.get("client_email") or "").strip():
        raise PlayPublishError(
            "Servis hesabı JSON içinde 'client_email' alanı eksik."
        )
    if not str(payload.get("private_key") or "").strip():
        raise PlayPublishError(
            "Servis hesabı JSON içinde 'private_key' alanı eksik."
        )
    return payload


def load_and_validate_release_notes(path: Path) -> str:
    """Load Turkish release notes, strip optional <tr-TR> wrapper, and enforce 500-char & brand rules."""
    if not path.is_file():
        raise PlayPublishError(f"Sürüm notu dosyası bulunamadı: {path}")

    raw = path.read_text(encoding="utf-8").strip()
    wrapped = re.match(
        r"^<tr-TR>\s*(.*?)\s*</tr-TR>$",
        raw,
        flags=re.DOTALL | re.IGNORECASE,
    )
    notes = (wrapped.group(1) if wrapped else raw).strip()

    if not notes:
        raise PlayPublishError("Türkçe sürüm notu boş olamaz.")
    if len(notes) > MAX_RELEASE_NOTES_LENGTH:
        raise PlayPublishError(
            f"Türkçe sürüm notu 500 karakter sınırını aşıyor ({len(notes)} karakter)."
        )
    match = FORBIDDEN_TERMS_RE.search(notes)
    if match:
        raise PlayPublishError(
            f"Mağaza sürüm notunda yasaklı teknik/sağlayıcı terimi bulundu: '{match.group(0)}'."
        )
    return notes


def _build_default_service_and_media(
    sa_info: dict[str, Any],
    aab_path: Path,
) -> tuple[Any, Any]:
    from google.oauth2 import service_account  # type: ignore[import-not-found]
    from googleapiclient.discovery import build  # type: ignore[import-not-found]
    from googleapiclient.http import MediaFileUpload  # type: ignore[import-not-found]

    credentials = service_account.Credentials.from_service_account_info(
        sa_info,
        scopes=[PLAY_SCOPE],
    )
    service = build(
        "androidpublisher",
        "v3",
        credentials=credentials,
        cache_discovery=False,
    )
    media = MediaFileUpload(
        str(aab_path),
        mimetype="application/octet-stream",
        resumable=True,
    )
    return service, media


def publish_aab_to_google_play(
    *,
    package_name: str,
    aab_path: Path,
    notes_tr_path: Path,
    track: str = "production",
    release_status: str = "completed",
    release_name: str = "",
    service: Any = None,
    media_body: Any = None,
    raw_service_account_json: str | None = None,
) -> dict[str, Any]:
    """Execute official Google Play Developer API v3 edits -> bundles.upload -> tracks.update -> commit."""
    clean_pkg = package_name.strip()
    if not clean_pkg:
        raise PlayPublishError("Paket adı boş olamaz.")
    if track not in VALID_TRACKS:
        raise PlayPublishError(f"Geçersiz yayın kanalı: {track}")
    if release_status not in VALID_STATUSES:
        raise PlayPublishError(f"Geçersiz yayın durumu: {release_status}")
    if not aab_path.is_file() or aab_path.stat().st_size <= 0:
        raise PlayPublishError(f"Geçerli AAB dosyası bulunamadı: {aab_path}")

    notes_tr = load_and_validate_release_notes(notes_tr_path)

    if service is None:
        raw_secret = (
            raw_service_account_json
            if raw_service_account_json is not None
            else os.environ.get("GOOGLE_PLAY_SERVICE_ACCOUNT_JSON", "")
        )
        sa_info = parse_service_account_json(raw_secret)
        service, media_body = _build_default_service_and_media(sa_info, aab_path)

    edit_resp = service.edits().insert(body={}, packageName=clean_pkg).execute()
    edit_id = str(edit_resp.get("id") or "").strip()
    if not edit_id:
        raise PlayPublishError("Google Play API edit kimliği döndürmedi.")

    bundle_resp = (
        service.edits()
        .bundles()
        .upload(
            editId=edit_id,
            packageName=clean_pkg,
            media_body=media_body,
        )
        .execute()
    )
    if "versionCode" not in bundle_resp:
        raise PlayPublishError("Google Play API yüklenen AAB için versionCode döndürmedi.")
    version_code = int(bundle_resp["versionCode"])

    release_entry: dict[str, Any] = {
        "versionCodes": [str(version_code)],
        "status": release_status,
        "releaseNotes": [
            {
                "language": "tr-TR",
                "text": notes_tr,
            }
        ],
    }
    clean_release_name = release_name.strip()
    if clean_release_name:
        release_entry["name"] = clean_release_name

    service.edits().tracks().update(
        editId=edit_id,
        packageName=clean_pkg,
        track=track,
        body={
            "track": track,
            "releases": [release_entry],
        },
    ).execute()

    changes_not_sent = False
    try:
        service.edits().commit(
            editId=edit_id,
            packageName=clean_pkg,
        ).execute()
    except Exception as exc:  # noqa: BLE001
        if "changesNotSentForReview" in str(exc):
            service.edits().commit(
                editId=edit_id,
                packageName=clean_pkg,
                changesNotSentForReview=True,
            ).execute()
            changes_not_sent = True
        else:
            raise

    return {
        "packageName": clean_pkg,
        "editId": edit_id,
        "versionCode": version_code,
        "track": track,
        "status": release_status,
        "notesLength": len(notes_tr),
        "changesNotSentForReview": changes_not_sent,
    }


def _append_step_summary(result: dict[str, Any]) -> None:
    summary_file = os.environ.get("GITHUB_STEP_SUMMARY", "").strip()
    if not summary_file:
        return
    lines = [
        "",
        "### Google Play Otomatik Yayın Sonucu",
        f"- Paket: `{result['packageName']}`",
        f"- Kanal / Durum: `{result['track']}` / `{result['status']}`",
        f"- versionCode: `{result['versionCode']}`",
        f"- Türkçe Sürüm Notu: `{result['notesLength']} / 500 karakter`",
        f"- Edit ID: `{result['editId']}`",
        "",
    ]
    with open(summary_file, "a", encoding="utf-8") as handle:
        handle.write("\n".join(lines))


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--package-name", default="com.vixrex.app")
    parser.add_argument("--aab", required=True, help="İmzalı app-release.aab dosya yolu")
    parser.add_argument(
        "--notes-tr",
        required=True,
        help="Türkçe sürüm notu dosya yolu (<= 500 karakter)",
    )
    parser.add_argument("--track", choices=VALID_TRACKS, default="production")
    parser.add_argument(
        "--release-status",
        choices=VALID_STATUSES,
        default="completed",
    )
    parser.add_argument("--release-name", default="")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    try:
        outcome = publish_aab_to_google_play(
            package_name=args.package_name,
            aab_path=Path(args.aab),
            notes_tr_path=Path(args.notes_tr),
            track=args.track,
            release_status=args.release_status,
            release_name=args.release_name,
        )
    except PlayPublishError as exc:
        print(f"::error::{exc}", file=sys.stderr)
        return 1

    _append_step_summary(outcome)
    print(
        f"Google Play yüklemesi tamamlandı: package={outcome['packageName']} "
        f"track={outcome['track']} status={outcome['status']} "
        f"versionCode={outcome['versionCode']} notes={outcome['notesLength']}kr"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

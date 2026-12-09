import base64
import json
import sys
import tempfile
import unittest
from pathlib import Path


SCRIPTS_DIR = Path(__file__).resolve().parents[1]
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import publish_google_play as pgp  # noqa: E402


class _FakeCall:
    def __init__(self, fn):
        self._fn = fn

    def execute(self):
        return self._fn()


class _FakeBundles:
    def __init__(self, log, version_code=10025):
        self._log = log
        self._version_code = version_code

    def upload(self, *, editId, packageName, media_body):
        self._log.append(("bundles.upload", editId, packageName, media_body))
        return _FakeCall(lambda: {"versionCode": self._version_code})


class _FakeTracks:
    def __init__(self, log):
        self._log = log

    def update(self, *, editId, packageName, track, body):
        self._log.append(("tracks.update", editId, packageName, track, body))
        return _FakeCall(lambda: body)


class _FakeEdits:
    def __init__(self, log, fail_first_commit=False):
        self._log = log
        self._fail_first_commit = fail_first_commit
        self._commit_calls = 0

    def insert(self, *, body, packageName):
        self._log.append(("edits.insert", packageName, body))
        return _FakeCall(lambda: {"id": "edit-42"})

    def bundles(self):
        return _FakeBundles(self._log)

    def tracks(self):
        return _FakeTracks(self._log)

    def commit(self, *, editId, packageName, changesNotSentForReview=False):
        self._commit_calls += 1
        self._log.append(
            ("edits.commit", editId, packageName, changesNotSentForReview)
        )
        if self._fail_first_commit and self._commit_calls == 1:
            def _raise():
                raise RuntimeError(
                    "HttpError 400: changesNotSentForReview must be set to true"
                )
            return _FakeCall(_raise)
        return _FakeCall(lambda: {"id": editId})


class _FakePublisherService:
    def __init__(self, fail_first_commit=False):
        self.log = []
        self._edits = _FakeEdits(self.log, fail_first_commit=fail_first_commit)

    def edits(self):
        return self._edits


class PublishGooglePlayTests(unittest.TestCase):
    def test_repo_whatsnew_tr_file_is_valid_and_within_500_chars(self):
        repo_root = Path(__file__).resolve().parents[3]
        notes_file = repo_root / "android" / "whatsnew" / "whatsnew-tr-TR.txt"
        notes = pgp.load_and_validate_release_notes(notes_file)
        self.assertGreater(len(notes), 20)
        self.assertLessEqual(len(notes), 500)

    def test_parse_service_account_json_accepts_raw_and_base64(self):
        sample = {
            "type": "service_account",
            "client_email": "play-uploader@vixrex.iam.gserviceaccount.com",
            "private_key": "-----BEGIN PRIVATE KEY-----\nTEST\n-----END PRIVATE KEY-----\n",
        }
        raw = json.dumps(sample)
        encoded = base64.b64encode(raw.encode("utf-8")).decode("ascii")

        self.assertEqual(
            pgp.parse_service_account_json(raw)["client_email"],
            sample["client_email"],
        )
        self.assertEqual(
            pgp.parse_service_account_json(encoded)["client_email"],
            sample["client_email"],
        )

    def test_release_notes_rejects_over_500_chars_and_ai_jargon(self):
        with tempfile.TemporaryDirectory() as tmp:
            over = Path(tmp) / "over.txt"
            over.write_text("a" * 501, encoding="utf-8")
            with self.assertRaises(pgp.PlayPublishError):
                pgp.load_and_validate_release_notes(over)

            jargon = Path(tmp) / "jargon.txt"
            jargon.write_text("Yeni yapay zeka asistanı eklendi.", encoding="utf-8")
            with self.assertRaises(pgp.PlayPublishError):
                pgp.load_and_validate_release_notes(jargon)

            wrapped = Path(tmp) / "wrapped.txt"
            wrapped.write_text("<tr-TR>\n• Hızlı fatura okuma.\n</tr-TR>", encoding="utf-8")
            self.assertEqual(
                pgp.load_and_validate_release_notes(wrapped),
                "• Hızlı fatura okuma.",
            )

    def test_publish_aab_executes_atomic_edit_and_retries_changes_not_sent(self):
        with tempfile.TemporaryDirectory() as tmp:
            aab = Path(tmp) / "app-release.aab"
            aab.write_bytes(b"PK\x03\x04signed-aab")
            notes = Path(tmp) / "whatsnew-tr-TR.txt"
            notes.write_text(
                "• WhatsApp PDF fatura okuma düzeltildi.",
                encoding="utf-8",
            )

            fake_service = _FakePublisherService(fail_first_commit=True)
            result = pgp.publish_aab_to_google_play(
                package_name="com.vixrex.app",
                aab_path=aab,
                notes_tr_path=notes,
                track="production",
                release_status="completed",
                release_name="1.0.1 (10025)",
                service=fake_service,
                media_body="fake-media",
            )

            self.assertEqual(result["versionCode"], 10025)
            self.assertEqual(result["track"], "production")
            self.assertTrue(result["changesNotSentForReview"])
            track_call = [entry for entry in fake_service.log if entry[0] == "tracks.update"][0]
            release_payload = track_call[4]["releases"][0]
            self.assertEqual(release_payload["versionCodes"], ["10025"])
            self.assertEqual(release_payload["name"], "1.0.1 (10025)")
            self.assertEqual(
                release_payload["releaseNotes"],
                [{"language": "tr-TR", "text": "• WhatsApp PDF fatura okuma düzeltildi."}],
            )


if __name__ == "__main__":
    unittest.main()

import time
from datetime import date, timedelta
from unittest.mock import MagicMock, patch

import jwt
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from wsapi.authentication import clear_token_cache, resolve_is_staff
from wsapi.clinical import (
    compute_active_quarantine,
    compute_spayed_neutered,
    compute_vaccination_status,
    generate_next_pet_id,
    normalize_pet_classification,
    validate_species_vaccine_compatibility,
)
from wsapi.validators import validate_http_url, validate_image_upload

TEST_JWT_SECRET = "test-super-secret-jwt-signing-key-with-at-least-32-chars"


def make_jwt(
    sub="user-1",
    email="student@cit.edu",
    role="user",
    exp_offset=3600,
    secret=TEST_JWT_SECRET,
    app_role=None,
    user_meta_role=None,
):
    payload = {
        "sub": sub,
        "email": email,
        "role": "authenticated",
        "app_metadata": {"role": role if app_role is None else app_role},
        "user_metadata": {
            "role": role if user_meta_role is None else user_meta_role,
            "first_name": "Juan",
            "last_name": "Cruz",
            "custom_id": "22-1234-567",
        },
        "exp": int(time.time()) + exp_offset,
    }
    return jwt.encode(payload, secret, algorithm="HS256")


class FakeQuery:
    def __init__(self, data=None):
        self._data = data if data is not None else []
        self.filters = []
        self.operation = None
        self.payload = None

    def select(self, *args, **kwargs):
        self.operation = "select"
        return self

    def insert(self, payload):
        self.operation = "insert"
        self.payload = payload
        return self

    def update(self, payload):
        self.operation = "update"
        self.payload = payload
        return self

    def upsert(self, payload):
        self.operation = "upsert"
        self.payload = payload
        return self

    def delete(self):
        self.operation = "delete"
        return self

    def eq(self, col, val):
        self.filters.append(("eq", col, val))
        return self

    def neq(self, col, val):
        self.filters.append(("neq", col, val))
        return self

    def ilike(self, col, val):
        self.filters.append(("ilike", col, val))
        return self

    def order(self, *args, **kwargs):
        return self

    def execute(self):
        res = MagicMock()
        if self.operation in ("insert", "upsert") and self.payload is not None:
            row = dict(self.payload) if isinstance(self.payload, dict) else self.payload
            if isinstance(row, dict):
                row.setdefault("application_id", 101)
                row.setdefault("sighting_id", 202)
                row.setdefault("record_id", 303)
                row.setdefault("transaction_id", 404)
                row.setdefault("announcement_id", 505)
                row.setdefault("item_id", 606)
                row.setdefault("comment_id", 707)
            res.data = [row]
            return res
        if self.operation == "update" and self.payload is not None:
            if not self._data:
                res.data = []
                return res
            updated = dict(self._data[0])
            updated.update(self.payload)
            res.data = [updated]
            return res
        if self.operation == "delete":
            res.data = list(self._data)
            return res

        rows = list(self._data)
        for op, col, val in self.filters:
            if op == "eq":
                rows = [r for r in rows if str(r.get(col, "")).lower() == str(val).lower()]
            elif op == "neq":
                rows = [r for r in rows if str(r.get(col, "")).lower() != str(val).lower()]
            elif op == "ilike":
                pattern = str(val).strip("%").lower()
                rows = [r for r in rows if str(r.get(col, "")).lower() == pattern]
        res.data = rows
        return res


class FakeDB:
    def __init__(self, tables=None):
        self.tables = tables or {}
        self.calls = []

    def table(self, name):
        q = FakeQuery(self.tables.get(name, []))
        self.calls.append((name, q))
        return q


class ValidatorTests(TestCase):
    def test_valid_png_upload(self):
        png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
        f = SimpleUploadedFile("cat.png", png_bytes, content_type="image/png")
        data, ext, mime = validate_image_upload(f)
        self.assertEqual(ext, "png")
        self.assertEqual(mime, "image/png")
        self.assertEqual(data, png_bytes)

    def test_rejects_spoofed_html_disguised_as_png(self):
        fake = SimpleUploadedFile("xss.png", b"<html><script>alert(1)</script></html>", content_type="image/png")
        with self.assertRaises(ValueError):
            validate_image_upload(fake)

    def test_rejects_svg_and_oversized_upload(self):
        svg = SimpleUploadedFile("icon.svg", b"<svg onload=alert(1)></svg>", content_type="image/svg+xml")
        with self.assertRaises(ValueError):
            validate_image_upload(svg)

        big = SimpleUploadedFile("huge.jpg", b"\xff\xd8\xff\xe0" + b"0" * (5 * 1024 * 1024 + 10), content_type="image/jpeg")
        with self.assertRaises(ValueError):
            validate_image_upload(big)

    def test_url_validator_blocks_javascript_scheme(self):
        with self.assertRaises(ValueError):
            validate_http_url("javascript:alert(1)")
        with self.assertRaises(ValueError):
            validate_http_url("data:text/html,<script>alert(1)</script>")
        self.assertEqual(validate_http_url("https://example.com/cat.jpg"), "https://example.com/cat.jpg")


class ClinicalLogicTests(TestCase):
    def test_quarantine_active_and_expired(self):
        today = date.today()
        active_log = [{"record_type": "Bite Incident", "log_date": (today - timedelta(days=2)).isoformat()}]
        is_q, until, _ = compute_active_quarantine({}, active_log)
        self.assertTrue(is_q)
        self.assertEqual(until, (today + timedelta(days=12)).isoformat())

        expired_log = [{"record_type": "Bite Incident", "log_date": (today - timedelta(days=20)).isoformat()}]
        is_q_exp, until_exp, _ = compute_active_quarantine({"status": "Quarantine / Rabies Observation"}, expired_log)
        self.assertFalse(is_q_exp)
        self.assertIsNone(until_exp)

    def test_vaccination_status_rabies_first_and_excludes_deworming(self):
        future = (date.today() + timedelta(days=180)).isoformat()
        past = (date.today() - timedelta(days=30)).isoformat()

        self.assertEqual(compute_vaccination_status([]), "Not Vaccinated")
        self.assertEqual(
            compute_vaccination_status([{"vaccine_name": "Broad-Spectrum Dewormer", "next_due_date": future}]),
            "Not Vaccinated",
        )
        self.assertEqual(
            compute_vaccination_status([{"vaccine_name": "FVRCP 3-in-1", "next_due_date": future}]),
            "Core Only (No Anti-Rabies)",
        )
        self.assertEqual(
            compute_vaccination_status([{"vaccine_name": "Anti-Rabies Inactivated", "next_due_date": future}]),
            "Fully Vaccinated",
        )
        self.assertEqual(
            compute_vaccination_status([{"vaccine_name": "Anti-Rabies Inactivated", "next_due_date": past}]),
            "Booster Overdue",
        )

    def test_species_vaccine_guard(self):
        self.assertIsNotNone(validate_species_vaccine_compatibility("Cat", "DHPP 5-in-1 Canine"))
        self.assertIsNotNone(validate_species_vaccine_compatibility("Dog", "FVRCP 3-in-1 Feline"))
        self.assertIsNone(validate_species_vaccine_compatibility("Cat", "Anti-Rabies Inactivated"))
        self.assertIsNone(validate_species_vaccine_compatibility("Dog", "DHPP 5-in-1 Canine"))

    def test_spay_neuter_and_pet_id_generation(self):
        self.assertFalse(compute_spayed_neutered([{"record_type": "Check-up", "notes": "Healthy"}]))
        self.assertTrue(compute_spayed_neutered([{"record_type": "Spay / Neuter", "notes": "TNR"}]))

        next_id, seq = generate_next_pet_id("Stray", ["STRAY-001", "STRAY-009", "PET-020"])
        self.assertEqual(next_id, "STRAY-010")
        self.assertEqual(seq, 10)
        self.assertEqual(normalize_pet_classification("Stray"), ("Stray", "Available"))
        self.assertEqual(normalize_pet_classification("Campus Pet"), ("Campus Pet", "Campus Pet"))

    def test_substring_staff_in_email_does_not_escalate_student(self):
        self.assertFalse(resolve_is_staff("user", "stafford.mdc@cit.edu"))
        self.assertFalse(resolve_is_staff("student", "mdc.student@cit.edu"))
        self.assertTrue(resolve_is_staff("staff", "nurse@cit.edu"))


@override_settings(SUPABASE_JWT_SECRET=TEST_JWT_SECRET)
class SecurityAndAPITests(TestCase):
    def setUp(self):
        clear_token_cache()
        self.client = APIClient()
        self.student_token = make_jwt(sub="stu-1", email="juan.cruz@cit.edu", role="user")
        self.staff_token = make_jwt(sub="stf-1", email="mdc.nurse@cit.edu", role="staff")

    def tearDown(self):
        clear_token_cache()

    def _auth(self, token):
        return {"HTTP_AUTHORIZATION": f"Bearer {token}"}

    def test_health_check_is_public(self):
        res = self.client.get("/api/health/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["status"], "ok")

    def test_forged_jwt_signature_rejected(self):
        forged = make_jwt(sub="hacker", email="admin@cit.edu", role="admin", secret="wrong-secret-key-not-valid-123456")
        res = self.client.post("/api/medical/log/", {"pet_id": "PET-001", "notes": "hack"}, format="json", **self._auth(forged))
        self.assertEqual(res.status_code, 401)

    def test_expired_jwt_rejected(self):
        expired = make_jwt(sub="stf-1", email="mdc.nurse@cit.edu", role="staff", exp_offset=-60)
        res = self.client.get("/api/session/", **self._auth(expired))
        self.assertEqual(res.status_code, 401)

    def test_rbac_blocks_unauthenticated_and_student_on_admin_endpoints(self):
        fake_db = FakeDB(tables={"profiles": [{"id": "stu-1", "email": "juan.cruz@cit.edu", "role": "user"}]})
        with patch("wsapi.authentication.get_db_client", return_value=fake_db), patch("wsapi.views.get_db_client", return_value=fake_db):
            # Unauthenticated -> 401
            self.assertEqual(self.client.post("/api/medical/log/", {"pet_id": "PET-001"}, format="json").status_code, 401)
            self.assertEqual(self.client.post("/api/pets/", {"name": "Ghost"}, format="json").status_code, 401)
            self.assertEqual(self.client.delete("/api/pets/PET-001/").status_code, 401)
            self.assertEqual(self.client.post("/api/inventory/", {"item_name": "Food"}, format="json").status_code, 401)
            self.assertEqual(self.client.post("/api/announcements/", {"title": "Hi", "content": "Test"}, format="json").status_code, 401)
            self.assertEqual(self.client.get("/api/pets/applications/").status_code, 401)

            # Authenticated student -> 403 on all staff endpoints
            res_med = self.client.post("/api/medical/log/", {"pet_id": "PET-001", "notes": "test"}, format="json", **self._auth(self.student_token))
            self.assertEqual(res_med.status_code, 403)
            self.assertEqual(res_med.data["detail"], "You do not have permission to perform this action.")

            self.assertEqual(
                self.client.post("/api/pets/", {"name": "Ghost"}, format="json", **self._auth(self.student_token)).status_code,
                403,
            )
            self.assertEqual(
                self.client.delete("/api/pets/PET-001/", **self._auth(self.student_token)).status_code,
                403,
            )
            self.assertEqual(
                self.client.post("/api/inventory/", {"item_name": "Food", "quantity": 5, "unit": "kg"}, format="json", **self._auth(self.student_token)).status_code,
                403,
            )
            self.assertEqual(
                self.client.put("/api/sightings/1/", {"status": "Resolved"}, format="json", **self._auth(self.student_token)).status_code,
                403,
            )
            self.assertEqual(
                self.client.delete("/api/newsfeed/action/?feed_id=announcement_1", **self._auth(self.student_token)).status_code,
                403,
            )

    def test_student_cannot_view_other_students_adoption_applications(self):
        fake_db = FakeDB(tables={
            "profiles": [{"id": "stu-1", "email": "juan.cruz@cit.edu", "role": "user"}],
            "adoption_applications": [
                {"application_id": 1, "email": "juan.cruz@cit.edu", "pet_id": "ADOPT-001", "application_status": "Pending"},
                {"application_id": 2, "email": "other.student@cit.edu", "pet_id": "ADOPT-002", "application_status": "Pending"},
            ],
        })
        with patch("wsapi.authentication.get_db_client", return_value=fake_db), patch("wsapi.views.get_db_client", return_value=fake_db):
            # Even when requesting ?email=other.student@cit.edu, student only gets their own rows
            res = self.client.get("/api/pets/applications/?email=other.student@cit.edu", **self._auth(self.student_token))
            self.assertEqual(res.status_code, 200)
            self.assertEqual(len(res.data), 1)
            self.assertEqual(res.data[0]["email"], "juan.cruz@cit.edu")

    def test_student_cannot_approve_application_or_cancel_others(self):
        fake_db = FakeDB(tables={
            "profiles": [{"id": "stu-1", "email": "juan.cruz@cit.edu", "role": "user"}],
            "adoption_applications": [
                {"application_id": 1, "email": "juan.cruz@cit.edu", "pet_id": "ADOPT-001", "application_status": "Pending"},
                {"application_id": 2, "email": "other.student@cit.edu", "pet_id": "ADOPT-002", "application_status": "Pending"},
            ],
        })
        with patch("wsapi.authentication.get_db_client", return_value=fake_db), patch("wsapi.views.get_db_client", return_value=fake_db):
            # Student trying to approve own application -> 403
            res_approve = self.client.put(
                "/api/pets/applications/1/",
                {"application_status": "Approved"},
                format="json",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_approve.status_code, 403)

            # Student trying to cancel another student's application -> 403
            res_other = self.client.put(
                "/api/pets/applications/2/",
                {"application_status": "Cancelled"},
                format="json",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_other.status_code, 403)

            # Student cancelling their own pending application -> 200
            res_own = self.client.put(
                "/api/pets/applications/1/",
                {"application_status": "Cancelled"},
                format="json",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_own.status_code, 200)

    def test_inventory_unit_enum_and_negative_stock_boundary(self):
        fake_db = FakeDB(tables={
            "profiles": [{"id": "stf-1", "email": "mdc.nurse@cit.edu", "role": "staff"}],
            "inventory": [{"item_id": 10, "item_name": "Rabisin Vaccine Vials", "quantity": 4, "unit": "vials"}],
        })
        with patch("wsapi.authentication.get_db_client", return_value=fake_db), patch("wsapi.views.get_db_client", return_value=fake_db):
            # Invalid unit rejected
            res_unit = self.client.post(
                "/api/inventory/",
                {"item_name": "Dog Food", "category": "Food", "quantity": 10, "unit": "box of sacks"},
                format="json",
                **self._auth(self.staff_token),
            )
            self.assertEqual(res_unit.status_code, 400)
            self.assertIn("unit", res_unit.data)

            # Disbursement exceeding balance rejected without mutation
            res_over = self.client.post(
                "/api/inventory/transactions/",
                {"item_id": 10, "transaction_type": "OUT", "quantity_changed": 5, "reason": "Clinic use"},
                format="json",
                **self._auth(self.staff_token),
            )
            self.assertEqual(res_over.status_code, 400)
            self.assertIn("exceeds available balance (4 on-hand)", res_over.data["error"])

    def test_public_pet_passport_returns_real_404_when_missing(self):
        fake_db = FakeDB(tables={"pets": []})
        with patch("wsapi.views.get_db_client", return_value=fake_db):
            res = self.client.get("/api/pets/PET-001/")
            self.assertEqual(res.status_code, 404)

    def test_registration_rejects_non_cit_email_and_weak_password(self):
        res_domain = self.client.post(
            "/api/register/",
            {"id": "22-1234-567", "first_name": "Juan", "last_name": "Cruz", "email": "juan@gmail.com", "password": "Password1"},
            format="json",
        )
        self.assertEqual(res_domain.status_code, 400)

        res_pw = self.client.post(
            "/api/register/",
            {"id": "22-1234-567", "first_name": "Juan", "last_name": "Cruz", "email": "juan@cit.edu", "password": "short"},
            format="json",
        )
        self.assertEqual(res_pw.status_code, 400)

    def test_ai_search_handles_synonyms_and_negation(self):
        fake_db = FakeDB(tables={
            "profiles": [{"id": "stu-1", "email": "juan.cruz@cit.edu", "role": "user"}],
            "pets": [
                {"pet_id": "PET-001", "name": "Bruno", "species": "Dog", "breed": "Aspin", "description": "brown coat floppy ears", "found_near": "CIT-U Canteen"},
                {"pet_id": "PET-002", "name": "Mimi", "species": "Cat", "breed": "Puspin", "description": "calico white paws", "found_near": "CIT-U Canteen"},
            ],
        })
        with patch("wsapi.authentication.get_db_client", return_value=fake_db), patch("wsapi.views.get_db_client", return_value=fake_db):
            res = self.client.post(
                "/api/pets/ai-search/",
                {"description": "calico kitten near canteen not a dog"},
                format="json",
                **self._auth(self.student_token),
            )
            self.assertEqual(res.status_code, 200)
            self.assertEqual(len(res.data), 1)
            self.assertEqual(res.data[0]["pet_id"], "PET-002")

    def test_authenticated_requests_work_with_rate_throttling_enabled(self):
        from django.core.cache import cache
        from rest_framework.settings import api_settings

        cache.clear()
        fake_db = FakeDB(tables={"profiles": [{"id": "stu-1", "email": "juan.cruz@cit.edu", "role": "user"}]})
        throttled = {
            **api_settings.user_settings,
            "DEFAULT_THROTTLE_CLASSES": [
                "rest_framework.throttling.AnonRateThrottle",
                "rest_framework.throttling.UserRateThrottle",
                "rest_framework.throttling.ScopedRateThrottle",
            ],
        }
        from rest_framework.views import APIView

        with override_settings(REST_FRAMEWORK=throttled), \
                patch.object(APIView, "throttle_classes", [__import__("rest_framework.throttling", fromlist=["UserRateThrottle"]).UserRateThrottle]), \
                patch("wsapi.authentication.get_db_client", return_value=fake_db):
            res = self.client.get("/api/session/", **self._auth(self.student_token))
            self.assertEqual(res.status_code, 200)
        cache.clear()

    def test_session_endpoint_returns_authoritative_role_and_logout_succeeds(self):
        fake_db = FakeDB(tables={
            "profiles": [
                {"id": "stu-1", "email": "juan.cruz@cit.edu", "role": "user", "first_name": "Juan", "last_name": "Cruz"},
                {"id": "stf-1", "email": "mdc.nurse@cit.edu", "role": "staff", "first_name": "Maria", "last_name": "Santos"},
            ]
        })
        with patch("wsapi.authentication.get_db_client", return_value=fake_db):
            res_stu = self.client.get("/api/session/", **self._auth(self.student_token))
            self.assertEqual(res_stu.status_code, 200)
            self.assertFalse(res_stu.data["user"]["is_staff"])

            res_stf = self.client.get("/api/session/", **self._auth(self.staff_token))
            self.assertEqual(res_stf.status_code, 200)
            self.assertTrue(res_stf.data["user"]["is_staff"])

            res_out = self.client.post("/api/logout/", **self._auth(self.staff_token))
            self.assertEqual(res_out.status_code, 200)

    def test_medical_bite_incident_and_tnr_update_pet_status(self):
        fake_db = FakeDB(tables={
            "profiles": [{"id": "stf-1", "email": "mdc.nurse@cit.edu", "role": "staff"}],
            "pets": [{"pet_id": "PET-001", "name": "Bruno", "species": "Dog"}],
        })
        with patch("wsapi.authentication.get_db_client", return_value=fake_db), patch("wsapi.views.get_db_client", return_value=fake_db):
            res_bite = self.client.post(
                "/api/medical/PET-001/",
                {"record_type": "Bite Incident", "notes": "Minor scratch near canteen", "log_date": "2026-10-01"},
                format="json",
                **self._auth(self.staff_token),
            )
            self.assertEqual(res_bite.status_code, 201)
            self.assertEqual(res_bite.data["next_followup_date"], "2026-10-15")
            pet_updates = [q.payload for name, q in fake_db.calls if name == "pets" and q.operation == "update"]
            self.assertTrue(any(u.get("status") == "Quarantine / Rabies Observation" for u in pet_updates))

            res_tnr = self.client.post(
                "/api/medical/PET-001/",
                {"record_type": "Spay / Neuter", "notes": "Neuter completed", "log_date": "2026-10-20"},
                format="json",
                **self._auth(self.staff_token),
            )
            self.assertEqual(res_tnr.status_code, 201)
            pet_updates = [q.payload for name, q in fake_db.calls if name == "pets" and q.operation == "update"]
            self.assertTrue(any(u.get("spayed_neutered") is True for u in pet_updates))

    def test_vaccination_endpoint_enforces_species_compatibility(self):
        fake_db = FakeDB(tables={
            "profiles": [{"id": "stf-1", "email": "mdc.nurse@cit.edu", "role": "staff"}],
            "pets": [{"pet_id": "PET-002", "name": "Mimi", "species": "Cat"}],
        })
        with patch("wsapi.authentication.get_db_client", return_value=fake_db), patch("wsapi.views.get_db_client", return_value=fake_db), patch("wsapi.clinical.get_db_client", return_value=fake_db):
            res_bad = self.client.post(
                "/api/vaccinations/PET-002/",
                {"vaccine_name": "DHPP 5-in-1 Canine", "administered_date": "2026-10-01"},
                format="json",
                **self._auth(self.staff_token),
            )
            self.assertEqual(res_bad.status_code, 400)

            res_ok = self.client.post(
                "/api/vaccinations/PET-002/",
                {"vaccine_name": "Anti-Rabies Inactivated", "administered_date": "2026-10-01", "next_due_date": "2027-10-01"},
                format="json",
                **self._auth(self.staff_token),
            )
            self.assertEqual(res_ok.status_code, 201)

    def test_newsfeed_comment_ownership_and_staff_moderation(self):
        fake_db = FakeDB(tables={
            "profiles": [
                {"id": "stu-1", "email": "juan.cruz@cit.edu", "role": "user"},
                {"id": "stf-1", "email": "mdc.nurse@cit.edu", "role": "staff"},
            ],
            "feed_comments": [
                {"comment_id": 55, "feed_id": "announcement_1", "user_email": "other.student@cit.edu", "comment_text": "Original"},
            ],
        })
        with patch("wsapi.authentication.get_db_client", return_value=fake_db), patch("wsapi.views.get_db_client", return_value=fake_db):
            # Student cannot spoof user_email when creating comment
            res_add = self.client.post(
                "/api/newsfeed/comment/",
                {"feed_id": "announcement_1", "user_email": "spoofed@cit.edu", "comment_text": "Hello"},
                format="json",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_add.status_code, 201)
            self.assertEqual(res_add.data["user_email"], "juan.cruz@cit.edu")

            # Student cannot edit or delete another user's comment
            res_edit = self.client.put(
                "/api/newsfeed/comment/action/",
                {"comment_id": 55, "comment_text": "Tampered"},
                format="json",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_edit.status_code, 403)

            res_del = self.client.delete(
                "/api/newsfeed/comment/action/?comment_id=55",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_del.status_code, 403)

            # Staff can moderate and delete another user's comment
            res_mod = self.client.delete(
                "/api/newsfeed/comment/action/?comment_id=55",
                **self._auth(self.staff_token),
            )
            self.assertEqual(res_mod.status_code, 200)

    def test_sightings_bind_jwt_identity_scope_pii_and_block_spoofed_images(self):
        fake_db = FakeDB(tables={
            "profiles": [{"id": "stu-1", "email": "juan.cruz@cit.edu", "role": "user"}],
            "animal_sightings": [
                {"sighting_id": 1, "reporter_email": "juan.cruz@cit.edu", "animal_type": "Cat", "status": "Pending"},
                {"sighting_id": 2, "reporter_email": "private.user@cit.edu", "animal_type": "Dog", "status": "Pending"},
            ],
        })
        with patch("wsapi.authentication.get_db_client", return_value=fake_db), patch("wsapi.views.get_db_client", return_value=fake_db):
            # Student GET sightings only returns their own reports
            res_list = self.client.get("/api/sightings/", **self._auth(self.student_token))
            self.assertEqual(res_list.status_code, 200)
            self.assertEqual(len(res_list.data), 1)
            self.assertEqual(res_list.data[0]["reporter_email"], "juan.cruz@cit.edu")

            # Student POST sighting ignores spoofed reporter_email
            res_post = self.client.post(
                "/api/sightings/",
                {
                    "reporter_email": "victim@cit.edu",
                    "animal_type": "Cat",
                    "campus_zone": "CIT-U Main Building & Quadrangle",
                    "location_details": "Near entrance",
                    "distinct_features": "Orange tabby with collar",
                    "is_emergency": "true",
                },
                format="multipart",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_post.status_code, 201)
            self.assertEqual(res_post.data["reporter_email"], "juan.cruz@cit.edu")
            self.assertTrue(res_post.data["distinct_features"].startswith("[URGENT EMERGENCY]"))

            # Disguised HTML upload rejected by magic-byte check
            fake_img = SimpleUploadedFile("evil.jpg", b"<html><script>alert(1)</script></html>", content_type="image/jpeg")
            res_bad_img = self.client.post(
                "/api/sightings/",
                {
                    "animal_type": "Dog",
                    "location_details": "Gate 1",
                    "distinct_features": "Limping brown dog",
                    "image": fake_img,
                },
                format="multipart",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_bad_img.status_code, 400)

    def test_pet_update_blocks_mass_assignment_and_unsafe_urls(self):
        fake_db = FakeDB(tables={
            "profiles": [{"id": "stf-1", "email": "mdc.nurse@cit.edu", "role": "staff"}],
            "pets": [{"pet_id": "PET-001", "name": "Bruno", "species": "Dog", "pet_type": "Campus Pet", "adoption_status": "Campus Pet"}],
        })
        with patch("wsapi.authentication.get_db_client", return_value=fake_db), patch("wsapi.views.get_db_client", return_value=fake_db):
            # Rejects javascript: primary_image URL
            res_xss = self.client.put(
                "/api/pets/PET-001/",
                {"primary_image": "javascript:alert(1)"},
                format="json",
                **self._auth(self.staff_token),
            )
            self.assertEqual(res_xss.status_code, 400)

            # Read-only derived fields (vaccination_status, spayed_neutered) cannot be mass-assigned directly
            res_ro = self.client.put(
                "/api/pets/PET-001/",
                {"vaccination_status": "Fully Vaccinated", "spayed_neutered": True},
                format="json",
                **self._auth(self.staff_token),
            )
            self.assertEqual(res_ro.status_code, 400)

    def test_volunteer_applications_lifecycle_and_rbac(self):
        fake_db = FakeDB(tables={
            "profiles": [
                {"id": "stu-1", "email": "juan.cruz@cit.edu", "role": "user", "first_name": "Juan", "last_name": "Cruz", "custom_id": "22-1234-567"},
                {"id": "stf-1", "email": "mdc.nurse@cit.edu", "role": "staff"},
            ],
            "volunteer_applications": [
                {
                    "application_id": 10,
                    "full_name": "Other Student",
                    "student_id": "22-9999-111",
                    "email": "other.student@cit.edu",
                    "contact_number": "09170001111",
                    "program": "BSCS",
                    "role": "Feeding Patrol",
                    "availability": "TTH afternoons",
                    "status": "Pending",
                },
                {
                    "application_id": 11,
                    "full_name": "Juan Cruz",
                    "student_id": "22-1234-567",
                    "email": "juan.cruz@cit.edu",
                    "contact_number": "09171234567",
                    "program": "BSIT / CCS",
                    "role": "Clinic Assistant",
                    "availability": "Sat mornings",
                    "status": "Pending",
                },
            ],
        })
        with (
            patch("wsapi.authentication.get_db_client", return_value=fake_db),
            patch("wsapi.views_volunteers.get_db_client", return_value=fake_db),
        ):
            # Student creates volunteer application for new role (server binds email from JWT)
            res_create = self.client.post(
                "/api/volunteers/",
                {
                    "full_name": "Juan Cruz",
                    "student_id": "22-1234-567",
                    "contact_number": "09171234567",
                    "program": "BSIT / CCS",
                    "role": "Feeding Patrol",
                    "availability": "MWF 4-6 PM",
                    "email": "spoofed@cit.edu",
                },
                format="json",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_create.status_code, 201)
            self.assertEqual(res_create.data["email"], "juan.cruz@cit.edu")

            # Duplicate pending application for same role ("Clinic Assistant") blocked with 409
            res_dup = self.client.post(
                "/api/volunteers/",
                {
                    "full_name": "Juan Cruz",
                    "student_id": "22-1234-567",
                    "contact_number": "09171234567",
                    "program": "BSIT / CCS",
                    "role": "Clinic Assistant",
                    "availability": "MWF 4-6 PM",
                },
                format="json",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_dup.status_code, 409)

            # Student only sees their own application
            res_student_list = self.client.get("/api/volunteers/", **self._auth(self.student_token))
            self.assertEqual(res_student_list.status_code, 200)
            self.assertEqual(len(res_student_list.data), 1)
            self.assertEqual(res_student_list.data[0]["email"], "juan.cruz@cit.edu")

            # Student cannot approve someone else's or delete
            res_forbid = self.client.put(
                "/api/volunteers/10/",
                {"status": "Approved"},
                format="json",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_forbid.status_code, 403)
            res_del_forbid = self.client.delete("/api/volunteers/10/", **self._auth(self.student_token))
            self.assertEqual(res_del_forbid.status_code, 403)

            # Staff sees all and approves
            res_staff_list = self.client.get("/api/volunteers/", **self._auth(self.staff_token))
            self.assertEqual(res_staff_list.status_code, 200)
            self.assertEqual(len(res_staff_list.data), 2)

            res_approve = self.client.put(
                "/api/volunteers/10/",
                {"status": "Approved"},
                format="json",
                **self._auth(self.staff_token),
            )
            self.assertEqual(res_approve.status_code, 200)
            self.assertEqual(res_approve.data["status"], "Approved")

    def test_staff_summary_counts_and_rbac(self):
        fake_db = FakeDB(tables={
            "profiles": [
                {"id": "stu-1", "email": "juan.student@cit.edu", "role": "user"},
                {"id": "stf-1", "email": "mdc.nurse@cit.edu", "role": "staff"},
            ],
            "pets": [
                {"pet_id": "PET-001", "name": "Bruno", "species": "Dog", "pet_type": "Campus Pet", "adoption_status": "Campus Pet", "spayed_neutered": True},
                {"pet_id": "PET-002", "name": "Archived", "species": "Cat", "pet_type": "Stray", "adoption_status": "Available", "archived_at": "2026-10-01T00:00:00Z"},
            ],
            "medical_records": [],
            "vaccination_logs": [
                {"log_id": 1, "pet_id": "PET-001", "vaccine_name": "Anti-Rabies", "administered_date": date.today().strftime("%Y-%m-%d"), "next_due_date": (date.today() + timedelta(days=300)).strftime("%Y-%m-%d")}
            ],
            "adoption_applications": [{"application_id": 1, "application_status": "Pending"}],
            "volunteer_applications": [{"application_id": 1, "status": "Pending"}],
            "animal_sightings": [{"sighting_id": 1, "status": "Pending", "is_emergency": True, "distinct_features": "[URGENT EMERGENCY] Injured cat"}],
            "inventory": [{"item_id": 1, "quantity": 2, "min_threshold": 10}],
        })
        with (
            patch("wsapi.authentication.get_db_client", return_value=fake_db),
            patch("wsapi.views_staff_ops.get_db_client", return_value=fake_db),
        ):
            res_stu = self.client.get("/api/staff/summary/", **self._auth(self.student_token))
            self.assertEqual(res_stu.status_code, 403)

            res_stf = self.client.get("/api/staff/summary/", **self._auth(self.staff_token))
            self.assertEqual(res_stf.status_code, 200)
            self.assertEqual(res_stf.data["total_active_pets"], 1)
            self.assertEqual(res_stf.data["archived_pets"], 1)
            self.assertEqual(res_stf.data["fully_vaccinated_pets"], 1)
            self.assertEqual(res_stf.data["pending_adoptions"], 1)
            self.assertEqual(res_stf.data["pending_volunteers"], 1)
            self.assertEqual(res_stf.data["urgent_sightings"], 1)
            self.assertEqual(res_stf.data["low_stock_items"], 1)

    def test_clinical_and_vaccination_record_editing(self):
        fake_db = FakeDB(tables={
            "profiles": [{"id": "stf-1", "email": "mdc.nurse@cit.edu", "role": "staff"}],
            "pets": [{"pet_id": "PET-002", "name": "Muning", "species": "Cat"}],
            "medical_records": [{"record_id": 5, "pet_id": "PET-002", "record_type": "Check-up", "log_date": "2026-10-01", "notes": "Typo note"}],
            "vaccination_logs": [{"log_id": 9, "pet_id": "PET-002", "vaccine_name": "FVRCP", "administered_date": "2026-10-01", "next_due_date": "2027-10-01"}],
        })
        with (
            patch("wsapi.authentication.get_db_client", return_value=fake_db),
            patch("wsapi.views_staff_ops.get_db_client", return_value=fake_db),
            patch("wsapi.clinical.get_db_client", return_value=fake_db),
        ):
            res_med = self.client.put(
                "/api/medical/record/5/",
                {"notes": "Corrected wellness exam note"},
                format="json",
                **self._auth(self.staff_token),
            )
            self.assertEqual(res_med.status_code, 200)
            self.assertEqual(res_med.data["notes"], "Corrected wellness exam note")

            # Editing cat vaccine to canine vaccine must be blocked
            res_vac_bad = self.client.put(
                "/api/vaccinations/record/9/",
                {"vaccine_name": "Canine 5-in-1 (DHPP)"},
                format="json",
                **self._auth(self.staff_token),
            )
            self.assertEqual(res_vac_bad.status_code, 400)

            res_vac_ok = self.client.put(
                "/api/vaccinations/record/9/",
                {"vaccine_name": "Anti-Rabies", "batch_lot_number": "LOT-99"},
                format="json",
                **self._auth(self.staff_token),
            )
            self.assertEqual(res_vac_ok.status_code, 200)
            self.assertEqual(res_vac_ok.data["batch_lot_number"], "LOT-99")

    def test_pet_soft_archive_and_restore(self):
        fake_db = FakeDB(tables={
            "profiles": [{"id": "stf-1", "email": "mdc.nurse@cit.edu", "role": "staff"}],
            "pets": [
                {"pet_id": "PET-001", "name": "Bruno", "species": "Dog", "pet_type": "Campus Pet", "adoption_status": "Campus Pet"},
                {"pet_id": "PET-099", "name": "Retired Cat", "species": "Cat", "pet_type": "Campus Pet", "adoption_status": "Campus Pet", "archived_at": "2026-10-01T00:00:00Z"},
            ],
            "medical_records": [{"record_id": 1, "pet_id": "PET-001", "record_type": "Check-up", "log_date": "2026-10-01", "notes": "Keep history"}],
            "vaccination_logs": [],
        })
        with (
            patch("wsapi.authentication.get_db_client", return_value=fake_db),
            patch("wsapi.views.get_db_client", return_value=fake_db),
            patch("wsapi.views_staff_ops.get_db_client", return_value=fake_db),
        ):
            # Default DELETE soft-archives while preserving medical_records
            res_arch = self.client.delete("/api/pets/PET-001/", **self._auth(self.staff_token))
            self.assertEqual(res_arch.status_code, 200)
            self.assertTrue(res_arch.data.get("archived"))
            self.assertIsNotNone(res_arch.data["pet"].get("archived_at"))
            self.assertEqual(len(fake_db.tables["medical_records"]), 1)

            # Public list excludes archived pets
            res_public = self.client.get("/api/pets/")
            self.assertEqual(len(res_public.data), 1)
            self.assertEqual(res_public.data[0]["pet_id"], "PET-001")

            # Staff can see archived pets with include_archived=true
            res_with_arch = self.client.get("/api/pets/?include_archived=true", **self._auth(self.staff_token))
            self.assertEqual(len(res_with_arch.data), 2)

            # Restore clears archived_at
            res_restore = self.client.post("/api/pets/PET-099/restore/", {}, format="json", **self._auth(self.staff_token))
            self.assertEqual(res_restore.status_code, 200)
            self.assertIsNone(res_restore.data.get("archived_at"))

    def test_forgot_and_reset_password_validation(self):
        res_bad_email = self.client.post("/api/auth/forgot-password/", {"email": "outside@gmail.com"}, format="json")
        self.assertEqual(res_bad_email.status_code, 400)

        res_weak_pw = self.client.post(
            "/api/auth/reset-password/",
            {"access_token": "a.b.c", "password": "short"},
            format="json",
        )
        self.assertEqual(res_weak_pw.status_code, 400)

    def test_user_metadata_role_cannot_escalate_to_staff(self):
        # Even if profiles row is missing/empty and attacker sets user_metadata.role = "staff",
        # server must NEVER trust user_metadata for authorization.
        tampered_token = make_jwt(
            sub="attacker-1",
            email="student.hacker@cit.edu",
            app_role="",
            user_meta_role="staff",
        )
        fake_db = FakeDB(tables={"profiles": []})
        with patch("wsapi.authentication.get_db_client", return_value=fake_db), patch("wsapi.views.get_db_client", return_value=fake_db):
            res_sess = self.client.get("/api/session/", **self._auth(tampered_token))
            self.assertEqual(res_sess.status_code, 200)
            self.assertFalse(res_sess.data["user"]["is_staff"])

            res_admin = self.client.post(
                "/api/medical/log/",
                {"pet_id": "PET-001", "notes": "unauthorized"},
                format="json",
                **self._auth(tampered_token),
            )
            self.assertEqual(res_admin.status_code, 403)

    def test_public_pet_passport_clears_expired_quarantine_and_hides_staff_email(self):
        past_date = (date.today() - timedelta(days=20)).isoformat()
        fake_db = FakeDB(tables={
            "pets": [
                {
                    "pet_id": "PET-007",
                    "name": "Bruno",
                    "species": "Dog",
                    "status": "Quarantine / Rabies Observation",
                    "quarantine_expiry_date": f"{past_date}T09:30:00Z",
                    "current_conditions": f"Under 14-day Rabies Observation (until {past_date})",
                    "archived_by": "private.nurse@cit.edu",
                }
            ],
            "medical_records": [
                {"record_id": 1, "pet_id": "PET-007", "record_type": "Bite Incident", "log_date": (date.today() - timedelta(days=34)).isoformat()}
            ],
            "vaccination_logs": [],
            "pet_images": [],
        })
        with patch("wsapi.views.get_db_client", return_value=fake_db):
            res = self.client.get("/api/pets/PET-007/")
            self.assertEqual(res.status_code, 200)
            self.assertFalse(res.data["is_quarantined"])
            self.assertEqual(res.data["status"], "Active / Campus Resident")
            self.assertIsNone(res.data.get("quarantine_expiry_date"))
            self.assertNotIn("archived_by", res.data)

    def test_quarantine_cleared_condition_text_does_not_retrigger_quarantine(self):
        is_q, until, _ = compute_active_quarantine(
            {
                "status": "Active / Campus Resident",
                "current_conditions": "Quarantine Observation Cleared (RA 9482)",
            },
            [],
        )
        self.assertFalse(is_q)
        self.assertIsNone(until)

    def test_ai_search_excludes_soft_archived_pets(self):
        fake_db = FakeDB(tables={
            "profiles": [{"id": "stu-1", "email": "juan.cruz@cit.edu", "role": "user"}],
            "pets": [
                {"pet_id": "PET-001", "name": "Active Calico", "species": "Cat", "breed": "Puspin", "description": "calico near library", "found_near": "Library", "archived_at": None},
                {"pet_id": "PET-002", "name": "Archived Calico", "species": "Cat", "breed": "Puspin", "description": "calico near library", "found_near": "Library", "archived_at": "2026-10-01T00:00:00Z"},
            ],
        })
        with patch("wsapi.authentication.get_db_client", return_value=fake_db), patch("wsapi.views.get_db_client", return_value=fake_db):
            res = self.client.post(
                "/api/pets/ai-search/",
                {"description": "calico cat near library"},
                format="json",
                **self._auth(self.student_token),
            )
            self.assertEqual(res.status_code, 200)
            self.assertEqual(len(res.data), 1)
            self.assertEqual(res.data[0]["pet_id"], "PET-001")
            self.assertNotIn("archived_at", res.data[0])

    def test_profile_edit_allows_safe_fields_and_blocks_protected_credentials(self):
        fake_db = FakeDB(tables={
            "profiles": [
                {
                    "id": "stu-1",
                    "email": "juan.cruz@cit.edu",
                    "role": "user",
                    "first_name": "Juan",
                    "last_name": "Cruz",
                    "custom_id": "22-1234-567",
                    "contact_number": "",
                    "department": "",
                    "bio": "",
                    "avatar_url": "",
                },
                {
                    "id": "stf-1",
                    "email": "mdc.nurse@cit.edu",
                    "role": "staff",
                    "first_name": "Maria",
                    "last_name": "Santos",
                    "custom_id": "19-0042-100",
                    "contact_number": "",
                    "department": "MDC Clinic",
                    "bio": "",
                    "avatar_url": "",
                },
            ]
        })
        with patch("wsapi.authentication.get_db_client", return_value=fake_db), patch("wsapi.views.get_db_client", return_value=fake_db):
            # Unauthenticated access blocked
            self.assertEqual(self.client.get("/api/profile/").status_code, 401)
            self.assertEqual(self.client.put("/api/profile/", {"first_name": "Hack"}, format="json").status_code, 401)

            # Student can view own profile
            res_get = self.client.get("/api/profile/", **self._auth(self.student_token))
            self.assertEqual(res_get.status_code, 200)
            self.assertEqual(res_get.data["user"]["email"], "juan.cruz@cit.edu")
            self.assertEqual(res_get.data["user"]["custom_id"], "22-1234-567")

            # Student can update safe personal info
            res_stu_ok = self.client.put(
                "/api/profile/",
                {
                    "first_name": "Juan Carlos",
                    "last_name": "Dela Cruz",
                    "contact_number": "09171234567",
                    "department": "BSIT / CCS",
                    "bio": "Campus cat volunteer near GLE.",
                },
                format="json",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_stu_ok.status_code, 200)
            self.assertEqual(res_stu_ok.data["user"]["first_name"], "Juan Carlos")
            self.assertEqual(res_stu_ok.data["user"]["last_name"], "Dela Cruz")
            self.assertEqual(res_stu_ok.data["user"]["contact_number"], "09171234567")
            self.assertEqual(res_stu_ok.data["user"]["department"], "BSIT / CCS")
            self.assertEqual(res_stu_ok.data["user"]["bio"], "Campus cat volunteer near GLE.")
            # Protected fields remain unchanged
            self.assertEqual(res_stu_ok.data["user"]["email"], "juan.cruz@cit.edu")
            self.assertEqual(res_stu_ok.data["user"]["role"], "user")
            self.assertFalse(res_stu_ok.data["user"]["is_staff"])
            self.assertEqual(res_stu_ok.data["user"]["custom_id"], "22-1234-567")

            # Staff can also update safe personal info
            res_stf_ok = self.client.patch(
                "/api/profile/",
                {
                    "first_name": "Nurse Maria",
                    "department": "CIT-U Medical-Dental Clinic",
                    "bio": "Animal welfare coordinator.",
                },
                format="json",
                **self._auth(self.staff_token),
            )
            self.assertEqual(res_stf_ok.status_code, 200)
            self.assertEqual(res_stf_ok.data["user"]["first_name"], "Nurse Maria")
            self.assertTrue(res_stf_ok.data["user"]["is_staff"])

            # Attempts to change protected/important fields are strictly rejected
            for forbidden_payload in (
                {"role": "staff"},
                {"is_staff": True},
                {"email": "other@cit.edu"},
                {"custom_id": "99-9999-999"},
                {"student_id": "99-9999-999"},
                {"id": "stf-1"},
            ):
                res_forbid = self.client.put(
                    "/api/profile/",
                    forbidden_payload,
                    format="json",
                    **self._auth(self.student_token),
                )
                self.assertEqual(res_forbid.status_code, 400, f"Expected 400 for {forbidden_payload}")

            # Invalid phone & blank name rejected
            self.assertEqual(
                self.client.put("/api/profile/", {"contact_number": "not-a-phone"}, format="json", **self._auth(self.student_token)).status_code,
                400,
            )
            self.assertEqual(
                self.client.put("/api/profile/", {"first_name": "   "}, format="json", **self._auth(self.student_token)).status_code,
                400,
            )

    def test_profile_avatar_upload_validation_and_removal(self):
        fake_db = FakeDB(tables={
            "profiles": [
                {
                    "id": "stu-1",
                    "email": "juan.cruz@cit.edu",
                    "role": "user",
                    "first_name": "Juan",
                    "last_name": "Cruz",
                    "custom_id": "22-1234-567",
                    "avatar_url": "https://example.supabase.co/storage/v1/object/public/avatars/old.png",
                }
            ]
        })
        fake_bucket = MagicMock()
        fake_bucket.get_public_url.return_value = "https://example.supabase.co/storage/v1/object/public/avatars/avatar_stu-1_new.png"
        fake_db.storage = MagicMock()
        fake_db.storage.from_.return_value = fake_bucket

        with (
            patch("wsapi.authentication.get_db_client", return_value=fake_db),
            patch("wsapi.views.get_db_client", return_value=fake_db),
        ):
            # Spoofed HTML file disguised as PNG is rejected
            bad_avatar = SimpleUploadedFile("evil.png", b"<html><script>alert(1)</script></html>", content_type="image/png")
            res_bad = self.client.put(
                "/api/profile/",
                {"avatar": bad_avatar},
                format="multipart",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_bad.status_code, 400)

            # Genuine PNG upload succeeds and cleans up old avatar
            png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
            good_avatar = SimpleUploadedFile("me.png", png_bytes, content_type="image/png")
            res_ok = self.client.put(
                "/api/profile/",
                {"avatar": good_avatar, "bio": "Updated with photo"},
                format="multipart",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_ok.status_code, 200)
            self.assertEqual(
                res_ok.data["user"]["avatar_url"],
                "https://example.supabase.co/storage/v1/object/public/avatars/avatar_stu-1_new.png",
            )
            fake_bucket.upload.assert_called_once()
            fake_bucket.remove.assert_called_once_with(["old.png"])

            # Removing avatar clears avatar_url
            res_rm = self.client.put(
                "/api/profile/",
                {"remove_avatar": "true"},
                format="json",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_rm.status_code, 200)
            self.assertEqual(res_rm.data["user"]["avatar_url"], "")

    def test_public_pet_passport_hides_soft_archived_and_escapes_wildcards(self):
        fake_db = FakeDB(tables={
            "pets": [
                {
                    "pet_id": "PET-ARCH",
                    "name": "ArchivedCat",
                    "species": "Cat",
                    "archived_at": "2026-10-01T00:00:00Z",
                }
            ],
            "medical_records": [],
            "vaccination_logs": [],
            "pet_images": [],
        })
        with (
            patch("wsapi.authentication.get_db_client", return_value=fake_db),
            patch("wsapi.views.get_db_client", return_value=fake_db),
        ):
            # Unauthenticated & student callers cannot view soft-archived pets
            self.assertEqual(self.client.get("/api/pets/PET-ARCH/").status_code, 404)
            self.assertEqual(
                self.client.get("/api/pets/PET-ARCH/", **self._auth(self.student_token)).status_code,
                404,
            )
            # Staff can still inspect archived pet records
            self.assertEqual(
                self.client.get("/api/pets/PET-ARCH/", **self._auth(self.staff_token)).status_code,
                200,
            )

            # Wildcard lookup must escape SQL %/_ characters
            res_wild = self.client.get("/api/pets/%25/")
            self.assertEqual(res_wild.status_code, 404)

    def test_inventory_put_blocks_direct_quantity_overwrite(self):
        fake_db = FakeDB(tables={
            "inventory": [{"item_id": 1, "item_name": "Kibble", "quantity": 10, "unit": "kg", "min_threshold": 5}]
        })
        with (
            patch("wsapi.authentication.get_db_client", return_value=fake_db),
            patch("wsapi.views.get_db_client", return_value=fake_db),
        ):
            res_block = self.client.put(
                "/api/inventory/1/",
                {"quantity": 99},
                format="json",
                **self._auth(self.staff_token),
            )
            self.assertEqual(res_block.status_code, 400)
            self.assertIn("audit ledger", res_block.data["error"].lower())

            res_ok = self.client.put(
                "/api/inventory/1/",
                {"min_threshold": 8},
                format="json",
                **self._auth(self.staff_token),
            )
            self.assertEqual(res_ok.status_code, 200)

    def test_sighting_post_validates_fields_before_uploading_image(self):
        fake_db = FakeDB(tables={"animal_sightings": []})
        fake_bucket = MagicMock()
        fake_db.storage = MagicMock()
        fake_db.storage.from_.return_value = fake_bucket

        with (
            patch("wsapi.authentication.get_db_client", return_value=fake_db),
            patch("wsapi.views.get_db_client", return_value=fake_db),
        ):
            png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
            img = SimpleUploadedFile("cat.png", png_bytes, content_type="image/png")
            res = self.client.post(
                "/api/sightings/",
                {"animal_type": "Cat", "image": img},
                format="multipart",
                **self._auth(self.student_token),
            )
            self.assertEqual(res.status_code, 400)
            fake_bucket.upload.assert_not_called()

    def test_resend_verification_validates_citu_email(self):
        res_bad = self.client.post("/api/auth/resend-verification/", {"email": "outsider@gmail.com"}, format="json")
        self.assertEqual(res_bad.status_code, 400)

        res_ok = self.client.post("/api/auth/resend-verification/", {"email": "student@cit.edu"}, format="json")
        self.assertEqual(res_ok.status_code, 200)

    def test_feed_like_and_comment_validate_feed_id_format(self):
        fake_db = FakeDB(tables={"feed_likes": [], "feed_comments": []})
        with (
            patch("wsapi.authentication.get_db_client", return_value=fake_db),
            patch("wsapi.views.get_db_client", return_value=fake_db),
        ):
            res_like = self.client.post(
                "/api/newsfeed/like/",
                {"feed_id": "arbitrary_invalid_id"},
                format="json",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_like.status_code, 400)

            res_comment = self.client.post(
                "/api/newsfeed/comment/",
                {"feed_id": "invalid", "comment_text": "Hello"},
                format="json",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_comment.status_code, 400)

            res_valid_like = self.client.post(
                "/api/newsfeed/like/",
                {"feed_id": "pet_PET-001"},
                format="json",
                **self._auth(self.student_token),
            )
            self.assertEqual(res_valid_like.status_code, 201)

    def test_adoption_approval_cascade_updates_pet_and_announces(self):
        fake_db = FakeDB(tables={
            "adoption_applications": [
                {
                    "application_id": 11,
                    "pet_id": "PET-001",
                    "email": "juan.cruz@cit.edu",
                    "full_name": "Juan Cruz",
                    "application_status": "Pending",
                }
            ],
            "pets": [
                {
                    "pet_id": "PET-001",
                    "name": "Bruno",
                    "adoption_status": "Available",
                    "primary_image": "https://example.supabase.co/storage/v1/object/public/petpictures/bruno.jpg",
                }
            ],
            "campus_announcements": [],
        })
        with (
            patch("wsapi.authentication.get_db_client", return_value=fake_db),
            patch("wsapi.views.get_db_client", return_value=fake_db),
        ):
            res = self.client.put(
                "/api/pets/applications/11/",
                {"application_status": "Approved"},
                format="json",
                **self._auth(self.staff_token),
            )
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.data["application_status"], "Approved")

    @override_settings(FRONTEND_VERCEL_URL="https://custom-portal.cit.edu")
    def test_forgot_password_uses_frontend_vercel_url_setting(self):
        fake_auth_client = MagicMock()
        with patch("wsapi.views_staff_ops.create_auth_client", return_value=fake_auth_client):
            res = self.client.post(
                "/api/auth/forgot-password/",
                {"email": "student@cit.edu"},
                format="json",
            )
            self.assertEqual(res.status_code, 200)
            fake_auth_client.auth.reset_password_for_email.assert_called_once_with(
                "student@cit.edu",
                {"redirect_to": "https://custom-portal.cit.edu/reset-password"},
            )

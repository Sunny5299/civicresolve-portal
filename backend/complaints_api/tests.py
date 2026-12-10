from datetime import timedelta
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase
from .models import Category, Complaint, Department, SubCategory

User = get_user_model()


class ComplaintPortalTests(APITestCase):
    def setUp(self):
        self.dept = Department.objects.create(name="Municipal Works", sla_hours=24)
        self.cat_roads = Category.objects.create(name="Roads & Drainage", department=self.dept)
        self.cat_water = Category.objects.create(name="Water Supply", department=self.dept)
        self.sub_pothole = SubCategory.objects.create(category=self.cat_roads, name="Pothole")
        self.sub_leak = SubCategory.objects.create(category=self.cat_water, name="Pipe Leak")

        self.citizen = User.objects.create_user(
            username="citizen1",
            email="citizen1@example.com",
            password="StrongPassword123!",
            role=User.Role.CITIZEN,
            is_verified=True,
        )
        self.officer = User.objects.create_user(
            username="officer1",
            email="officer1@civicresolve.gov",
            password="StrongPassword123!",
            role=User.Role.CASE_OFFICER,
            is_verified=True,
        )

    def test_user_registration_and_jwt_login(self):
        reg_res = self.client.post(
            reverse("register"),
            {
                "username": "newuser",
                "email": "newuser@example.com",
                "phone": "9876543210",
                "password": "StrongPassword123!",
                "first_name": "Neha",
                "last_name": "Singh",
            },
            format="json",
        )
        self.assertEqual(reg_res.status_code, status.HTTP_201_CREATED)

        login_res = self.client.post(
            reverse("token_obtain_pair"),
            {"username": "newuser", "password": "StrongPassword123!"},
            format="json",
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        self.assertIn("access", login_res.data)

    def test_guest_can_submit_complaint_and_get_ticket_id(self):
        url = reverse("complaint-list")
        payload = {
            "guest_name": "Rohan Kumar",
            "guest_contact": "rohan@example.com",
            "category": self.cat_roads.id,
            "sub_category": self.sub_pothole.id,
            "title": "Deep pothole near main chowk",
            "description": "Causes two-wheeler skids during rain.",
            "location": "Main Chowk, Ward 12",
        }
        res = self.client.post(url, payload, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res.data["ticket_id"].startswith("CMP-"))
        self.assertEqual(res.data["status"], Complaint.Status.SUBMITTED)

    def test_mismatched_subcategory_is_rejected(self):
        url = reverse("complaint-list")
        payload = {
            "category": self.cat_roads.id,
            "sub_category": self.sub_leak.id,
            "title": "Invalid pairing",
            "description": "Testing cascading validation",
            "location": "Sector 4",
        }
        self.client.force_authenticate(user=self.citizen)
        res = self.client.post(url, payload, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_category_filter_returns_matching_complaints(self):
        Complaint.objects.create(
            user=self.citizen,
            category=self.cat_roads,
            sub_category=self.sub_pothole,
            title="Road issue",
            description="Desc",
            location="Loc A",
        )
        Complaint.objects.create(
            user=self.citizen,
            category=self.cat_water,
            sub_category=self.sub_leak,
            title="Water issue",
            description="Desc",
            location="Loc B",
        )
        self.client.force_authenticate(user=self.citizen)
        url = f"{reverse('complaint-list')}?category={self.cat_roads.id}"
        res = self.client.get(url)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]["title"], "Road issue")

    def test_citizen_cannot_update_status_but_case_officer_can(self):
        complaint = Complaint.objects.create(
            user=self.citizen,
            category=self.cat_roads,
            sub_category=self.sub_pothole,
            title="Streetlight out",
            description="Dark junction",
            location="Junction 9",
        )
        url = reverse("complaint-update-status", kwargs={"pk": complaint.pk})

        self.client.force_authenticate(user=self.citizen)
        forbidden_res = self.client.post(url, {"status": Complaint.Status.IN_PROGRESS}, format="json")
        self.assertEqual(forbidden_res.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.officer)
        allowed_res = self.client.post(
            url,
            {"status": Complaint.Status.IN_PROGRESS, "comment": "Crew dispatched", "is_internal": True},
            format="json",
        )
        self.assertEqual(allowed_res.status_code, status.HTTP_200_OK)
        self.assertEqual(allowed_res.data["status"], Complaint.Status.IN_PROGRESS)

    def test_attachment_rejects_disallowed_file_extension(self):
        complaint = Complaint.objects.create(
            user=self.citizen,
            category=self.cat_roads,
            sub_category=self.sub_pothole,
            title="Upload check",
            description="Testing file extension guard",
            location="Ward 2",
        )
        url = reverse("attachment-upload", kwargs={"ticket_id": complaint.ticket_id})
        bad_file = SimpleUploadedFile("malware.exe", b"MZ...", content_type="application/octet-stream")
        res = self.client.post(url, {"file": bad_file}, format="multipart")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_feedback_rating_and_seven_day_reopen_window(self):
        complaint = Complaint.objects.create(
            user=self.citizen,
            category=self.cat_roads,
            sub_category=self.sub_pothole,
            title="Drainage blockage",
            description="Waterlogging",
            location="Lane 5",
            status=Complaint.Status.RESOLVED,
            resolved_at=timezone.now(),
        )
        self.client.force_authenticate(user=self.citizen)
        fb_res = self.client.post(
            reverse("complaint-feedback", kwargs={"pk": complaint.pk}),
            {"rating": 5, "feedback_comment": "Prompt resolution!"},
            format="json",
        )
        self.assertEqual(fb_res.status_code, status.HTTP_200_OK)
        self.assertEqual(fb_res.data["rating"], 5)

        complaint.status = Complaint.Status.CLOSED
        complaint.closed_at = timezone.now() - timedelta(days=2)
        complaint.save()
        reopen_url = reverse("complaint-reopen", kwargs={"pk": complaint.pk})
        ok_res = self.client.post(reopen_url, {"reason": "Still blocked"}, format="json")
        self.assertEqual(ok_res.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_res.data["status"], Complaint.Status.IN_PROGRESS)

        complaint.status = Complaint.Status.CLOSED
        complaint.closed_at = timezone.now() - timedelta(days=10)
        complaint.save()
        expired_res = self.client.post(reopen_url, {"reason": "Too late"}, format="json")
        self.assertEqual(expired_res.status_code, status.HTTP_400_BAD_REQUEST)

import uuid
from datetime import timedelta
from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone


class User(AbstractUser):
    class Role(models.TextChoices):
        CITIZEN = "CITIZEN", "Citizen"
        SUPPORT_AGENT = "SUPPORT_AGENT", "Support Agent"
        CASE_OFFICER = "CASE_OFFICER", "Case Officer"
        DEPT_HEAD = "DEPT_HEAD", "Department Head"
        SUPER_ADMIN = "SUPER_ADMIN", "Super Admin"

    registration_id = models.CharField(max_length=32, unique=True, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    dob = models.DateField(null=True, blank=True)
    address = models.TextField(blank=True)
    father_name = models.CharField(max_length=150, blank=True)
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.CITIZEN)
    is_verified = models.BooleanField(default=False)

    def save(self, *args, **kwargs):
        if not self.registration_id:
            self.registration_id = f"REG-{timezone.now().year}-{uuid.uuid4().hex[:6].upper()}"
        super().save(*args, **kwargs)


class Department(models.Model):
    name = models.CharField(max_length=120, unique=True)
    sla_hours = models.PositiveIntegerField(default=48)

    def __str__(self):
        return self.name


class Category(models.Model):
    name = models.CharField(max_length=100, unique=True)
    department = models.ForeignKey(Department, on_delete=models.PROTECT, related_name="categories")

    def __str__(self):
        return self.name


class SubCategory(models.Model):
    category = models.ForeignKey(Category, on_delete=models.CASCADE, related_name="subcategories")
    name = models.CharField(max_length=120)

    class Meta:
        unique_together = ("category", "name")

    def __str__(self):
        return f"{self.category.name} -> {self.name}"


class Complaint(models.Model):
    class Status(models.TextChoices):
        SUBMITTED = "SUBMITTED", "Submitted"
        UNDER_REVIEW = "UNDER_REVIEW", "Under Review"
        ASSIGNED = "ASSIGNED", "Assigned"
        IN_PROGRESS = "IN_PROGRESS", "In Progress"
        RESOLVED = "RESOLVED", "Resolved"
        CLOSED = "CLOSED", "Closed"

    class Priority(models.TextChoices):
        LOW = "LOW", "Low"
        MEDIUM = "MEDIUM", "Medium"
        HIGH = "HIGH", "High"
        CRITICAL = "CRITICAL", "Critical"

    ticket_id = models.CharField(max_length=24, unique=True, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="complaints",
    )
    guest_name = models.CharField(max_length=120, blank=True)
    guest_contact = models.CharField(max_length=120, blank=True)
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="complaints")
    sub_category = models.ForeignKey(SubCategory, on_delete=models.PROTECT, related_name="complaints")
    assigned_officer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_complaints",
    )
    title = models.CharField(max_length=200)
    description = models.TextField()
    location = models.CharField(max_length=255)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    incident_at = models.DateTimeField(default=timezone.now)
    priority = models.CharField(max_length=12, choices=Priority.choices, default=Priority.MEDIUM)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.SUBMITTED)
    rating = models.PositiveSmallIntegerField(null=True, blank=True)
    feedback_comment = models.TextField(blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    sla_due_at = models.DateTimeField(editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        if not self.ticket_id:
            year = timezone.now().year
            rand_num = uuid.uuid4().int % 90000 + 10000
            self.ticket_id = f"CMP-{year}-{rand_num}"
        if not self.sla_due_at:
            sla_hours = self.category.department.sla_hours if self.category_id else 48
            self.sla_due_at = timezone.now() + timedelta(hours=sla_hours)
        super().save(*args, **kwargs)

    @property
    def can_reopen(self):
        if self.status != self.Status.CLOSED or not self.closed_at:
            return False
        return timezone.now() <= self.closed_at + timedelta(days=7)

    @property
    def is_sla_breached(self):
        if self.status in (self.Status.RESOLVED, self.Status.CLOSED):
            return False
        return timezone.now() > self.sla_due_at


class Attachment(models.Model):
    ALLOWED_EXTENSIONS = {"jpg", "jpeg", "png", "pdf", "mp4", "mp3"}
    MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024  # 25 MB

    complaint = models.ForeignKey(Complaint, on_delete=models.CASCADE, related_name="attachments")
    file = models.FileField(upload_to="complaint_evidence/%Y/%m/")
    file_type = models.CharField(max_length=32)
    file_size = models.PositiveIntegerField(default=0)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    uploaded_at = models.DateTimeField(auto_now_add=True)


class TicketLog(models.Model):
    complaint = models.ForeignKey(Complaint, on_delete=models.CASCADE, related_name="logs")
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    action_type = models.CharField(max_length=60)
    comment = models.TextField(blank=True)
    is_internal = models.BooleanField(default=False)
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-timestamp"]

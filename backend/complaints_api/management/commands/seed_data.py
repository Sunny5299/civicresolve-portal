from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from complaints_api.models import Category, Department, SubCategory

User = get_user_model()

SEED_CATALOG = {
    "Roads & Infrastructure": (48, ["Pothole / Broken Road", "Streetlight Outage", "Damaged Footpath", "Open Manhole"]),
    "Water Supply & Drainage": (24, ["No Water Supply", "Contaminated Water", "Pipeline Leakage", "Blocked Storm Drain"]),
    "Sanitation & Waste": (24, ["Uncollected Garbage", "Overflowing Public Bin", "Illegal Dumping", "Public Toilet Maintenance"]),
    "Electricity & Power": (12, ["Frequent Power Outage", "Transformer Sparking", "Exposed Live Wire", "Billing Discrepancy"]),
    "Public Safety & Traffic": (36, ["Broken Traffic Signal", "Illegal Parking Obstruction", "Noise Pollution", "Stray Animal Hazard"]),
}


class Command(BaseCommand):
    help = "Seeds initial departments, cascading categories, and demo staff/citizen accounts."

    def handle(self, *args, **options):
        for cat_name, (sla_hours, subs) in SEED_CATALOG.items():
            dept, _ = Department.objects.get_or_create(
                name=f"{cat_name} Department", defaults={"sla_hours": sla_hours}
            )
            cat, _ = Category.objects.get_or_create(name=cat_name, defaults={"department": dept})
            for sub_name in subs:
                SubCategory.objects.get_or_create(category=cat, name=sub_name)

        if not User.objects.filter(username="admin").exists():
            User.objects.create_superuser(
                username="admin",
                email="admin@civicresolve.gov",
                password="AdminPassword123!",
                role=User.Role.SUPER_ADMIN,
                is_verified=True,
            )
        if not User.objects.filter(username="officer1").exists():
            User.objects.create_user(
                username="officer1",
                email="officer1@civicresolve.gov",
                password="OfficerPassword123!",
                first_name="Aarav",
                last_name="Verma",
                role=User.Role.CASE_OFFICER,
                is_verified=True,
            )
        if not User.objects.filter(username="citizen1").exists():
            User.objects.create_user(
                username="citizen1",
                email="citizen1@example.com",
                phone="+91-9876543210",
                password="CitizenPassword123!",
                first_name="Priya",
                last_name="Sharma",
                role=User.Role.CITIZEN,
                is_verified=True,
            )
        self.stdout.write(self.style.SUCCESS("CivicResolve seed data ready."))

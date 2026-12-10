from django.contrib.auth import get_user_model
from django.db.models import Count
from django.utils import timezone
from rest_framework import generics, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Attachment, Category, Complaint
from .mongo_logger import fetch_mongo_audit_events
from .permissions import IsStaffOperator
from .serializers import (
    AttachmentSerializer,
    CategorySerializer,
    ComplaintSerializer,
    RegisterSerializer,
    TicketLogSerializer,
    UserProfileSerializer,
)
from .services import record_ticket_log, transition_complaint_status

User = get_user_model()


class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]


class ProfileView(generics.RetrieveUpdateAPIView):
    serializer_class = UserProfileSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user


class ChangePasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        old_password = request.data.get("old_password", "")
        new_password = request.data.get("new_password", "")
        if not request.user.check_password(old_password):
            return Response({"detail": "Current password is incorrect."}, status=status.HTTP_400_BAD_REQUEST)
        if len(new_password) < 8:
            return Response({"detail": "New password must be at least 8 characters."}, status=status.HTTP_400_BAD_REQUEST)
        request.user.set_password(new_password)
        request.user.save()
        return Response({"detail": "Password updated successfully."})


class CategoryListView(generics.ListAPIView):
    queryset = Category.objects.prefetch_related("subcategories", "department").all()
    serializer_class = CategorySerializer
    permission_classes = [permissions.AllowAny]


class ComplaintViewSet(viewsets.ModelViewSet):
    serializer_class = ComplaintSerializer

    def get_permissions(self):
        if self.action in {"create", "retrieve", "track", "feedback", "reopen"}:
            return [permissions.AllowAny()]
        if self.action in {"update_status", "add_note", "analytics", "audit_logs"}:
            return [IsStaffOperator()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        qs = Complaint.objects.select_related(
            "category", "category__department", "sub_category", "user", "assigned_officer"
        ).prefetch_related("attachments", "logs")

        category_id = self.request.query_params.get("category")
        ticket_code = self.request.query_params.get("ticket_id")
        if category_id:
            qs = qs.filter(category_id=category_id)
        if ticket_code:
            qs = qs.filter(ticket_id__iexact=ticket_code)

        user = self.request.user
        if user.is_authenticated and (user.is_staff or user.role != User.Role.CITIZEN):
            return qs.order_by("-created_at")
        if user.is_authenticated:
            return qs.filter(user=user).order_by("-created_at")
        if ticket_code:
            return qs.order_by("-created_at")
        return qs.none()

    def perform_create(self, serializer):
        user = self.request.user if self.request.user.is_authenticated else None
        complaint = serializer.save(user=user)
        record_ticket_log(
            complaint=complaint,
            actor=user,
            action_type="COMPLAINT_SUBMITTED",
            comment=f"Ticket {complaint.ticket_id} routed to {complaint.category.department.name}.",
            is_internal=False,
        )

    @action(detail=False, methods=["get"], url_path="track/(?P<ticket_id>[^/.]+)")
    def track(self, request, ticket_id=None):
        complaint = generics.get_object_or_404(Complaint, ticket_id__iexact=ticket_id)
        return Response(self.get_serializer(complaint).data)

    @action(detail=True, methods=["post"])
    def feedback(self, request, pk=None):
        complaint = self.get_object()
        if complaint.status not in {Complaint.Status.RESOLVED, Complaint.Status.CLOSED}:
            return Response(
                {"detail": "Feedback can only be submitted once the ticket is resolved or closed."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        rating = request.data.get("rating")
        comment = request.data.get("feedback_comment", "")
        if not isinstance(rating, int) or not (1 <= rating <= 5):
            return Response({"detail": "Rating must be an integer between 1 and 5."}, status=status.HTTP_400_BAD_REQUEST)

        complaint.rating = rating
        complaint.feedback_comment = comment
        complaint.save()
        record_ticket_log(complaint, request.user, "FEEDBACK_SUBMITTED", f"Rating: {rating}/5. {comment}")
        return Response(self.get_serializer(complaint).data)

    @action(detail=True, methods=["post"])
    def reopen(self, request, pk=None):
        complaint = self.get_object()
        if not complaint.can_reopen:
            return Response(
                {"detail": "Ticket can only be reopened within 7 days of closure."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        reason = request.data.get("reason", "Issue reopened by user within 7-day window.")
        transition_complaint_status(complaint, Complaint.Status.IN_PROGRESS, request.user, reason)
        return Response(self.get_serializer(complaint).data)

    @action(detail=True, methods=["post"], url_path="status")
    def update_status(self, request, pk=None):
        complaint = self.get_object()
        new_status = request.data.get("status")
        comment = request.data.get("comment", "")
        is_internal = bool(request.data.get("is_internal", False))
        if new_status not in Complaint.Status.values:
            return Response({"detail": "Invalid status value."}, status=status.HTTP_400_BAD_REQUEST)
        transition_complaint_status(complaint, new_status, request.user, comment, is_internal=is_internal)
        return Response(self.get_serializer(complaint).data)

    @action(detail=True, methods=["post"], url_path="notes")
    def add_note(self, request, pk=None):
        complaint = self.get_object()
        comment = request.data.get("comment", "").strip()
        is_internal = bool(request.data.get("is_internal", True))
        if not comment:
            return Response({"detail": "Comment cannot be empty."}, status=status.HTTP_400_BAD_REQUEST)
        log = record_ticket_log(
            complaint=complaint,
            actor=request.user,
            action_type="INTERNAL_NOTE" if is_internal else "PUBLIC_REPLY",
            comment=comment,
            is_internal=is_internal,
        )
        return Response(TicketLogSerializer(log).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["get"])
    def analytics(self, request):
        total = Complaint.objects.count()
        resolved = Complaint.objects.filter(status=Complaint.Status.RESOLVED).count()
        closed = Complaint.objects.filter(status=Complaint.Status.CLOSED).count()
        open_count = total - resolved - closed
        breached = sum(
            1
            for c in Complaint.objects.exclude(status__in=[Complaint.Status.RESOLVED, Complaint.Status.CLOSED])
            if c.is_sla_breached
        )
        by_category = list(
            Complaint.objects.values("category__id", "category__name")
            .annotate(count=Count("id"))
            .order_by("-count")
        )
        return Response({
            "total": total,
            "open": open_count,
            "resolved": resolved,
            "closed": closed,
            "sla_breached": breached,
            "by_category": by_category,
            "generated_at": timezone.now(),
        })

    @action(detail=False, methods=["get"], url_path="audit-logs")
    def audit_logs(self, request):
        ticket_id = request.query_params.get("ticket_id")
        return Response({"results": fetch_mongo_audit_events(ticket_id=ticket_id)})


class AttachmentUploadView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request, ticket_id):
        complaint = generics.get_object_or_404(Complaint, ticket_id__iexact=ticket_id)
        uploaded_file = request.FILES.get("file")
        if not uploaded_file:
            return Response({"detail": "No file provided."}, status=status.HTTP_400_BAD_REQUEST)

        ext = uploaded_file.name.rsplit(".", 1)[-1].lower() if "." in uploaded_file.name else ""
        if ext not in Attachment.ALLOWED_EXTENSIONS:
            return Response({"detail": "Unsupported file type."}, status=status.HTTP_400_BAD_REQUEST)
        if uploaded_file.size > Attachment.MAX_FILE_SIZE_BYTES:
            return Response({"detail": "File exceeds 25 MB limit."}, status=status.HTTP_400_BAD_REQUEST)

        actor = request.user if request.user.is_authenticated else None
        attachment = Attachment.objects.create(
            complaint=complaint,
            file=uploaded_file,
            file_type=ext,
            file_size=uploaded_file.size,
            uploaded_by=actor,
        )
        record_ticket_log(complaint, actor, "EVIDENCE_UPLOADED", f"Attached {uploaded_file.name} ({ext.upper()})")
        return Response(AttachmentSerializer(attachment).data, status=status.HTTP_201_CREATED)

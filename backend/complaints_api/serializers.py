from django.contrib.auth import get_user_model
from rest_framework import serializers
from .models import Attachment, Category, Complaint, SubCategory, TicketLog

User = get_user_model()


class UserProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "registration_id",
            "first_name",
            "last_name",
            "email",
            "phone",
            "dob",
            "address",
            "father_name",
            "role",
            "is_verified",
        ]
        read_only_fields = ["id", "registration_id", "role", "is_verified"]


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = ["username", "email", "phone", "password", "first_name", "last_name", "address", "father_name"]

    def create(self, validated_data):
        return User.objects.create_user(**validated_data, role=User.Role.CITIZEN, is_verified=True)


class SubCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = SubCategory
        fields = ["id", "name", "category"]


class CategorySerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True)
    sla_hours = serializers.IntegerField(source="department.sla_hours", read_only=True)
    subcategories = SubCategorySerializer(many=True, read_only=True)

    class Meta:
        model = Category
        fields = ["id", "name", "department", "department_name", "sla_hours", "subcategories"]


class AttachmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Attachment
        fields = ["id", "file", "file_type", "file_size", "uploaded_at"]
        read_only_fields = ["id", "file_type", "file_size", "uploaded_at"]


class TicketLogSerializer(serializers.ModelSerializer):
    actor_name = serializers.SerializerMethodField()

    class Meta:
        model = TicketLog
        fields = ["id", "action_type", "comment", "is_internal", "actor_name", "timestamp"]

    def get_actor_name(self, obj):
        if obj.actor:
            return obj.actor.get_full_name() or obj.actor.username
        return "System / Guest"


class ComplaintSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    sub_category_name = serializers.CharField(source="sub_category.name", read_only=True)
    department_name = serializers.CharField(source="category.department.name", read_only=True)
    attachments = AttachmentSerializer(many=True, read_only=True)
    logs = serializers.SerializerMethodField()
    can_reopen = serializers.BooleanField(read_only=True)
    is_sla_breached = serializers.BooleanField(read_only=True)

    class Meta:
        model = Complaint
        fields = [
            "id",
            "ticket_id",
            "user",
            "guest_name",
            "guest_contact",
            "category",
            "category_name",
            "sub_category",
            "sub_category_name",
            "department_name",
            "assigned_officer",
            "title",
            "description",
            "location",
            "latitude",
            "longitude",
            "incident_at",
            "priority",
            "status",
            "rating",
            "feedback_comment",
            "sla_due_at",
            "can_reopen",
            "is_sla_breached",
            "created_at",
            "updated_at",
            "attachments",
            "logs",
        ]
        read_only_fields = [
            "id",
            "ticket_id",
            "user",
            "status",
            "sla_due_at",
            "can_reopen",
            "is_sla_breached",
            "created_at",
            "updated_at",
        ]

    def get_logs(self, obj):
        request = self.context.get("request")
        is_staff = bool(
            request
            and request.user
            and request.user.is_authenticated
            and (request.user.is_staff or request.user.role != User.Role.CITIZEN)
        )
        qs = obj.logs.all() if is_staff else obj.logs.filter(is_internal=False)
        return TicketLogSerializer(qs, many=True).data

    def validate(self, attrs):
        category = attrs.get("category")
        sub_category = attrs.get("sub_category")
        if category and sub_category and sub_category.category_id != category.id:
            raise serializers.ValidationError({"sub_category": "Selected sub-category does not belong to category."})
        return attrs

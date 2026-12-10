from rest_framework.permissions import BasePermission


class IsStaffOperator(BasePermission):
    STAFF_ROLES = {"SUPPORT_AGENT", "CASE_OFFICER", "DEPT_HEAD", "SUPER_ADMIN"}

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and (user.is_staff or user.role in self.STAFF_ROLES))

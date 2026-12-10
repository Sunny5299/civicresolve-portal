from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from .views import (
    AttachmentUploadView,
    CategoryListView,
    ChangePasswordView,
    ComplaintViewSet,
    ProfileView,
    RegisterView,
)

router = DefaultRouter()
router.register("complaints", ComplaintViewSet, basename="complaint")

urlpatterns = [
    path("auth/register/", RegisterView.as_view(), name="register"),
    path("auth/login/", TokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("auth/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("auth/profile/", ProfileView.as_view(), name="profile"),
    path("auth/change-password/", ChangePasswordView.as_view(), name="change-password"),
    path("categories/", CategoryListView.as_view(), name="category-list"),
    path("complaints/<str:ticket_id>/attachments/", AttachmentUploadView.as_view(), name="attachment-upload"),
    path("", include(router.urls)),
]

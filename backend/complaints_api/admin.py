from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import Attachment, Category, Complaint, Department, SubCategory, TicketLog, User

admin.site.register(User, UserAdmin)
admin.site.register(Department)
admin.site.register(Category)
admin.site.register(SubCategory)
admin.site.register(Complaint)
admin.site.register(Attachment)
admin.site.register(TicketLog)

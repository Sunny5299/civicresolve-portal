from django.utils import timezone
from .models import Complaint, TicketLog
from .mongo_logger import write_mongo_audit_event


def record_ticket_log(complaint: Complaint, actor, action_type: str, comment: str = "", is_internal: bool = False):
    authenticated_actor = actor if getattr(actor, "is_authenticated", False) else None
    log = TicketLog.objects.create(
        complaint=complaint,
        actor=authenticated_actor,
        action_type=action_type,
        comment=comment,
        is_internal=is_internal,
    )
    write_mongo_audit_event(
        ticket_id=complaint.ticket_id,
        actor_username=authenticated_actor.username if authenticated_actor else "guest",
        action_type=action_type,
        comment=comment,
        is_internal=is_internal,
    )
    return log


def transition_complaint_status(complaint: Complaint, new_status: str, actor, comment: str = "", is_internal: bool = False):
    old_status = complaint.status
    complaint.status = new_status
    now = timezone.now()
    if new_status == Complaint.Status.RESOLVED:
        complaint.resolved_at = now
    elif new_status == Complaint.Status.CLOSED:
        complaint.closed_at = now
    complaint.save()

    record_ticket_log(
        complaint=complaint,
        actor=actor,
        action_type=f"STATUS_{old_status}_TO_{new_status}",
        comment=comment or f"Status updated from {old_status} to {new_status}",
        is_internal=is_internal,
    )
    return complaint

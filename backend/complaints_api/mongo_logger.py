import logging
from django.conf import settings
from django.utils import timezone

logger = logging.getLogger(__name__)

try:
    from pymongo import MongoClient
except ImportError:  # pragma: no cover
    MongoClient = None


def write_mongo_audit_event(ticket_id: str, actor_username: str, action_type: str, comment: str, is_internal: bool):
    """Mirrors immutable audit trail events into MongoDB alongside PostgreSQL."""
    if MongoClient is None or not getattr(settings, "MONGO_URI", ""):
        return False
    try:
        client = MongoClient(settings.MONGO_URI, serverSelectionTimeoutMS=1500)
        db = client[settings.MONGO_DB_NAME]
        db["ticket_audit_logs"].insert_one({
            "ticket_id": ticket_id,
            "actor": actor_username or "anonymous",
            "action_type": action_type,
            "comment": comment,
            "is_internal": is_internal,
            "timestamp": timezone.now().isoformat(),
        })
        client.close()
        return True
    except Exception as exc:
        logger.warning("MongoDB audit mirror skipped: %s", exc)
        return False


def fetch_mongo_audit_events(ticket_id: str = None, limit: int = 50):
    if MongoClient is None or not getattr(settings, "MONGO_URI", ""):
        return []
    try:
        client = MongoClient(settings.MONGO_URI, serverSelectionTimeoutMS=1500)
        db = client[settings.MONGO_DB_NAME]
        query = {"ticket_id": ticket_id} if ticket_id else {}
        docs = list(db["ticket_audit_logs"].find(query, {"_id": 0}).sort("timestamp", -1).limit(limit))
        client.close()
        return docs
    except Exception as exc:
        logger.warning("MongoDB audit fetch failed: %s", exc)
        return []

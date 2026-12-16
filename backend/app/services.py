"""Pipeline: scan -> draft -> approve -> schedule -> send. Every step is audited."""
from datetime import date, datetime, time

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import config, graph
from .milestones import Occasion, occasions_for, years_of_service
from .models import AuditLog, Draft, Rule, Staff, Template, local_now
from .personalize import TemplateError, draft_email, template_text, validate_message


def today() -> date:
    return local_now().date()


def audit(db: Session, draft_id: int | None, actor: str, action: str, detail: str | None = None) -> None:
    db.add(AuditLog(draft_id=draft_id, actor=actor, action=action, detail=detail))


def scan_and_draft(db: Session, today: date, actor: str = "system") -> list[Draft]:
    """Create drafts for upcoming occasions. Safe to run daily: duplicates are skipped."""
    rules = {r.occasion: r for r in db.scalars(select(Rule)) if r.enabled}
    templates = {t.occasion: t for t in db.scalars(select(Template).where(Template.active)) }
    created: list[Draft] = []

    for staff in db.scalars(select(Staff).where(Staff.active, ~Staff.opted_out)):
        horizon = max((r.days_ahead for r in rules.values()), default=0)
        for occ in occasions_for(staff, today, horizon):
            rule = rules.get(occ.kind)
            tmpl = templates.get(occ.kind)
            if not rule or not tmpl or (occ.on - today).days > rule.days_ahead:
                continue
            exists = db.scalar(
                select(Draft.id).where(
                    Draft.staff_id == staff.id, Draft.occasion == occ.kind, Draft.occasion_year == occ.year
                )
            )
            if exists:
                continue
            try:
                subject, body, by = draft_email(tmpl, staff, occ)
            except TemplateError as e:
                # never create a broken draft; leave a trace so HR can fix the template
                audit(db, None, actor, "generation_failed", f"{occ.kind} template {tmpl.id}: {e}")
                continue
            draft = Draft(
                staff_id=staff.id, occasion=occ.kind, occasion_year=occ.year, occasion_date=occ.on,
                subject=subject, body=body, generated_by=by,
                template_text=template_text(tmpl, staff, occ) if by == "llm" else None,
            )
            try:
                # savepoint: a duplicate from a parallel scan must not undo this scan's other drafts
                with db.begin_nested():
                    db.add(draft)
            except IntegrityError:
                continue
            audit(db, draft.id, actor, "generated", f"by={by}")
            created.append(draft)
            if not (rule.requires_approval or occ.kind in config.ALWAYS_REVIEW):
                schedule(db, draft, rule, actor="system:auto")
    db.commit()
    return created


def schedule(db: Session, draft: Draft, rule: Rule, actor: str) -> None:
    draft.status = "scheduled"
    draft.scheduled_for = datetime.combine(draft.occasion_date, time(rule.send_hour))
    audit(db, draft.id, actor, "scheduled", draft.scheduled_for.isoformat())


def approve(db: Session, draft_id: int, actor: str, send_at: datetime | None = None,
            batch: str | None = None) -> Draft:
    """Approve and schedule. send_at overrides the rule's send hour; it may not be in the past."""
    draft = _get_pending(db, draft_id)
    if send_at is not None and send_at < local_now().replace(second=0, microsecond=0):
        raise ValueError("send time is in the past")
    validate_message(draft.subject, draft.body)
    rule = db.scalar(select(Rule).where(Rule.occasion == draft.occasion))
    audit(db, draft.id, actor, "approved", f"batch {batch}" if batch else None)
    schedule(db, draft, rule or Rule(occasion=draft.occasion, send_hour=9), actor)
    if send_at is not None and send_at != draft.scheduled_for:
        draft.scheduled_for = send_at
        audit(db, draft.id, actor, "rescheduled", send_at.isoformat())
    db.commit()
    return draft


def regenerate(db: Session, draft_id: int, actor: str) -> Draft:
    """Re-render a pending draft from the current template (after HR edits the template)."""
    draft = _get_pending(db, draft_id)
    tmpl = db.scalar(select(Template).where(Template.occasion == draft.occasion, Template.active))
    if not tmpl:
        raise ValueError("no active template for this occasion")
    staff = db.get(Staff, draft.staff_id)
    years = None if draft.occasion == "birthday" else years_of_service(staff.joining_date, draft.occasion_date)
    occ = Occasion(draft.occasion, draft.occasion_date, draft.occasion_year, years)
    try:
        draft.subject, draft.body, draft.generated_by = draft_email(tmpl, staff, occ)
    except TemplateError as e:
        raise ValueError(str(e))
    draft.template_text = template_text(tmpl, staff, occ) if draft.generated_by == "llm" else None
    audit(db, draft.id, actor, "regenerated", f"template {tmpl.id} v{tmpl.version}")
    db.commit()
    return draft


def reject(db: Session, draft_id: int, actor: str, reason: str, batch: str | None = None) -> Draft:
    reason = (reason or "").strip()
    if not reason:
        raise ValueError("a reason is required to reject a draft")
    draft = _get_pending(db, draft_id)
    draft.status = "rejected"
    draft.rejection_reason = reason
    audit(db, draft.id, actor, "rejected", f"{reason} (batch {batch})" if batch else reason)
    db.commit()
    return draft


def new_batch_id() -> str:
    return local_now().strftime("B%Y%m%d-%H%M%S-%f")


def bulk_approve(db: Session, ids: list[int], actor: str, confirm_ai: bool = False) -> dict:
    """Approve many drafts at their rule's send hour. One failure never blocks the others."""
    batch, results = new_batch_id(), []
    for draft_id in dict.fromkeys(ids):
        draft = db.get(Draft, draft_id)
        try:
            if draft and draft.generated_by == "llm" and not confirm_ai:
                raise ValueError("AI-assisted draft: open its preview or confirm the AI group first")
            approve(db, draft_id, actor, batch=batch)
            results.append({"id": draft_id, "ok": True})
        except ValueError as e:
            db.rollback()
            results.append({"id": draft_id, "ok": False, "error": str(e)})
    return {"batch": batch, "results": results}


def bulk_reject(db: Session, ids: list[int], actor: str, reason: str) -> dict:
    if not (reason or "").strip():
        raise ValueError("a reason is required to reject drafts")
    batch, results = new_batch_id(), []
    for draft_id in dict.fromkeys(ids):
        try:
            reject(db, draft_id, actor, reason, batch=batch)
            results.append({"id": draft_id, "ok": True})
        except ValueError as e:
            db.rollback()
            results.append({"id": draft_id, "ok": False, "error": str(e)})
    return {"batch": batch, "results": results}


def edit(db: Session, draft_id: int, actor: str, subject: str, body: str) -> Draft:
    draft = _get_pending(db, draft_id)
    validate_message(subject, body)
    draft.subject, draft.body = subject, body
    audit(db, draft.id, actor, "edited")
    db.commit()
    return draft


def cancel(db: Session, draft_id: int, actor: str) -> Draft:
    draft = db.get(Draft, draft_id)
    if not draft or draft.status not in ("pending", "approved", "scheduled"):
        raise ValueError("draft cannot be cancelled")
    draft.status = "cancelled"
    audit(db, draft.id, actor, "cancelled")
    db.commit()
    return draft


def _get_pending(db: Session, draft_id: int) -> Draft:
    draft = db.get(Draft, draft_id)
    if not draft or draft.status != "pending":
        raise ValueError("draft not pending")
    return draft


def dispatch_due(db: Session, now: datetime | None = None) -> int:
    """Send every scheduled draft whose time has come. Returns how many were sent."""
    now = now or local_now()
    sent = 0
    due = db.scalars(select(Draft).where(Draft.status == "scheduled", Draft.scheduled_for <= now)).all()
    for draft in due:
        staff = db.get(Staff, draft.staff_id)
        rule = db.scalar(select(Rule).where(Rule.occasion == draft.occasion))
        cc = [c.strip() for c in rule.cc.split(",")] if rule and rule.cc else None
        if staff.opted_out or not staff.active:
            draft.status = "cancelled"
            audit(db, draft.id, "system", "cancelled", "recipient opted out or inactive")
            continue
        try:
            validate_message(draft.subject, draft.body)  # catches drafts saved before this check
            graph.send_mail(staff.email, draft.subject, draft.body, cc)
            draft.status, draft.sent_at = "sent", now
            audit(db, draft.id, "system", "sent")
            sent += 1
        except Exception as exc:
            draft.status, draft.error = "failed", str(exc)[:500]
            audit(db, draft.id, "system", "failed", str(exc)[:200])
        # commit each one: a crash later in the loop must not cause a resend of mail already gone
        db.commit()
    db.commit()
    return sent

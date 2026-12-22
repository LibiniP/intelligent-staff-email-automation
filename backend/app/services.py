"""Pipeline: scan -> draft -> approve -> schedule -> send. Every step is audited."""
import os
import socket
import uuid
from datetime import date, datetime, time, timedelta
from types import SimpleNamespace

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import config, graph, seed
from .milestones import Occasion, occasions_for, years_of_service
from .models import AuditLog, Draft, Rule, Staff, Template, local_now
from .personalize import (
    TemplateError, ai_polish_allowed, build_context, draft_email, last_ai_note, render, template_text,
    validate_message,
)


class ExpiredError(ValueError):
    """The occasion is too far in the past to send even a belated greeting. The draft is marked expired."""


def today() -> date:
    return local_now().date()


def clock() -> datetime:
    """Local time used by the lateness check at approval. Tests replace it; dispatch takes `now` instead."""
    return local_now()


def audit(db: Session, draft_id: int | None, actor: str, action: str, detail: str | None = None) -> None:
    db.add(AuditLog(draft_id=draft_id, actor=actor, action=action, detail=detail))


def _occasion_of(draft: Draft, staff: Staff) -> Occasion:
    years = None if draft.occasion == "birthday" else years_of_service(staff.joining_date, draft.occasion_date)
    return Occasion(draft.occasion, draft.occasion_date, draft.occasion_year, years)


def due_at(draft: Draft, rule: Rule | None) -> datetime:
    """When the greeting is meant to go out: the occasion day at the rule's send hour."""
    hour = rule.send_hour if rule and rule.send_hour is not None else 9
    return datetime.combine(draft.occasion_date, time(hour))


def grace_hours(rule: Rule | None) -> int:
    return rule.grace_hours if rule and rule.grace_hours else config.DEFAULT_GRACE_HOURS


def lateness(rule: Rule | None, due: datetime, now: datetime) -> tuple[str, float]:
    """('on_time' | 'belated' | 'expired', hours late). The three rows of the WP3 rule table."""
    delay = now - due
    hours = round(delay.total_seconds() / 3600, 1)
    if delay <= timedelta(hours=config.ON_TIME_HOURS):
        return "on_time", hours
    if delay <= timedelta(hours=grace_hours(rule)):
        return "belated", hours
    return "expired", hours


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
                with ai_polish_allowed(rule.ai_polish):
                    subject, body, by = draft_email(tmpl, staff, occ)
                ai_note = last_ai_note()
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
            if ai_note:
                audit(db, draft.id, actor, "ai_checked", ai_note)
            created.append(draft)
            if not (rule.requires_approval or occ.kind in config.ALWAYS_REVIEW or by == "llm"):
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
    # the occasion may already be behind us (approved late, or sent back for re-confirmation)
    state, hours = lateness(rule, due_at(draft, rule), clock())
    if state == "expired":
        draft.status = "expired"
        audit(db, draft.id, actor, "expired", f"{hours} h after the occasion; grace window {grace_hours(rule)} h")
        db.commit()
        raise ExpiredError(f"the occasion passed {hours} h ago, beyond the {grace_hours(rule)} h grace window: expired")
    audit(db, draft.id, actor, "approved", f"batch {batch}" if batch else None)
    schedule(db, draft, rule or Rule(occasion=draft.occasion, send_hour=9), actor)
    if state == "belated":
        # this approval is the human re-confirmation: it goes out now, worded as belated
        draft.belated_ok = True
        draft.scheduled_for = send_at or clock().replace(second=0, microsecond=0)
        audit(db, draft.id, actor, "approved_belated", f"{hours} h after the occasion")
    elif send_at is not None and send_at != draft.scheduled_for:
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
    occ = _occasion_of(draft, staff)
    rule = db.scalar(select(Rule).where(Rule.occasion == draft.occasion))
    try:
        with ai_polish_allowed(bool(rule and rule.ai_polish)):
            draft.subject, draft.body, draft.generated_by = draft_email(tmpl, staff, occ)
    except TemplateError as e:
        raise ValueError(str(e))
    ai_note = last_ai_note()
    draft.template_text = template_text(tmpl, staff, occ) if draft.generated_by == "llm" else None
    audit(db, draft.id, actor, "regenerated", f"template {tmpl.id} v{tmpl.version}")
    if ai_note:
        audit(db, draft.id, actor, "ai_checked", ai_note)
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
    draft = _lock(db, draft_id)
    if not draft or draft.status not in ("pending", "approved", "scheduled"):
        raise ValueError("draft cannot be cancelled")
    draft.status = "cancelled"
    audit(db, draft.id, actor, "cancelled")
    db.commit()
    return draft


def _lock(db: Session, draft_id: int) -> Draft | None:
    """Fresh row, locked until commit (Postgres), so a change can't race a dispatcher."""
    return db.get(Draft, draft_id, with_for_update=True, populate_existing=True)


def _get_pending(db: Session, draft_id: int) -> Draft:
    draft = _lock(db, draft_id)
    if not draft or draft.status != "pending":
        raise ValueError("draft not pending")
    return draft


def retry(db: Session, draft_id: int, actor: str) -> Draft:
    """Put a failed email back in the queue. Only a person does this, never the system."""
    draft = _lock(db, draft_id)
    if not draft or draft.status != "failed":
        raise ValueError("only a failed email can be retried")
    draft.status, draft.error = "scheduled", None
    draft.claimed_at = draft.claimed_by = None
    audit(db, draft.id, actor, "retried")
    db.commit()
    return draft


STALE_AFTER = timedelta(minutes=15)
INTERRUPTED = "Sending was interrupted. The email may already be delivered: check the sender's Sent Items."


def recover_stale(db: Session) -> None:
    """A row stuck in `sending` may or may not have gone out, so flag it and never resend."""
    stale = (Draft.status == "sending", Draft.claimed_at < local_now() - STALE_AFTER)
    for draft_id in db.scalars(select(Draft.id).where(*stale)).all():
        moved = db.execute(update(Draft).where(Draft.id == draft_id, *stale)
                           .values(status="needs_check", error=INTERRUPTED))
        if moved.rowcount == 1:
            audit(db, draft_id, "system", "needs_check", "stuck in sending")
        db.commit()


def _claim_next(db: Session, now: datetime, me: str) -> Draft | None:
    """Atomically move one due row to `sending`. Returns None when nothing is left."""
    due = (Draft.status == "scheduled", Draft.scheduled_for <= now)
    while True:
        # Postgres skips rows another process holds; SQLite ignores the lock clause
        draft_id = db.scalar(select(Draft.id).where(*due).order_by(Draft.id).limit(1)
                             .with_for_update(skip_locked=True))
        if draft_id is None:
            db.commit()
            return None
        claimed = db.execute(update(Draft).where(Draft.id == draft_id, *due)
                             .values(status="sending", claimed_at=local_now(), claimed_by=me))
        if claimed.rowcount == 1:
            audit(db, draft_id, "system", "claimed", me)
            db.commit()
            return db.get(Draft, draft_id, populate_existing=True)
        db.rollback()  # someone else got it first


def _finish(db: Session, draft_id: int, me: str, status: str, detail: str | None = None,
            action: str | None = None, **values) -> None:
    """Record the outcome and its audit entry together, only for a row we still own."""
    done = db.execute(update(Draft).where(
        Draft.id == draft_id, Draft.claimed_by == me, Draft.status.in_(("sending", "needs_check"))
    ).values(status=status, **values))
    if done.rowcount == 1:
        audit(db, draft_id, "system", action or status, detail)
    db.commit()


def _requeue(db: Session, draft_id: int, me: str, detail: str) -> None:
    """A late retirement or jubilee greeting goes back to pending so a person re-confirms it."""
    done = db.execute(update(Draft).where(
        Draft.id == draft_id, Draft.claimed_by == me, Draft.status == "sending"
    ).values(status="pending", scheduled_for=None, claimed_at=None, claimed_by=None, belated_ok=False))
    if done.rowcount == 1:
        audit(db, draft_id, "system", "reconfirm_needed", detail)
    db.commit()


def _belated_message(db: Session, draft: Draft, staff: Staff) -> tuple[str, str]:
    """Approved belated subject plus opening line. No free-form text is added at send time."""
    tmpl = db.scalar(select(Template).where(Template.occasion == draft.occasion, Template.active))
    fallback = seed.BELATED.get(draft.occasion, (None, None))
    subj_t = (tmpl.belated_subject if tmpl else None) or fallback[0]
    intro_t = (tmpl.belated_intro if tmpl else None) or fallback[1]
    if not subj_t or not intro_t:
        raise TemplateError("no approved belated wording for this occasion")
    ctx = build_context(staff, _occasion_of(draft, staff))
    subject, intro = render(SimpleNamespace(subject=subj_t, body=intro_t), ctx)
    greeting, sep, rest = draft.body.partition("\n\n")
    body = f"{greeting}\n\n{intro}\n\n{rest}" if sep and greeting.startswith("Dear ") else f"{intro}\n\n{draft.body}"
    validate_message(subject, body)
    return subject, body


def dispatch_due(db: Session, now: datetime | None = None) -> int:
    """Send every scheduled draft whose time has come, at most once. Returns how many were sent."""
    now = now or local_now()
    me = f"{socket.gethostname()[:40]}:{os.getpid()}:{uuid.uuid4().hex[:8]}"
    recover_stale(db)
    sent = 0
    while draft := _claim_next(db, now, me):
        try:
            staff = db.get(Staff, draft.staff_id, populate_existing=True)
            if staff.opted_out or not staff.active:
                _finish(db, draft.id, me, "cancelled", "recipient opted out or inactive")
                continue
            rule = db.scalar(select(Rule).where(Rule.occasion == draft.occasion))
            # lateness is checked after the claim and before anything is sent
            due = due_at(draft, rule) if draft.belated_ok else (draft.scheduled_for or due_at(draft, rule))
            state, hours = lateness(rule, due, now)
            if state == "expired":
                _finish(db, draft.id, me, "expired", f"{hours} h late; grace window {grace_hours(rule)} h")
                continue
            belated = state == "belated" or bool(draft.belated_ok)
            if belated and draft.occasion in config.RECONFIRM_IF_LATE and not draft.belated_ok:
                _requeue(db, draft.id, me, f"{hours} h late: needs a person to re-confirm before it goes out")
                continue
            subject, body = _belated_message(db, draft, staff) if belated else (draft.subject, draft.body)
            cc = [c.strip() for c in rule.cc.split(",")] if rule and rule.cc else None
            validate_message(subject, body)  # catches drafts saved before this check
            graph.send_mail(staff.email, subject, body, cc)
        except Exception as exc:
            _finish(db, draft.id, me, "failed", str(exc)[:200], error=str(exc)[:500])
        else:
            if belated:
                _finish(db, draft.id, me, "sent", f"{max(hours, 0)} h after the occasion", action="sent_belated",
                        sent_at=now, error=None, subject=subject, body=body)
            else:
                _finish(db, draft.id, me, "sent", sent_at=now, error=None)
            sent += 1
    return sent

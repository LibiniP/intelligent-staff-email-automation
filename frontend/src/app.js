// Dashboard for the staff email backend. All data comes from /api; nothing is kept only in the browser.
// Dev auth: every request sends X-User (sender name) and X-Role (the Active Role switcher), see
// backend/app/auth.py. The server enforces the role; hiding buttons here is only for convenience.
// Replace with Entra ID login before real use.

const OCCASION_LABELS = {
  birthday: "Birthday",
  joining_anniversary: "Joining Anniversary",
  service_milestone: "Service Milestone",
  silver_jubilee: "Silver Jubilee (25 Years)",
  retirement: "Retirement",
  promotion: "Promotion"
};

const STATUS_LABELS = {
  pending: "Pending Review",
  scheduled: "Approved & Scheduled",
  sending: "Sending",
  sent: "Sent",
  failed: "Failed",
  needs_check: "Needs Checking",
  rejected: "Rejected",
  cancelled: "Cancelled",
  expired: "Expired (too late to send)"
};

const AUDIT_LABELS = {
  generated: "Draft Generated",
  regenerated: "Draft Updated from Template",
  edited: "Draft Edited",
  approved: "Approved",
  scheduled: "Scheduled",
  rescheduled: "Send Time Set",
  rejected: "Rejected",
  cancelled: "Cancelled",
  sent: "Sent",
  failed: "Send Failed",
  claimed: "Send Started",
  needs_check: "Send Interrupted",
  retried: "Retry Requested",
  generation_failed: "Template Error",
  sent_belated: "Sent Belated",
  expired: "Expired (Not Sent)",
  reconfirm_needed: "Needs Re-confirmation",
  approved_belated: "Approved After the Date",
  template_updated: "Template Updated",
  rule_updated: "Rule Updated"
};

// What each role may do. The backend checks the same rules; see require(...) in backend/app/main.py.
const CAN = {
  review: ["admin", "hr", "reviewer"],          // approve, reject, regenerate, bulk, cancel
  templates: ["admin", "hr"],
  audit: ["admin", "hr"],
  jobs: ["admin", "hr"]                          // scan and send
};
const can = (action) => CAN[action].includes(state.role);

const label = (map, key) => map[key] || key || "—";

// Every value put into innerHTML goes through this: staff names, subjects, reasons and typed
// text must never be able to inject markup or scripts.
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Left-over template placeholders ($name, ${name}, {{name}}) must never reach a real person.
const UNFILLED_PLACEHOLDER = /\$\{?[A-Za-z_]\w*\}?|\{\{\s*\w+\s*\}\}/;

const state = {
  drafts: [],
  templates: [],
  rules: [],
  audit: [],
  analytics: null,
  role: "admin",
  activeScreen: "milestones",
  selectedOccasion: "All",
  statusFilter: "pending",
  searchQuery: "",
  selectedDraftId: null,
  templateSaved: false,
  checkedIds: new Set(),        // rows ticked for a bulk action
  previewedIds: new Set(),      // drafts the reviewer has opened
  aiGroupConfirmed: new Set(),  // groups whose AI-assisted drafts the reviewer confirmed
  rowErrors: {}                 // id -> reason from the last bulk approve
};

const $ = (id) => document.getElementById(id);
const selectedDraft = () => state.drafts.find((d) => d.id === state.selectedDraftId) || null;
const templateFor = (occasion) => state.templates.find((t) => t.occasion === occasion && t.active) || null;
const ruleFor = (occasion) => state.rules.find((r) => r.occasion === occasion) || null;
const isAi = (d) => d && d.generated_by === "llm";
const groupKey = (d) => `${d.occasion}__${d.occasion_date}`;

function remember(key, value) {
  try { localStorage.setItem(key, value); } catch (_) { /* storage off */ }
}
function recall(key) {
  try { return localStorage.getItem(key) || ""; } catch (_) { return ""; }
}

// ---------- API ----------

async function api(path, { method = "GET", body } = {}) {
  const sender = ($("senderName") && $("senderName").value.trim()) || "Dashboard user";
  const res = await fetch(`/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", "X-User": sender, "X-Role": state.role },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const data = await res.json();
      detail = Array.isArray(data.detail) ? data.detail.map((d) => d.msg).join("; ") : data.detail || detail;
    } catch (_) { /* not JSON */ }
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

function showBanner(message) {
  const banner = $("apiBanner");
  if (!banner) return;
  banner.style.display = message ? "block" : "none";
  banner.innerHTML = message ? `<p>${escapeHtml(message)}</p>` : "";
}

async function loadAll() {
  // a role may not read everything (e.g. a coordinator cannot read the audit log): that is not an outage
  const calls = {
    drafts: api("/drafts"),
    templates: can("templates") ? api("/templates") : Promise.resolve([]),
    rules: can("templates") ? api("/rules") : Promise.resolve([]),
    audit: can("audit") ? api("/audit?limit=200") : Promise.resolve([]),
    analytics: api("/analytics")
  };
  const keys = Object.keys(calls);
  const results = await Promise.allSettled(Object.values(calls));
  const down = results.find((r) => r.status === "rejected" && !r.reason.status);
  results.forEach((r, i) => {
    state[keys[i]] = r.status === "fulfilled" ? r.value : (keys[i] === "analytics" ? null : []);
  });
  showBanner(down
    ? `Cannot reach the backend (${down.reason.message}). Start it with: cd backend && .venv/bin/uvicorn app.main:app --reload, then reload this page.`
    : "");
  // forget ticks and errors for drafts that are no longer pending
  const pendingIds = new Set(state.drafts.filter((d) => d.status === "pending").map((d) => d.id));
  state.checkedIds = new Set([...state.checkedIds].filter((id) => pendingIds.has(id)));
  Object.keys(state.rowErrors).forEach((id) => { if (!pendingIds.has(Number(id))) delete state.rowErrors[id]; });
  renderAll();
}

// ---------- celebration and toast ----------

const OCCASION_CELEBRATIONS = {
  birthday: { emojis: ["🎉", "✨", "🌸", "🎊", "🎈", "💫"], poppers: true, count: 34 },
  silver_jubilee: { emojis: ["🏅", "✨", "🥂", "🌟", "🎗️"], poppers: true, count: 28 },
  service_milestone: { emojis: ["🏅", "🌟", "✨", "🎉"], poppers: true, count: 24 },
  joining_anniversary: { emojis: ["🌟", "✨", "🌿", "🎉"], poppers: false, count: 20 },
  retirement: { emojis: ["🌺", "💐", "🌸", "✨", "🍃"], poppers: false, count: 24 }
};

function getCelebrationLayer() {
  let layer = $("celebrationLayer");
  if (!layer) {
    layer = document.createElement("div");
    layer.id = "celebrationLayer";
    layer.className = "celebration-layer";
    document.body.appendChild(layer);
  }
  return layer;
}

function triggerCelebration(occasion) {
  const config = OCCASION_CELEBRATIONS[occasion] || OCCASION_CELEBRATIONS.joining_anniversary;
  const layer = getCelebrationLayer();

  if (config.poppers) {
    ["popper-left", "popper-right"].forEach((side) => {
      const popper = document.createElement("div");
      popper.className = `popper-burst ${side}`;
      popper.textContent = "🎉";
      layer.appendChild(popper);
      setTimeout(() => popper.remove(), 950);
    });
  }

  for (let i = 0; i < config.count; i++) {
    const piece = document.createElement("span");
    piece.className = "confetti-particle";
    piece.textContent = config.emojis[Math.floor(Math.random() * config.emojis.length)];
    const delaySec = Math.random() * 0.65;
    const durationSec = 2.6 + Math.random() * 1.6;
    const swayPx = (Math.random() > 0.5 ? 1 : -1) * (25 + Math.random() * 45);
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.fontSize = `${(1.05 + Math.random() * 0.7).toFixed(2)}rem`;
    piece.style.animationDelay = `${delaySec.toFixed(2)}s`;
    piece.style.setProperty("--fall-duration", `${durationSec.toFixed(2)}s`);
    piece.style.setProperty("--sway-x", `${swayPx.toFixed(0)}px`);
    layer.appendChild(piece);
    setTimeout(() => piece.remove(), (delaySec + durationSec + 0.2) * 1000);
  }
}

function showToast(message, durationMs = 2600) {
  let toast = $("toastBanner");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toastBanner";
    toast.className = "toast-banner";
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => toast.classList.remove("show"), durationMs);
}

// ---------- screens and roles ----------

const SCREEN_TITLES = {
  milestones: "Upcoming Occasions",
  approval: "Email Review & Approval",
  templates: "Templates & Rules",
  audit: "Sent History & Audit",
  analytics: "Analytics",
  scheduled: "Approved & Scheduled"
};

const SCREEN_NEEDS = { templates: "templates", audit: "audit" };

function setActiveScreen(screenName) {
  if (SCREEN_NEEDS[screenName] && !can(SCREEN_NEEDS[screenName])) screenName = "milestones";
  state.activeScreen = screenName;
  $("screenTitle").textContent = SCREEN_TITLES[screenName] || "Dashboard";
  document.querySelectorAll(".nav-btn").forEach((btn) => btn.classList.toggle("active", btn.dataset.screen === screenName));
  document.querySelectorAll(".screen").forEach((sec) => sec.classList.toggle("active", sec.id === `screen-${screenName}`));
  if (screenName === "templates") renderTemplatesScreen();
  if (screenName === "approval") renderApprovalScreen();
}

function applyRoleVisibility() {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    const need = SCREEN_NEEDS[btn.dataset.screen];
    btn.style.display = !need || can(need) ? "" : "none";
  });
  ["scanBtn", "dispatchBtn"].forEach((id) => { $(id).style.display = can("jobs") ? "" : "none"; });
  if (SCREEN_NEEDS[state.activeScreen] && !can(SCREEN_NEEDS[state.activeScreen])) setActiveScreen("milestones");
}

// Some screens sit outside <main> in the markup; move them in so they lay out like the others.
function placeSecondaryScreensInMain() {
  const mainEl = document.querySelector("main.main-content");
  const topbar = mainEl && mainEl.querySelector("header.topbar");
  if (!mainEl) return;
  ["screen-templates", "screen-audit", "screen-analytics"].forEach((id) => {
    const sec = $(id);
    if (sec && sec.parentElement !== mainEl) {
      mainEl.insertBefore(sec, topbar ? topbar.nextSibling : null);
    }
  });
}

function formatWhen(iso) {
  if (!iso) return "—";
  const dt = new Date(iso);
  return isNaN(dt) ? iso : dt.toLocaleString("en-IN", { year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function sourceBadge(d) {
  return isAi(d)
    ? `<span class="source-badge badge-ai">AI-assisted</span>`
    : `<span class="source-badge badge-template">template</span>`;
}

// ---------- Upcoming Occasions: grouped review list with bulk actions ----------

function filteredDrafts() {
  const query = state.searchQuery.trim().toLowerCase();
  return state.drafts.filter((d) =>
    d.status === state.statusFilter &&
    (state.selectedOccasion === "All" || d.occasion === state.selectedOccasion) &&
    (!query || [d.staff_full, d.staff, d.department, d.designation, label(OCCASION_LABELS, d.occasion)]
      .some((v) => String(v || "").toLowerCase().includes(query)))
  );
}

function groupDrafts(items) {
  const groups = new Map();
  items.forEach((d) => {
    const key = groupKey(d);
    if (!groups.has(key)) groups.set(key, { key, occasion: d.occasion, date: d.occasion_date, items: [] });
    groups.get(key).items.push(d);
  });
  return [...groups.values()].sort((a, b) => a.date.localeCompare(b.date) || a.occasion.localeCompare(b.occasion));
}

const preview = (d) => String(d.body || "").replace(/\s+/g, " ").trim().slice(0, 120) || "No draft message yet.";

function renderMilestones() {
  const container = $("milestonesList");
  const items = filteredDrafts();
  const bulk = can("review") && state.statusFilter === "pending";
  updateBulkActionBar();

  if (items.length === 0) {
    container.innerHTML = state.statusFilter === "rejected"
      ? `<div class="card"><p>No rejected drafts.</p></div>`
      : state.statusFilter === "expired"
      ? `<div class="card"><p>No expired drafts.</p></div>`
      : `<div class="card"><p>No occasions waiting for review.${can("jobs") ? " Click <strong>Scan for Occasions</strong> to look for upcoming ones." : ""}</p></div>`;
    return;
  }

  container.innerHTML = groupDrafts(items).map((group) => {
    const ids = group.items.map((d) => d.id);
    const allChecked = ids.every((id) => state.checkedIds.has(id));
    const hasAi = group.items.some(isAi);

    const rows = group.items.map((d) => {
      const error = state.rowErrors[d.id];
      return `
        <div class="draft-review-row ${error ? "row-failed" : ""}" data-id="${d.id}">
          <div class="draft-row-main">
            ${bulk ? `<input type="checkbox" class="draft-select-checkbox" data-id="${d.id}" ${state.checkedIds.has(d.id) ? "checked" : ""} aria-label="Select ${escapeHtml(d.staff_full || d.staff)}" />` : ""}
            <div class="draft-row-content">
              <div class="draft-row-top">
                <strong>${escapeHtml(d.staff_full || d.staff)}</strong>
                ${sourceBadge(d)}
                <span style="font-size: 0.8rem; color: var(--text-muted);">${escapeHtml(label(STATUS_LABELS, d.status))}</span>
              </div>
              <p style="font-size: 0.84rem; color: var(--text-muted);">${escapeHtml(d.designation)} • ${escapeHtml(d.department)}</p>
              <p style="font-size: 0.86rem; margin-top: 4px;"><strong>Subject:</strong> ${escapeHtml(d.subject)}</p>
              <p class="draft-preview-snippet">${escapeHtml(preview(d))}</p>
              ${error ? `<p class="draft-error-text">Not approved: ${escapeHtml(error)}</p>` : ""}
              ${d.status === "rejected" && d.rejection_reason ? `<p class="draft-error-text">Rejected reason: ${escapeHtml(d.rejection_reason)}</p>` : ""}
            </div>
          </div>
          <div class="draft-row-actions">
            <button type="button" class="btn btn-primary open-draft-btn" data-id="${d.id}">Open Draft</button>
          </div>
        </div>`;
    }).join("");

    const aiGuard = bulk && hasAi
      ? `<label class="ai-guard-label"><input type="checkbox" class="ai-group-confirm-checkbox" data-group-key="${escapeHtml(group.key)}" ${state.aiGroupConfirmed.has(group.key) ? "checked" : ""} /> Confirm AI-assisted group review</label>`
      : "";
    const selectAll = bulk
      ? `<label class="ai-guard-label" style="color: var(--text-main);"><input type="checkbox" class="group-select-all-checkbox" data-group-key="${escapeHtml(group.key)}" ${allChecked ? "checked" : ""} /> Select all in group (${ids.length})</label>`
      : "";

    return `
      <section class="review-group-card" data-group-key="${escapeHtml(group.key)}">
        <div class="review-group-header">
          <div class="review-group-title-wrap">
            <span class="badge" style="margin-bottom: 0;">${escapeHtml(label(OCCASION_LABELS, group.occasion))}</span>
            <strong>Date: ${escapeHtml(group.date)}</strong>
          </div>
          <div class="review-group-actions">${aiGuard}${selectAll}</div>
        </div>
        <div class="review-rows-list">${rows}</div>
      </section>`;
  }).join("");
}

// AI-assisted drafts in a bulk approve must have been opened, or their group confirmed.
function unconfirmedAi(drafts) {
  return drafts.filter((d) => isAi(d) && !state.previewedIds.has(d.id) && !state.aiGroupConfirmed.has(groupKey(d)));
}

function checkedDrafts() {
  return state.drafts.filter((d) => state.checkedIds.has(d.id) && d.status === "pending");
}

function updateBulkActionBar() {
  const bar = $("bulkActionBar");
  const chosen = checkedDrafts();
  if (!can("review") || state.statusFilter !== "pending" || chosen.length === 0) {
    bar.style.display = "none";
    return;
  }
  bar.style.display = "flex";
  $("bulkSelectedCount").textContent = `${chosen.length} draft(s) selected`;
  const blocked = unconfirmedAi(chosen).length > 0;
  $("bulkApproveBtn").disabled = blocked;
  $("bulkApproveBtn").title = blocked ? "Open each AI-assisted draft, or tick 'Confirm AI-assisted group review', first." : "";
}

function renderBulkResult(html) {
  const banner = $("bulkResultBanner");
  banner.style.display = html ? "block" : "none";
  banner.innerHTML = html || "";  // callers pass escaped text only
}

function summarise(action, result) {
  const ok = result.results.filter((r) => r.ok).length;
  const failed = result.results.filter((r) => !r.ok);
  const name = (id) => {
    const d = state.drafts.find((x) => x.id === id);
    return d ? d.staff_full || d.staff : `draft ${id}`;
  };
  const details = failed.map((r) => `${escapeHtml(name(r.id))}: ${escapeHtml(r.error)}`).join(" | ");
  return `<strong>Batch ${escapeHtml(result.batch)}:</strong> ${ok} ${action}${failed.length ? `, ${failed.length} not ${action} — ${details}` : "."}`;
}

async function bulkApprove() {
  const chosen = checkedDrafts();
  if (!chosen.length) return;
  if (unconfirmedAi(chosen).length) {
    return showToast("Open each AI-assisted draft, or tick 'Confirm AI-assisted group review', first.", 5000);
  }
  try {
    // the server re-checks every draft; confirm_ai says the reviewer looked at the AI ones
    const result = await api("/drafts/bulk-approve", {
      method: "POST",
      body: { ids: chosen.map((d) => d.id), confirm_ai: chosen.some(isAi) }
    });
    state.rowErrors = {};
    result.results.filter((r) => !r.ok).forEach((r) => { state.rowErrors[r.id] = r.error; });
    await loadAll();
    renderBulkResult(summarise("approved & scheduled", result));
    const ok = result.results.filter((r) => r.ok).length;
    if (ok) triggerCelebration(chosen[0].occasion);
    showToast(`${ok} approved${Object.keys(state.rowErrors).length ? `, ${Object.keys(state.rowErrors).length} not approved` : ""}.`, 4000);
  } catch (err) {
    showToast(`Bulk approve failed: ${err.message}`, 6000);
  }
}

async function bulkReject() {
  const chosen = checkedDrafts();
  const input = $("bulkRejectReasonInput");
  const reason = input.value.trim();
  if (!chosen.length) return;
  if (!reason) {
    input.style.borderColor = "#8A1538";
    input.focus();
    return showToast("Please enter a shared rejection reason before rejecting selected drafts.", 4500);
  }
  input.style.borderColor = "";
  if (!confirm(`Reject ${chosen.length} draft(s) with the reason "${reason}"?`)) return;
  try {
    const result = await api("/drafts/bulk-reject", { method: "POST", body: { ids: chosen.map((d) => d.id), reason } });
    input.value = "";
    await loadAll();
    renderBulkResult(summarise("rejected", result));
    showToast(`Rejected ${result.results.filter((r) => r.ok).length} draft(s).`);
  } catch (err) {
    showToast(`Bulk reject failed: ${err.message}`, 6000);
  }
}

// ---------- Approved & Scheduled ----------

function draftCard(d, extra = "") {
  return `
    <article class="card milestone-card" data-id="${d.id}">
      <span class="badge">${escapeHtml(label(OCCASION_LABELS, d.occasion))}</span>
      <h3 style="overflow-wrap: anywhere;">${escapeHtml(d.staff_full || d.staff)}</h3>
      <p style="color: var(--text-muted); font-size: 0.88rem; margin: 4px 0 10px;">${escapeHtml(d.designation)}</p>
      <p style="font-size: 0.88rem;"><strong>Department:</strong> ${escapeHtml(d.department)}</p>
      <p style="font-size: 0.88rem;"><strong>Date:</strong> ${escapeHtml(d.occasion_date)}</p>
      <p style="font-size: 0.88rem; margin-bottom: 14px;"><strong>Status:</strong> ${escapeHtml(label(STATUS_LABELS, d.status))}</p>
      ${extra}
    </article>`;
}

function renderScheduled() {
  const container = $("scheduledList");
  const items = state.drafts.filter((d) => ["scheduled", "sending", "sent", "failed", "needs_check", "expired"].includes(d.status));
  if (items.length === 0) {
    container.innerHTML = `<div class="card"><p>No approved &amp; scheduled emails yet.</p></div>`;
    return;
  }
  container.innerHTML = items
    .map((d) => draftCard(d, `
      <button type="button" class="btn btn-secondary preview-scheduled-btn">Preview Email</button>
      ${d.status === "scheduled" && can("review") ? `<button type="button" class="btn btn-secondary cancel-scheduled-btn" data-id="${d.id}" style="margin-left: 8px;">Cancel</button>` : ""}
      ${d.status === "failed" && can("jobs") ? `<button type="button" class="btn btn-secondary retry-failed-btn" data-id="${escapeHtml(d.id)}" style="margin-left: 8px;">Retry</button>` : ""}
      ${d.error ? `<p style="margin: 8px 0 0; color: #8A1538;">${escapeHtml(d.error)}</p>` : ""}
      <div class="scheduled-preview-box" style="display: none; margin-top: 12px; padding: 12px; border-radius: 8px; background: var(--surface-alt, #f9f6f7); border: 1px solid rgba(138, 21, 56, 0.18); font-size: 0.86rem;">
        <p style="margin: 0 0 6px;"><strong>To:</strong> ${escapeHtml(d.to)}</p>
        <p style="margin: 0 0 6px;"><strong>Subject:</strong> ${escapeHtml(d.subject)}</p>
        <p style="margin: 0 0 8px;"><strong>${d.status === "sent" ? "Sent" : "Scheduled For"}:</strong> ${escapeHtml(formatWhen(d.scheduled_for))}</p>
        <pre style="white-space: pre-wrap; word-break: break-word; margin: 0; font-family: inherit;">${escapeHtml(d.body)}</pre>
      </div>`))
    .join("");
}

// ---------- templates ----------

function fillForPreview(text, d) {
  const values = d ? { name: d.staff_full || d.staff, department: d.department, designation: d.designation } : {};
  return String(text || "").replace(/\$\{?([A-Za-z_]\w*)\}?/g, (whole, key) =>
    values[key] ? values[key] : `[${key.charAt(0).toUpperCase() + key.slice(1)}]`);
}

function ensureStationeryPreview() {
  let card = $("stationeryPreviewCard");
  if (!card) {
    const hostCard = $("templateEditor").closest(".card") || $("screen-templates");
    card = document.createElement("div");
    card.id = "stationeryPreviewCard";
    card.className = "stationery-preview";
    card.style.marginTop = "18px";
    card.innerHTML = `
      <div class="stationery-header">
        <span class="stationery-crest">Amrita Vishwa Vidyapeetham</span>
        <span class="stationery-seal" id="stationerySeal"></span>
      </div>
      <div class="stationery-body" id="stationeryPreviewBody"></div>`;
    hostCard.appendChild(card);
  }
  return card;
}

function draftForTemplate() {
  // the open draft, if it is for the occasion being edited
  const d = selectedDraft();
  return d && d.occasion === $("templateOccasionSelect").value ? d : null;
}

function updateStationeryPreview() {
  ensureStationeryPreview();
  $("stationerySeal").textContent = label(OCCASION_LABELS, $("templateOccasionSelect").value);
  $("stationeryPreviewBody").textContent = fillForPreview($("templateEditor").value, draftForTemplate());
}

function renderTemplatesScreen() {
  const d = selectedDraft();
  if (d && d.status === "pending") $("templateOccasionSelect").value = d.occasion;
  loadTemplateIntoEditor($("templateOccasionSelect").value);
}

function loadTemplateIntoEditor(occasion) {
  const t = templateFor(occasion);
  $("templateSubject").value = t ? t.subject : "";
  $("templateEditor").value = t ? t.body : "";
  $("templateFeedback").style.color = "";
  $("templateFeedback").textContent = t ? "" : "No template exists for this occasion yet.";
  state.templateSaved = false;
  updateProceedButtonState();
  updateStationeryPreview();
}

function updateProceedButtonState() {
  const btn = $("proceedToDraftBtn");
  const d = selectedDraft();
  btn.style.display = d && d.status === "pending" ? "" : "none";
  btn.disabled = false;
  btn.classList.remove("btn-locked");
}

async function saveTemplate() {
  const t = templateFor($("templateOccasionSelect").value);
  const feedback = $("templateFeedback");
  if (!t) return showToast("No template exists for this occasion.");
  try {
    await api(`/templates/${t.id}`, {
      method: "PUT",
      body: { subject: $("templateSubject").value.trim(), body: $("templateEditor").value.trim() }
    });
    const d = draftForTemplate();
    // re-render the open draft from the saved template (the server fills the facts)
    if (d && d.status === "pending") await api(`/drafts/${d.id}/regenerate`, { method: "POST" });
    await loadAll();
    state.templateSaved = true;
    feedback.style.color = "";
    feedback.textContent = `Saved template for ${label(OCCASION_LABELS, t.occasion)}.${d ? ` ${d.staff_full || d.staff}'s draft was updated.` : ""}`;
    showToast(`Saved "${label(OCCASION_LABELS, t.occasion)}" template.`);
  } catch (err) {
    state.templateSaved = false;
    feedback.style.color = "#8A1538";
    feedback.textContent = `Not saved: ${err.message}`;
  }
  updateProceedButtonState();
}

// ---------- Draft & Schedule ----------

function formatSubjectWithSender(subjectText, senderName) {
  const sender = (senderName || "").trim();
  const raw = String(subjectText || "").trim()
    .replace(/\s*—\s*[^—]+?,\s*Amrita Vishwa Vidyapeetham$/i, "")
    .replace(/\s*—\s*Amrita Vishwa Vidyapeetham$/i, "");
  return sender ? `${raw} — ${sender}, Amrita Vishwa Vidyapeetham` : raw;
}

const SIGN_OFF = /((?:Warm regards|With gratitude|Warmest wishes|With appreciation|With sincere gratitude|With respect and gratitude|Best regards|Sincerely),\s*\n)([\s\S]*)$/i;

function formatSignOffWithSender(bodyText, senderName) {
  const sender = (senderName || "").trim();
  const block = sender ? `${sender}\nAmrita Vishwa Vidyapeetham` : "Amrita Administration";
  const text = String(bodyText || "");
  return SIGN_OFF.test(text) ? text.replace(SIGN_OFF, `$1${block}`) : text;
}

function syncSenderEverywhere() {
  const d = selectedDraft();
  if (!d || d.status !== "pending") return;
  const sender = $("senderName").value;
  $("emailSubject").value = formatSubjectWithSender($("emailSubject").value, sender);
  $("emailBody").value = formatSignOffWithSender($("emailBody").value, sender);
}

function defaultSendTime(d) {
  if (d.scheduled_for) return d.scheduled_for.slice(0, 16);
  const rule = ruleFor(d.occasion);
  const hour = String(rule ? rule.send_hour : 9).padStart(2, "0");
  const usual = `${d.occasion_date}T${hour}:00`;
  // a same-day occasion whose usual hour has passed: suggest the next 15-minute slot today.
  // Past occasions keep the past time, so the reviewer must decide on a late send.
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  if (d.occasion_date === today && new Date(usual) < now) {
    const next = new Date(Math.ceil((now.getTime() + 60000) / 900000) * 900000);
    return `${today}T${pad(next.getHours())}:${pad(next.getMinutes())}`;
  }
  return usual;
}

function renderAiDiffPanel(d) {
  const show = isAi(d) && d.template_text;
  $("aiDiffPanel").style.display = show ? "block" : "none";
  $("aiTemplateText").textContent = show ? d.template_text : "";
  $("aiGeneratedText").textContent = show ? d.body : "";
}

function renderApprovalScreen() {
  const d = selectedDraft();
  const editable = Boolean(d && d.status === "pending" && can("review"));
  ["emailSubject", "emailBody", "scheduleTime", "rejectReasonInput"].forEach((id) => { $(id).disabled = !editable; });
  ["approveBtn", "regenerateDraftBtn", "rejectBtn"].forEach((id) => {
    $(id).disabled = !editable;
    $(id).style.display = can("review") ? "" : "none";
  });
  document.querySelector(".reject-reason-box").style.display = can("review") ? "" : "none";
  renderAiDiffPanel(d);

  if (!d) {
    $("contextDetails").innerHTML = `<p>Open a draft from <strong>Upcoming Occasions</strong> to review it here.</p>`;
    ["emailSubject", "emailBody", "scheduleTime", "rejectReasonInput"].forEach((id) => { $(id).value = ""; });
    return;
  }
  $("contextDetails").innerHTML = `
    <p style="margin-top: 10px;"><strong>Name:</strong> ${escapeHtml(d.staff_full || d.staff)} ${sourceBadge(d)}</p>
    <p><strong>To:</strong> ${escapeHtml(d.to)}</p>
    <p><strong>Role:</strong> ${escapeHtml(d.designation)}</p>
    <p><strong>Department:</strong> ${escapeHtml(d.department)}</p>
    <p><strong>Occasion:</strong> ${escapeHtml(label(OCCASION_LABELS, d.occasion))}</p>
    <p><strong>Milestone Date:</strong> ${escapeHtml(d.occasion_date)}</p>
    <p><strong>Current Status:</strong> ${escapeHtml(label(STATUS_LABELS, d.status))}</p>
    ${d.rejection_reason ? `<p><strong>Rejected reason:</strong> ${escapeHtml(d.rejection_reason)}</p>` : ""}
    ${can("review") ? "" : `<p class="feedback-text">Your role can view drafts but not approve or reject them.</p>`}`;
  $("emailSubject").value = d.subject;
  $("emailBody").value = d.body;
  $("scheduleTime").value = d.status === "pending" ? defaultSendTime(d) : (d.scheduled_for || "").slice(0, 16);
  $("rejectReasonInput").value = "";
  if ($("senderName").value.trim()) syncSenderEverywhere();
}

function openDraft(id) {
  const d = state.drafts.find((x) => x.id === id);
  if (!d) return;
  state.selectedDraftId = d.id;
  state.previewedIds.add(d.id);
  setActiveScreen("approval");
  if (d.status === "pending") triggerCelebration(d.occasion);
}

function flag(el, message) {
  showToast(message, 5500);
  el.style.borderColor = "#8A1538";
  el.focus();
}

async function approveDraft() {
  const d = selectedDraft();
  const senderEl = $("senderName"), bodyEl = $("emailBody"), subjectEl = $("emailSubject"), timeEl = $("scheduleTime");
  [senderEl, bodyEl, subjectEl, timeEl].forEach((el) => { el.style.borderColor = ""; });
  if (!d) return showToast("Open a draft from Upcoming Occasions first.");

  if (!senderEl.value.trim()) return flag(senderEl, "Please enter your name in 'Your Name (Sender)' before approving.");
  const body = bodyEl.value.trim();
  const core = body.replace(/^(?:Dear|Respected)\s+[^\r\n]+(?:\r?\n)+/i, "").replace(SIGN_OFF, "").trim();
  if (!core) return flag(bodyEl, "Missing body: please write a message before approving & scheduling.");
  if (!subjectEl.value.trim()) return flag(subjectEl, "Please enter a subject line.");
  const leftover = `${subjectEl.value}\n${body}`.match(UNFILLED_PLACEHOLDER);
  if (leftover) return flag(bodyEl, `Replace ${leftover[0]} with real text before approving.`);
  if (timeEl.value && new Date(timeEl.value) < new Date(Date.now() - 60000)) {
    return flag(timeEl, "The scheduled time is in the past. Pick a later time.");
  }

  try {
    if (subjectEl.value.trim() !== d.subject || body !== d.body.trim()) {
      await api(`/drafts/${d.id}/edit`, { method: "POST", body: { subject: subjectEl.value.trim(), body } });
    }
    await api(`/drafts/${d.id}/approve`, { method: "POST", body: { scheduled_for: timeEl.value || null } });
  } catch (err) {
    return showToast(`Not approved: ${err.message}`, 6000);
  }
  triggerCelebration(d.occasion);
  showToast(`Approved & scheduled email for ${d.staff_full || d.staff}`);
  state.selectedDraftId = null;
  await loadAll();
  setActiveScreen("milestones");
}

async function regenerateDraft() {
  const d = selectedDraft();
  if (!d) return;
  if (!confirm("Replace this draft's text with a fresh copy from the saved template? Your unsaved edits will be lost.")) return;
  try {
    await api(`/drafts/${d.id}/regenerate`, { method: "POST" });
    await loadAll();
    renderApprovalScreen();
    showToast(`Regenerated draft for ${d.staff_full || d.staff} from the template.`);
  } catch (err) {
    showToast(`Not regenerated: ${err.message}`, 6000);
  }
}

async function rejectDraft() {
  const d = selectedDraft();
  const input = $("rejectReasonInput");
  const reason = input.value.trim();
  if (!d) return;
  if (!reason) return flag(input, "Please enter a rejection reason before rejecting this draft.");
  input.style.borderColor = "";
  try {
    await api(`/drafts/${d.id}/reject`, { method: "POST", body: { reason } });
  } catch (err) {
    return showToast(`Not rejected: ${err.message}`, 6000);
  }
  showToast(`Rejected draft for ${d.staff_full || d.staff}.`);
  state.selectedDraftId = null;
  await loadAll();
  setActiveScreen("milestones");
}

// ---------- audit & analytics ----------

function renderAuditTable() {
  const tbody = $("auditTableBody");
  if (state.audit.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5">No communication or audit events recorded yet.</td></tr>`;
    return;
  }
  tbody.innerHTML = state.audit
    .map((a) => {
      // template edits have no person: detail is "<occasion> v<version>"
      const [tplOccasion, tplVersion] = a.action === "template_updated" ? String(a.detail || "").split(" ") : [];
      const who = a.staff || (tplOccasion ? `Template ${tplVersion || ""}`.trim() : "—");
      const occasion = a.occasion || tplOccasion;
      const status = a.action === "rejected" && a.detail
        ? `Rejected: ${a.detail}`
        : label(AUDIT_LABELS, a.action) + (a.detail && a.detail.startsWith("batch ") ? ` (${a.detail})` : "");
      return `
      <tr>
        <td>${escapeHtml(who)}</td>
        <td>${escapeHtml(occasion ? label(OCCASION_LABELS, occasion) : "—")}</td>
        <td>${escapeHtml(status)}</td>
        <td>${escapeHtml(formatWhen(a.at))}</td>
        <td>${escapeHtml(a.actor)}</td>
      </tr>`;
    })
    .join("");
}

function renderAnalytics() {
  const a = state.analytics || { by_status: {}, total: 0, audit_records: 0 };
  $("kpiTotal").textContent = a.total || 0;
  $("kpiPending").textContent = a.by_status.pending || 0;
  $("kpiScheduled").textContent = (a.by_status.scheduled || 0) + (a.by_status.sent || 0);
  $("kpiAudit").textContent = can("audit") ? a.audit_records || 0 : "—";
}

function renderAll() {
  applyRoleVisibility();
  renderMilestones();
  renderScheduled();
  renderAuditTable();
  renderAnalytics();
  if (state.activeScreen === "approval") renderApprovalScreen();
}

// ---------- events ----------

function bindEvents() {
  document.querySelectorAll(".nav-btn").forEach((btn) =>
    btn.addEventListener("click", () => setActiveScreen(btn.dataset.screen)));

  $("roleSwitcher").addEventListener("change", (e) => {
    state.role = e.target.value;
    remember("role", state.role);
    state.checkedIds.clear();
    renderBulkResult("");
    showToast(`Switched active role to ${e.target.selectedOptions[0].textContent}.`);
    loadAll();
  });

  $("occasionFilter").addEventListener("change", (e) => { state.selectedOccasion = e.target.value; renderMilestones(); });
  $("statusFilter").addEventListener("change", (e) => { state.statusFilter = e.target.value; renderBulkResult(""); renderMilestones(); });
  $("searchInput").addEventListener("input", (e) => { state.searchQuery = e.target.value; renderMilestones(); });

  $("milestonesList").addEventListener("click", (e) => {
    const openBtn = e.target.closest(".open-draft-btn");
    if (openBtn) return openDraft(Number(openBtn.dataset.id));
  });
  $("milestonesList").addEventListener("change", (e) => {
    const t = e.target;
    if (t.classList.contains("draft-select-checkbox")) {
      const id = Number(t.dataset.id);
      t.checked ? state.checkedIds.add(id) : state.checkedIds.delete(id);
    } else if (t.classList.contains("group-select-all-checkbox")) {
      filteredDrafts().filter((d) => groupKey(d) === t.dataset.groupKey)
        .forEach((d) => (t.checked ? state.checkedIds.add(d.id) : state.checkedIds.delete(d.id)));
    } else if (t.classList.contains("ai-group-confirm-checkbox")) {
      t.checked ? state.aiGroupConfirmed.add(t.dataset.groupKey) : state.aiGroupConfirmed.delete(t.dataset.groupKey);
    } else {
      return;
    }
    renderMilestones();
  });
  $("bulkApproveBtn").addEventListener("click", bulkApprove);
  $("bulkRejectBtn").addEventListener("click", bulkReject);

  $("templateOccasionSelect").addEventListener("change", (e) => loadTemplateIntoEditor(e.target.value));
  ["templateEditor", "templateSubject"].forEach((id) =>
    $(id).addEventListener("input", () => {
      state.templateSaved = false;
      updateStationeryPreview();
    }));
  $("saveTemplateBtn").addEventListener("click", saveTemplate);
  $("proceedToDraftBtn").addEventListener("click", () => setActiveScreen("approval"));

  $("senderName").addEventListener("input", () => {
    syncSenderEverywhere();
    // remembered per browser so every action (cancel, scan...) is logged under the right name
    remember("senderName", $("senderName").value.trim());
  });
  $("approveBtn").addEventListener("click", approveDraft);
  $("regenerateDraftBtn").addEventListener("click", regenerateDraft);
  $("rejectBtn").addEventListener("click", rejectDraft);

  $("scheduledList").addEventListener("click", async (e) => {
    const previewBtn = e.target.closest(".preview-scheduled-btn");
    if (previewBtn) {
      const box = previewBtn.closest(".milestone-card").querySelector(".scheduled-preview-box");
      const hidden = box.style.display === "none";
      box.style.display = hidden ? "block" : "none";
      previewBtn.textContent = hidden ? "Hide Preview" : "Preview Email";
      return;
    }
    const retryBtn = e.target.closest(".retry-failed-btn");
    if (retryBtn && confirm("Retry this email? Read the error first: it goes out on the next Send Due Emails.")) {
      try {
        await api(`/drafts/${retryBtn.dataset.id}/retry`, { method: "POST" });
        showToast("Queued again. Click Send Due Emails to send it.");
        await loadAll();
      } catch (err) {
        showToast(`Not retried: ${err.message}`, 6000);
      }
      return;
    }
    const cancelBtn = e.target.closest(".cancel-scheduled-btn");
    if (cancelBtn && confirm("Cancel this scheduled email? It will not be sent.")) {
      try {
        await api(`/drafts/${cancelBtn.dataset.id}/cancel`, { method: "POST" });
        showToast("Scheduled email cancelled.");
        await loadAll();
      } catch (err) {
        showToast(`Not cancelled: ${err.message}`, 6000);
      }
    }
  });

  $("scanBtn").addEventListener("click", async () => {
    try {
      const r = await api("/jobs/scan", { method: "POST" });
      showToast(r.created ? `${r.created} new draft(s) ready for review.` : "No new occasions due right now.");
      await loadAll();
    } catch (err) {
      showToast(`Scan failed: ${err.message}`, 6000);
    }
  });

  $("dispatchBtn").addEventListener("click", async () => {
    try {
      const r = await api("/jobs/dispatch", { method: "POST" });
      showToast(r.sent ? `${r.sent} email(s) sent.` : "Nothing is due to send yet.");
      await loadAll();
    } catch (err) {
      showToast(`Send failed: ${err.message}`, 6000);
    }
  });
}

function initApp() {
  $("senderName").value = recall("senderName");
  const role = recall("role");
  if (CAN.review.concat("coordinator").includes(role)) state.role = role;
  $("roleSwitcher").value = state.role;
  placeSecondaryScreensInMain();
  bindEvents();
  setActiveScreen("milestones");
  loadAll();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initApp);
} else {
  initApp();
}

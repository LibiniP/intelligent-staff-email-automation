// Dashboard for the staff email backend. All data comes from /api; nothing is kept only in the browser.
// Dev auth: every request sends X-User / X-Role (see backend/app/auth.py). Replace once Entra ID login exists.

const API_ROLE = "hr";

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
  sent: "Sent",
  failed: "Failed",
  rejected: "Rejected",
  cancelled: "Cancelled"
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
  generation_failed: "Template Error",
  template_updated: "Template Updated",
  rule_updated: "Rule Updated"
};

const label = (map, key) => map[key] || key || "—";

// Every value put into innerHTML goes through this: staff names, subjects and typed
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
  activeScreen: "milestones",
  selectedOccasion: "All",
  searchQuery: "",
  selectedDraftId: null,
  templateSaved: false
};

const $ = (id) => document.getElementById(id);
const selectedDraft = () => state.drafts.find((d) => d.id === state.selectedDraftId) || null;
const templateFor = (occasion) => state.templates.find((t) => t.occasion === occasion && t.active) || null;
const ruleFor = (occasion) => state.rules.find((r) => r.occasion === occasion) || null;

// ---------- API ----------

async function api(path, { method = "GET", body } = {}) {
  const sender = ($("senderName") && $("senderName").value.trim()) || "Dashboard user";
  const res = await fetch(`/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", "X-User": sender, "X-Role": API_ROLE },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const data = await res.json();
      detail = Array.isArray(data.detail) ? data.detail.map((d) => d.msg).join("; ") : data.detail || detail;
    } catch (_) { /* not JSON */ }
    throw new Error(detail);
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
  try {
    const [drafts, templates, rules, audit, analytics] = await Promise.all([
      api("/drafts"), api("/templates"), api("/rules"), api("/audit?limit=200"), api("/analytics")
    ]);
    Object.assign(state, { drafts, templates, rules, audit, analytics });
    showBanner("");
  } catch (err) {
    showBanner(`Cannot reach the backend (${err.message}). Start it with: cd backend && .venv/bin/uvicorn app.main:app --reload, then reload this page.`);
  }
  renderAll();
}

// ---------- celebration and toast (unchanged look) ----------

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

// ---------- screens ----------

const SCREEN_TITLES = {
  milestones: "Upcoming Occasions",
  approval: "Email Review & Approval",
  templates: "Templates & Rules",
  audit: "Sent History & Audit",
  analytics: "Analytics",
  scheduled: "Approved & Scheduled"
};

function setActiveScreen(screenName) {
  state.activeScreen = screenName;
  $("screenTitle").textContent = SCREEN_TITLES[screenName] || "Dashboard";
  document.querySelectorAll(".nav-btn").forEach((btn) => btn.classList.toggle("active", btn.dataset.screen === screenName));
  document.querySelectorAll(".screen").forEach((sec) => sec.classList.toggle("active", sec.id === `screen-${screenName}`));
  if (screenName === "templates") renderTemplatesScreen();
  if (screenName === "approval") renderApprovalScreen();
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

function draftCard(d, extra = "") {
  return `
    <article class="card milestone-card" data-id="${escapeHtml(d.id)}">
      <span class="badge">${escapeHtml(label(OCCASION_LABELS, d.occasion))}</span>
      <h3 style="overflow-wrap: anywhere;">${escapeHtml(d.staff_full || d.staff)}</h3>
      <p style="color: var(--text-muted); font-size: 0.88rem; margin: 4px 0 10px;">${escapeHtml(d.designation)}</p>
      <p style="font-size: 0.88rem;"><strong>Department:</strong> ${escapeHtml(d.department)}</p>
      <p style="font-size: 0.88rem;"><strong>Date:</strong> ${escapeHtml(d.occasion_date)}</p>
      <p style="font-size: 0.88rem; margin-bottom: 14px;"><strong>Status:</strong> ${escapeHtml(label(STATUS_LABELS, d.status))}</p>
      ${extra}
    </article>`;
}

function renderMilestones() {
  const container = $("milestonesList");
  const query = state.searchQuery.trim().toLowerCase();
  const items = state.drafts.filter((d) =>
    d.status === "pending" &&
    (state.selectedOccasion === "All" || d.occasion === state.selectedOccasion) &&
    (!query || [d.staff_full, d.staff, d.department, label(OCCASION_LABELS, d.occasion)]
      .some((v) => String(v || "").toLowerCase().includes(query)))
  );

  if (items.length === 0) {
    container.innerHTML = `<div class="card"><p>No occasions waiting for review. Click <strong>Scan for Occasions</strong> to look for upcoming ones.</p></div>`;
    return;
  }
  container.innerHTML = items
    .map((d) => draftCard(d, `<button type="button" class="btn btn-primary review-btn" data-id="${escapeHtml(d.id)}">Review &amp; Celebrate</button>`))
    .join("");
}

function renderScheduled() {
  const container = $("scheduledList");
  const items = state.drafts.filter((d) => ["scheduled", "sent", "failed"].includes(d.status));
  if (items.length === 0) {
    container.innerHTML = `<div class="card"><p>No approved &amp; scheduled emails yet.</p></div>`;
    return;
  }
  container.innerHTML = items
    .map((d) => draftCard(d, `
      <button type="button" class="btn btn-secondary preview-scheduled-btn">Preview Email</button>
      ${d.status === "scheduled" ? `<button type="button" class="btn btn-secondary cancel-scheduled-btn" data-id="${escapeHtml(d.id)}" style="margin-left: 8px;">Cancel</button>` : ""}
      <div class="scheduled-preview-box" style="display: none; margin-top: 12px; padding: 12px; border-radius: 8px; background: var(--surface-alt, #f9f6f7); border: 1px solid rgba(138, 21, 56, 0.18); font-size: 0.86rem;">
        <p style="margin: 0 0 6px;"><strong>To:</strong> ${escapeHtml(d.to)}</p>
        <p style="margin: 0 0 6px;"><strong>Subject:</strong> ${escapeHtml(d.subject)}</p>
        <p style="margin: 0 0 8px;"><strong>${d.status === "sent" ? "Sent" : "Scheduled For"}:</strong> ${escapeHtml(formatWhen(d.scheduled_for))}</p>
        ${d.error ? `<p style="margin: 0 0 8px; color: #8A1538;"><strong>Error:</strong> ${escapeHtml(d.error)}</p>` : ""}
        <pre style="white-space: pre-wrap; word-break: break-word; margin: 0; font-family: inherit;">${escapeHtml(d.body)}</pre>
      </div>`))
    .join("");
}

function formatWhen(iso) {
  if (!iso) return "—";
  const dt = new Date(iso);
  return isNaN(dt) ? iso : dt.toLocaleString("en-IN", { year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

// ---------- templates ----------

function fillForPreview(text, d) {
  const values = d
    ? { name: d.staff_full || d.staff, department: d.department, designation: d.designation }
    : {};
  return String(text || "").replace(/\$\{?([A-Za-z_]\w*)\}?/g, (whole, key) =>
    values[key] ? values[key] : `[${key.charAt(0).toUpperCase() + key.slice(1)}]`);
}

function ensureStationeryPreview() {
  let preview = $("stationeryPreviewCard");
  if (!preview) {
    const hostCard = $("templateEditor").closest(".card") || $("screen-templates");
    preview = document.createElement("div");
    preview.id = "stationeryPreviewCard";
    preview.className = "stationery-preview";
    preview.style.marginTop = "18px";
    preview.innerHTML = `
      <div class="stationery-header">
        <span class="stationery-crest">Amrita Vishwa Vidyapeetham</span>
        <span class="stationery-seal" id="stationerySeal"></span>
      </div>
      <div class="stationery-body" id="stationeryPreviewBody"></div>`;
    hostCard.appendChild(preview);
  }
  return preview;
}

function updateStationeryPreview() {
  ensureStationeryPreview();
  const occasion = $("templateOccasionSelect").value;
  $("stationerySeal").textContent = label(OCCASION_LABELS, occasion);
  // the preview shows the selected person where known; numbers like $years show as [Years]
  $("stationeryPreviewBody").textContent = fillForPreview($("templateEditor").value, selectedDraft());
}

function renderTemplatesScreen() {
  const select = $("templateOccasionSelect");
  const d = selectedDraft();
  Array.from(select.options).forEach((opt) => {
    const locked = d && opt.value !== d.occasion;
    opt.hidden = Boolean(locked);
    opt.disabled = Boolean(locked);
  });
  if (d) select.value = d.occasion;
  loadTemplateIntoEditor(select.value);
}

function loadTemplateIntoEditor(occasion) {
  const t = templateFor(occasion);
  $("templateSubject").value = t ? t.subject : "";
  $("templateEditor").value = t ? t.body : "";
  $("templateFeedback").textContent = t ? "" : "No template exists for this occasion yet.";
  state.templateSaved = false;
  updateProceedButtonState();
  updateStationeryPreview();
}

function updateProceedButtonState() {
  const btn = $("proceedToDraftBtn");
  const ready = state.templateSaved && selectedDraft();
  btn.disabled = !ready;
  btn.classList.toggle("btn-locked", !ready);
  btn.classList.toggle("btn-primary", Boolean(ready));
  btn.title = selectedDraft() ? "" : "Pick a person on Upcoming Occasions first";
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
    const d = selectedDraft();
    // re-render this person's pending draft from the saved template (server fills the facts)
    if (d && d.status === "pending") await api(`/drafts/${d.id}/regenerate`, { method: "POST" });
    await loadAll();
    state.templateSaved = true;
    feedback.style.color = "";
    feedback.textContent = `Saved template for ${label(OCCASION_LABELS, t.occasion)}.`;
    showToast(`Saved "${label(OCCASION_LABELS, t.occasion)}" template.`);
  } catch (err) {
    state.templateSaved = false;
    feedback.style.color = "#8A1538";
    feedback.textContent = `Not saved: ${err.message}`;
  }
  updateProceedButtonState();
}

// ---------- draft & approval ----------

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
  const sender = $("senderName").value;
  $("emailSubject").value = formatSubjectWithSender($("emailSubject").value, sender);
  $("emailBody").value = formatSignOffWithSender($("emailBody").value, sender);
}

function defaultSendTime(d) {
  if (d.scheduled_for) return d.scheduled_for.slice(0, 16);
  const rule = ruleFor(d.occasion);
  const hour = String(rule ? rule.send_hour : 9).padStart(2, "0");
  return `${d.occasion_date}T${hour}:00`;
}

function renderApprovalScreen() {
  const d = selectedDraft();
  const enabled = Boolean(d && d.status === "pending");
  ["emailSubject", "emailBody", "scheduleTime", "approveBtn", "deleteDraftBtn"].forEach((id) => { $(id).disabled = !enabled; });
  if (!d) {
    $("draftRecipient").innerHTML = "Pick a person on <strong>Upcoming Occasions</strong> and click <strong>Review &amp; Celebrate</strong> to open their draft.";
    $("emailSubject").value = "";
    $("emailBody").value = "";
    $("scheduleTime").value = "";
    return;
  }
  $("draftRecipient").innerHTML =
    `<strong>To:</strong> ${escapeHtml(d.staff_full || d.staff)} (${escapeHtml(d.to)}) · ${escapeHtml(label(OCCASION_LABELS, d.occasion))} on ${escapeHtml(d.occasion_date)}`;
  $("emailSubject").value = d.subject;
  $("emailBody").value = d.body;
  $("scheduleTime").value = defaultSendTime(d);
  if ($("senderName").value.trim()) syncSenderEverywhere();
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
  if (!d) return showToast("Pick a person on Upcoming Occasions first.");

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

function clearDraftBody() {
  // keeps greeting and sign-off, clears the middle so the reviewer can rewrite it; nothing is saved until Approve
  const bodyEl = $("emailBody");
  const greeting = (bodyEl.value.match(/^(?:Dear|Respected)\s+[^,\r\n]+,/im) || ["Dear,"])[0];
  const signOff = (bodyEl.value.match(SIGN_OFF) || [""])[0];
  bodyEl.value = `${greeting}\n\n\n\n${signOff}`.trimEnd();
  const cursor = `${greeting}\n\n`.length;
  bodyEl.focus();
  bodyEl.setSelectionRange(cursor, cursor);
  showToast("Message body cleared. Write a new message, then approve.");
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
      return `
      <tr>
        <td>${escapeHtml(who)}</td>
        <td>${escapeHtml(occasion ? label(OCCASION_LABELS, occasion) : "—")}</td>
        <td>${escapeHtml(label(AUDIT_LABELS, a.action))}</td>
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
  $("kpiAudit").textContent = a.audit_records || 0;
}

function renderAll() {
  renderMilestones();
  renderScheduled();
  renderAuditTable();
  renderAnalytics();
  if (state.activeScreen === "approval") renderApprovalScreen();
}

// ---------- events ----------

function bindEvents() {
  document.querySelectorAll(".nav-btn").forEach((btn) =>
    btn.addEventListener("click", () => {
      // opening Templates from the menu is a general edit, not one person's review
      if (btn.dataset.screen === "templates" && state.activeScreen !== "templates") state.selectedDraftId = null;
      setActiveScreen(btn.dataset.screen);
    }));

  $("occasionFilter").addEventListener("change", (e) => { state.selectedOccasion = e.target.value; renderMilestones(); });
  $("searchInput").addEventListener("input", (e) => { state.searchQuery = e.target.value; renderMilestones(); });

  $("milestonesList").addEventListener("click", (e) => {
    const card = e.target.closest(".milestone-card");
    if (!card) return;
    const d = state.drafts.find((x) => String(x.id) === card.dataset.id);
    if (!d) return;
    state.selectedDraftId = d.id;
    setActiveScreen("templates");
    triggerCelebration(d.occasion);
  });

  $("templateOccasionSelect").addEventListener("change", (e) => loadTemplateIntoEditor(e.target.value));
  ["templateEditor", "templateSubject"].forEach((id) =>
    $(id).addEventListener("input", () => {
      state.templateSaved = false;
      updateProceedButtonState();
      updateStationeryPreview();
    }));
  $("saveTemplateBtn").addEventListener("click", saveTemplate);
  $("proceedToDraftBtn").addEventListener("click", () => {
    if (!state.templateSaved) return showToast("Please save the template first before proceeding.", 4500);
    setActiveScreen("approval");
  });

  $("senderName").addEventListener("input", () => {
    syncSenderEverywhere();
    // remembered per browser so every action (cancel, scan...) is logged under the right name
    try { localStorage.setItem("senderName", $("senderName").value.trim()); } catch (_) { /* storage off */ }
  });
  $("approveBtn").addEventListener("click", approveDraft);
  $("deleteDraftBtn").addEventListener("click", clearDraftBody);

  $("scheduledList").addEventListener("click", async (e) => {
    const previewBtn = e.target.closest(".preview-scheduled-btn");
    if (previewBtn) {
      const box = previewBtn.closest(".milestone-card").querySelector(".scheduled-preview-box");
      const hidden = box.style.display === "none";
      box.style.display = hidden ? "block" : "none";
      previewBtn.textContent = hidden ? "Hide Preview" : "Preview Email";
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
  try { $("senderName").value = localStorage.getItem("senderName") || ""; } catch (_) { /* storage off */ }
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

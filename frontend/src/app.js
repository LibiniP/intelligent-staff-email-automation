const initialMilestones =
  typeof INITIAL_MILESTONES !== "undefined" && Array.isArray(INITIAL_MILESTONES)
    ? INITIAL_MILESTONES
    : [];
const initialTemplates =
  typeof INITIAL_TEMPLATES !== "undefined" && typeof INITIAL_TEMPLATES === "object"
    ? INITIAL_TEMPLATES
    : {};
const initialAuditLogs =
  typeof INITIAL_AUDIT_LOGS !== "undefined" && Array.isArray(INITIAL_AUDIT_LOGS)
    ? INITIAL_AUDIT_LOGS
    : [];

const state = {
  milestones: [...initialMilestones],
  templates: structuredClone(initialTemplates),
  auditLogs: [...initialAuditLogs],
  activeScreen: "milestones",
  selectedOccasion: "All",
  searchQuery: "",
  selectedMilestoneId: initialMilestones[0]?.id || null,
  fromMilestoneReview: false
};

const OCCASION_CELEBRATIONS = {
  "Birthday": {
    emojis: ["🎉", "✨", "🌸", "🎊", "🎈", "💫"],
    poppers: true,
    count: 34
  },
  "Silver Jubilee (25 Years)": {
    emojis: ["🏅", "✨", "🥂", "🌟", "🎗️"],
    poppers: true,
    count: 28
  },
  "Joining Anniversary": {
    emojis: ["🌟", "✨", "🌿", "🎉"],
    poppers: false,
    count: 20
  },
  "Retirement": {
    emojis: ["🌺", "💐", "🌸", "✨", "🍃"],
    poppers: false,
    count: 24
  }
};

function getCelebrationLayer() {
  let layer = document.getElementById("celebrationLayer");
  if (!layer) {
    layer = document.createElement("div");
    layer.id = "celebrationLayer";
    layer.className = "celebration-layer";
    document.body.appendChild(layer);
  }
  return layer;
}

function triggerCelebration(occasion) {
  const config =
    OCCASION_CELEBRATIONS[occasion] || OCCASION_CELEBRATIONS["Joining Anniversary"];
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

    const leftPercent = Math.random() * 100;
    const delaySec = Math.random() * 0.65;
    const durationSec = 2.6 + Math.random() * 1.6;
    const swayPx = (Math.random() > 0.5 ? 1 : -1) * (25 + Math.random() * 45);
    const fontSizeRem = 1.05 + Math.random() * 0.7;

    piece.style.left = `${leftPercent}%`;
    piece.style.fontSize = `${fontSizeRem.toFixed(2)}rem`;
    piece.style.animationDelay = `${delaySec.toFixed(2)}s`;
    piece.style.setProperty("--fall-duration", `${durationSec.toFixed(2)}s`);
    piece.style.setProperty("--sway-x", `${swayPx.toFixed(0)}px`);

    layer.appendChild(piece);
    setTimeout(() => piece.remove(), (delaySec + durationSec + 0.2) * 1000);
  }
}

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
  const titleEl = document.getElementById("screenTitle");
  if (screenName === "templates" && !state._keepReviewRecipient) {
    state.fromMilestoneReview = false;
  }
  if (titleEl) {
    titleEl.textContent = SCREEN_TITLES[screenName] || "Dashboard";
  }

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.screen === screenName);
  });

  document.querySelectorAll(".screen").forEach((sec) => {
    sec.classList.toggle("active", sec.id === `screen-${screenName}`);
  });
  if (screenName === "approval") {
    if (!state.fromMilestoneReview) {
      state.selectedMilestoneId = null;
    }
    state.fromMilestoneReview = false;
    const s = document.getElementById("senderName");
    const r = document.getElementById("recipientEmail");
    const sub = document.getElementById("emailSubject");
    const b = document.getElementById("emailBody");
    const dt = document.getElementById("scheduleDateTime");
    if (s) s.value = "";
    if (r) r.value = "";
    if (sub) sub.value = "";
    if (b) b.value = "";
    if (dt) dt.value = "";
  }
  renderAll();
  if (screenName === "approval") {
    const senderReset = document.getElementById("senderName");
    if (senderReset) senderReset.value = "";
    const schedReset = document.getElementById("scheduleDateTime");
    if (schedReset) schedReset.value = "";
    if (screenName === "approval") {
      const dt = document.getElementById("scheduleDateTime");
      if (dt) dt.value = "";
    }
    if (screenName === "approval") {
      const dt =
        document.getElementById("scheduleDateTime") ||
        document.getElementById("scheduledDate") ||
        document.querySelector('#screen-approval input[type="datetime-local"]');
      if (dt) dt.value = "";
    }
  }
}

function getFilteredMilestones() {
  return state.milestones.filter((item) => {
    const matchesOccasion =
      !state.selectedOccasion ||
      state.selectedOccasion === "All" ||
      state.selectedOccasion === "All Occasions" ||
      item.occasion === state.selectedOccasion;

    const query = (state.searchQuery || "").trim().toLowerCase();
    const matchesSearch =
      !query ||
      String(item.staffName || "").toLowerCase().includes(query) ||
      String(item.department || "").toLowerCase().includes(query) ||
      String(item.occasion || "").toLowerCase().includes(query);
      const isNotScheduled = item.status !== "Approved & Scheduled";
    return isNotScheduled && matchesOccasion && matchesSearch;
  });
}

function renderMilestones() {
  const container = document.getElementById("milestonesList");
  if (!container) return;

  const filtered = getFilteredMilestones();

  if (filtered.length === 0) {
    container.innerHTML = `<div class="card"><p>No matching staff milestones found.</p></div>`;
    return;
  }

  container.innerHTML = filtered
    .map(
      (item) => `
      <article class="card milestone-card" data-id="${item.id}">
        <span class="badge">${item.occasion}</span>
        <h3>${item.staffName}</h3>
        <p style="color: var(--text-muted); font-size: 0.88rem; margin: 4px 0 10px;">${item.role || ""}</p>
        <p style="font-size: 0.88rem;"><strong>Department:</strong> ${item.department || ""}</p>
        <p style="font-size: 0.88rem;"><strong>Date:</strong> ${item.date || ""}</p>
        <p style="font-size: 0.88rem; margin-bottom: 14px;"><strong>Status:</strong> ${item.status || "Pending Review"}</p>
        <button type="button" class="btn btn-primary review-btn" data-id="${item.id}">
          Review &amp; Celebrate
        </button>
      </article>
    `
    )
    .join("");
}

function renderScheduledMilestones() {
  const container = document.getElementById("scheduledList");
  if (!container) return;

  const scheduledItems = [
    ...state.milestones.filter((item) => item.status === "Approved & Scheduled"),
    ...(state.customScheduled || []).map((c) => ({
      id: c.id,
      occasion: c.occasion || "Custom Email",
      staffName: c.recipientEmail,
      role: c.role || "Direct Recipient",
      department: c.department || "—",
      date: c.scheduledFor ? c.scheduledFor.slice(0, 10) : "Scheduled",
      scheduledFor: c.scheduledFor,
      subject: c.subject,
      body: c.body,
      status: c.status || "Approved & Scheduled"
    }))
  ];

  if (scheduledItems.length === 0) {
    container.innerHTML = `<div class="card"><p>No approved &amp; scheduled milestones yet.</p></div>`;
    return;
  }

  container.innerHTML = scheduledItems
    .map((item) => {
      const occasionLabel = item.occasion || "Milestone";
      const rawSubject = item.subject || `Warm ${occasionLabel} Greetings — Amrita Vishwa Vidyapeetham`;
      const subjectText =
        item.occasion && !new RegExp(item.occasion, "i").test(rawSubject)
          ? rawSubject.replace(
              /Warm\s+.+?\s+Greetings/i,
              `Warm ${item.occasion} Greetings`
            )
          : rawSubject;
      let bodyText = item.body || item.draftBody || "No message body recorded.";
      if (item.occasion === "Birthday" && /25 years|silver jubilee/i.test(bodyText)) {
        bodyText = bodyText.replace(
          /Heartfelt congratulations on completing 25 years of service at Amrita\. Your legacy in [^\n.]+ is deeply valued\./i,
          "Wishing you a joyful birthday and a wonderful year ahead."
        );
      }
      const scheduledWhen = item.scheduledFor || item.date || "Scheduled";

      return `
      <article class="card milestone-card" data-id="${item.id}">
        <span class="badge">${item.occasion}</span>
        <h3 style="overflow-wrap: anywhere; word-break: break-word;">${item.staffName}</h3>
        <p style="color: var(--text-muted); font-size: 0.88rem; margin: 4px 0 10px;">${item.role || ""}</p>
        <p style="font-size: 0.88rem;"><strong>Department:</strong> ${item.department || ""}</p>
        <p style="font-size: 0.88rem;"><strong>Date:</strong> ${item.date || ""}</p>
        <p style="font-size: 0.88rem; margin-bottom: 12px;"><strong>Status:</strong> ${item.status}</p>
        <button type="button" class="btn btn-secondary preview-scheduled-btn" data-id="${item.id}">
          Preview Sent Email
        </button>
        <div class="scheduled-preview-box" style="display: none; margin-top: 12px; padding: 12px; border-radius: 8px; background: var(--surface-alt, #f9f6f7); border: 1px solid rgba(138, 21, 56, 0.18); font-size: 0.86rem;">
          <p style="margin: 0 0 6px;"><strong>Subject:</strong> ${subjectText}</p>
          <p style="margin: 0 0 8px;"><strong>Scheduled For:</strong> ${scheduledWhen}</p>
          <pre style="white-space: pre-wrap; word-break: break-word; margin: 0; font-family: inherit;">${bodyText}</pre>
        </div>
      </article>
    `;
    })
    .join("");
}

function getMilestoneField(m, keys, fallback = "") {
  if (!m) return fallback;
  for (const k of keys) {
    if (m[k] !== undefined && m[k] !== null && String(m[k]).trim() !== "") {
      return String(m[k]);
    }
  }
  return fallback;
}

function formatSubjectWithSender(subjectText, senderName) {
  const cleanSender = (senderName || "").trim();
  let raw = String(subjectText || "").trim();

  raw = raw
    .replace(/\s*—\s*[^—]+?,\s*Amrita Vishwa Vidyapeetham$/i, "")
    .replace(/\s*—\s*Amrita Vishwa Vidyapeetham$/i, "")
    .replace(/\s*—\s*Amrita$/i, "")
    .replace(/\s+at\s+Amrita$/i, "");

  return cleanSender
    ? `${raw} — ${cleanSender}, Amrita Vishwa Vidyapeetham`
    : `${raw} — Amrita Vishwa Vidyapeetham`;
}

function formatSignOffWithSender(bodyText, senderName) {
  const cleanSender = (senderName || "").trim();
  const signOffBlock = cleanSender
    ? `${cleanSender}\nAmrita Vishwa Vidyapeetham`
    : "Amrita Vishwa Vidyapeetham";

  const updated = String(bodyText || "");
  const signOffPattern =
    /((?:Warm regards|With gratitude|Warmest wishes|Best regards|Sincerely),\s*\n)([\s\S]*)$/i;

  if (signOffPattern.test(updated)) {
    return updated.replace(signOffPattern, `$1${signOffBlock}`);
  }
  return updated;
}

function buildReadyDraft(milestone) {
  const occasion = getMilestoneField(milestone, ["occasion", "occasionType", "type"], "Birthday");
  const staffName = getMilestoneField(
    milestone,
    ["staffName", "name", "facultyName"],
    "Dr. Lakshmi Narayanan"
  );
  const department = getMilestoneField(milestone, ["department", "dept"], "ECE");
  const role = getMilestoneField(milestone, ["role", "designation"], "Faculty Member");
  const dateVal = getMilestoneField(milestone, ["date", "milestoneDate"], "");

  const senderEl = document.getElementById("senderName");
  const cleanSender = (senderEl && senderEl.value.trim()) || "";
  const signOffName = cleanSender
    ? `${cleanSender}\nAmrita Vishwa Vidyapeetham`
    : "Amrita Vishwa Vidyapeetham";

  const tpl = state.templates ? state.templates[occasion] : null;

  const rawSubject =
    getMilestoneField(milestone, ["subject", "emailSubject"], "") ||
    (typeof tpl === "object" && tpl && tpl.subject) ||
    `Warm ${occasion} Greetings — Amrita Vishwa Vidyapeetham`;

  const rawBody =
    (milestone && milestone._templateUpdated && (typeof tpl === "string" ? tpl : tpl && tpl.body)) ||
    getMilestoneField(milestone, ["body", "emailBody", "draft", "message"], "") ||
    (typeof tpl === "string" ? tpl : tpl && tpl.body) ||
    `Respected {{name}},\n\nI extend my warmest wishes on your {{occasion}}. May the year ahead bring you good health, joy, and continued fulfillment.\n\nWarm regards,\n${signOffName}`;

  const replacePlaceholders = (text) =>
    String(text)
      .replace(/\{\{\s*name\s*\}\}/gi, staffName)
      .replace(/\{\{\s*staffName\s*\}\}/gi, staffName)
      .replace(/\{\{\s*department\s*\}\}/gi, department)
      .replace(/\{\{\s*dept\s*\}\}/gi, department)
      .replace(/\{\{\s*role\s*\}\}/gi, role)
      .replace(/\{\{\s*occasion\s*\}\}/gi, occasion)
      .replace(/\{\{\s*date\s*\}\}/gi, dateVal);

  const personalizedBody = replacePlaceholders(rawBody)
    .replace(/^Respected\s+[^,\n]+,/i, `Respected ${staffName},`)
    .replace(/On behalf of the Amrita faculty and administrative team, we extend our/gi, "I extend my")
    .replace(/from all of us in \{\{department\}\} at Amrita/gi, "from me")
    .replace(/from all of us at Amrita/gi, "from me")
    .replace(/Amrita Staff Communications/gi, signOffName);

  return {
    subject: formatSubjectWithSender(replacePlaceholders(rawSubject), cleanSender),
    body: formatSignOffWithSender(personalizedBody, cleanSender),
    dateVal
  };
}

function populateDraftForMilestone(milestone) {
  if (!milestone) return;
  const subjectEl =
    document.getElementById("emailSubject") || document.getElementById("subjectInput");
  const bodyEl =
    document.getElementById("emailBody") || document.getElementById("messageDraft");
  const scheduleEl =
    document.getElementById("scheduleTime") || document.getElementById("scheduledDateTime");

  const draft = buildReadyDraft(milestone);
  const fullName = (milestone.staffName || "").trim();
  const cleanBody = (draft.body || "")
    .replace(/\{\{name\}\}/gi, fullName)
    .replace(/\{\{department\}\}/gi, milestone.department || "")
    .replace(/^(Dear|Respected)\s+[^,\n]+,/im, fullName ? `$1 ${fullName},` : "$1,");

  if (subjectEl) subjectEl.value = draft.subject;
  if (bodyEl) bodyEl.value = cleanBody;

  if (scheduleEl) {
    if (milestone.scheduledFor) {
      scheduleEl.value = milestone.scheduledFor;
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(draft.dateVal)) {
      scheduleEl.value = `${draft.dateVal}T09:00`;
    } else if (!scheduleEl.value) {
      scheduleEl.value = "2026-12-15T09:00";
    }
  }
}

function syncDraftForReview(milestone) {
  if (!milestone) return;
  window.__allowDraftSync = true;
  const subjectEl =
    document.getElementById("emailSubject") || document.getElementById("subjectInput");
  const bodyEl =
    document.getElementById("emailBody") || document.getElementById("messageDraft");
  const scheduleEl =
    document.getElementById("scheduleTime") || document.getElementById("scheduledDateTime");

  const draft = buildReadyDraft(milestone);
  const fullName = (milestone.staffName || "").trim();
  const cleanBody = (draft.body || "")
    .replace(/\{\{name\}\}/gi, fullName)
    .replace(/\{\{department\}\}/gi, milestone.department || "")
    .replace(/^(Dear|Respected)\s+[^,\n]+,/im, fullName ? `$1 ${fullName},` : "$1,");

  if (subjectEl) subjectEl.value = draft.subject;
  if (bodyEl) bodyEl.value = "";

  if (scheduleEl) {
    if (milestone.scheduledFor) {
      scheduleEl.value = milestone.scheduledFor;
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(draft.dateVal)) {
      scheduleEl.value = `${draft.dateVal}T09:00`;
    } else if (!scheduleEl.value) {
      scheduleEl.value = "2026-12-15T09:00";
    }
  }
}

function renderApprovalScreen() {
  const senderInput = document.getElementById("senderName");
  if (senderInput && !document.getElementById("recipientEmail")) {
    const fieldWrap = document.createElement("div");
    fieldWrap.style.marginTop = "12px";
    fieldWrap.innerHTML = `
      <label for="recipientEmail" style="display: block; font-weight: 600; margin-bottom: 6px;">Receiver's Email ID</label>
      <input type="email" id="recipientEmail" placeholder="e.g., receiver@amrita.edu" style="width: 100%; padding: 10px 12px; border: 1px solid var(--border, #d8ced1); border-radius: 8px;" />
    `;
    const senderBlock = senderInput.parentElement;
    if (senderBlock && senderBlock.parentElement) {
      senderBlock.parentElement.insertBefore(fieldWrap, senderBlock.nextSibling);
    }
  }

  const contextBox = document.getElementById("contextDetails");
  const milestone = state.selectedMilestoneId
    ? state.milestones.find((m) => String(m.id) === String(state.selectedMilestoneId))
    : null;

  if (!milestone) {
    if (contextBox) {
      contextBox.innerHTML = `<p>Custom email draft — enter receiver's email ID, subject, and message.</p>`;
    }
    return;
  }

  if (contextBox) {
    contextBox.innerHTML = `
      <p style="margin-top: 10px;"><strong>Name:</strong> ${milestone.staffName}</p>
      <p><strong>Role:</strong> ${milestone.role || ""}</p>
      <p><strong>Department:</strong> ${milestone.department || ""}</p>
      <p><strong>Occasion:</strong> ${milestone.occasion || ""}</p>
      <p><strong>Milestone Date:</strong> ${milestone.date || ""}</p>
      <p><strong>Current Status:</strong> ${milestone.status || "Pending Review"}</p>
    `;
  }
  const bodyEl =
  document.getElementById("emailBody") ||
  document.getElementById("messageDraft") ||
  document.querySelector("#screen-approval textarea");

if (bodyEl) {
  if (state.loadSyncedTemplateInDraft) {
    bodyEl.value =
      state.syncedTemplateBody ||
      milestone.draftBody ||
      milestone.body ||
      "";
    state.loadSyncedTemplateInDraft = false;
  } else {
    bodyEl.value = "";
  }
}
}

function ensureStationeryPreview() {
  const screen = document.getElementById("screen-templates");
  if (!screen) return null;

  let preview = document.getElementById("stationeryPreviewCard");
  if (!preview) {
    const bodyEl =
      document.getElementById("templateBody") ||
      document.getElementById("templateEditor") ||
      screen.querySelector("textarea");
    const hostCard = bodyEl ? bodyEl.closest(".card") || screen : screen;

    preview = document.createElement("div");
    preview.id = "stationeryPreviewCard";
    preview.className = "stationery-preview";
    preview.style.marginTop = "18px";
    preview.innerHTML = `
      <div class="stationery-header">
        <span class="stationery-crest">Amrita Vishwa Vidyapeetham</span>
        <span class="stationery-seal" id="stationerySeal">Birthday</span>
      </div>
      <div class="stationery-body" id="stationeryPreviewBody"></div>
    `;
    hostCard.appendChild(preview);
  }
  return preview;
}

function updateStationeryPreview(occasionName, rawText) {
  ensureStationeryPreview();
  const sealEl = document.getElementById("stationerySeal");
  const bodyOut = document.getElementById("stationeryPreviewBody");
  if (!sealEl || !bodyOut) return;

  const resolved = (rawText || "")
    .replace(/\{\{name\}\}/gi, "[Recipient Name]")
    .replace(/\{\{department\}\}/gi, "[Department]")
    .replace(/\{\{role\}\}/gi, "[Role]")
    .replace(/\{\{occasion\}\}/gi, occasionName || "Milestone");

  sealEl.textContent = occasionName || "Milestone";
  bodyOut.textContent = resolved;
}

function loadTemplateForOccasion(occasionName) {
  const tpl = state.templates ? state.templates[occasionName] : null;
  const bodyEl =
    document.getElementById("templateBody") ||
    document.getElementById("templateEditor") ||
    document.querySelector("#screen-templates textarea");
  const approvalEl =
    document.getElementById("requireApproval") ||
    document.querySelector('#screen-templates input[type="checkbox"]');

  if (tpl) {
    const text = typeof tpl === "string" ? tpl : tpl.body || "";
    if (bodyEl) bodyEl.value = text;
    if (approvalEl && typeof tpl === "object") {
      approvalEl.checked = Boolean(tpl.requiresApproval);
    }
  }

  updateStationeryPreview(occasionName, bodyEl ? bodyEl.value : "");
}

function renderTemplatesScreen() {
  const selectEl =
    document.getElementById("templateOccasionSelect") ||
    document.getElementById("templateOccasion") ||
    document.querySelector("#screen-templates select");
  const editorEl =
    document.getElementById("templateEditor") ||
    document.getElementById("templateBody") ||
    document.querySelector("#screen-templates textarea");

  if (!selectEl || !editorEl) return;

  const occasion = selectEl.value || "Birthday";
  const tpl = state.templates ? state.templates[occasion] : null;
  const bodyText =
    typeof tpl === "string"
      ? tpl
      : (tpl && tpl.body) ||
        `Respected {{name}},\n\nI extend my warmest wishes on your {{occasion}}. May the year ahead bring you good health, joy, and continued fulfillment.\n\nWarm regards,\n{{senderName}}`;

  editorEl.value = bodyText;
  updateStationeryPreview(occasion, bodyText);
}

function renderAuditTable() {
  const tbody = document.getElementById("auditTableBody");
  if (!tbody) return;

  if (!Array.isArray(state.auditLogs) || state.auditLogs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5">No communication or audit events recorded yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = state.auditLogs
    .map(
      (log) => `
      <tr>
        <td>${log.staffName || "—"}</td>
        <td>${log.occasion || "—"}</td>
        <td>${log.status || "—"}</td>
        <td>${log.timestamp || "Just now"}</td>
        <td>${log.reviewer || "Approver"}</td>
      </tr>
    `
    )
    .join("");
}

function renderAnalytics() {
  const total = state.milestones.length;
  const pending = state.milestones.filter((m) => m.status === "Pending Review").length;
  const approved = state.milestones.filter(
    (m) => m.status === "Approved & Scheduled" || m.status === "Approved"
  ).length;
  const auditCount = state.auditLogs.length;

  const kpiTotal = document.getElementById("kpiTotal");
  const kpiPending = document.getElementById("kpiPending");
  const kpiScheduled = document.getElementById("kpiScheduled");
  const kpiApproved = document.getElementById("kpiApproved");
  const kpiAudit = document.getElementById("kpiAudit");

  if (kpiTotal) kpiTotal.textContent = total;
  if (kpiPending) kpiPending.textContent = pending;
  if (kpiScheduled) kpiScheduled.textContent = approved;
  if (kpiApproved) kpiApproved.textContent = approved;
  if (kpiAudit) kpiAudit.textContent = auditCount;
}

function renderAll() {
  renderMilestones();
  renderScheduledMilestones();
  renderApprovalScreen();
  renderTemplatesScreen();
  renderAuditTable();
  renderAnalytics();
}

function addAuditEntry(staffName, occasion, status, reviewer = "Faculty Coordinator") {
  const now = new Date();
  const formatted = now.toLocaleString("en-IN", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });

  state.auditLogs.unshift({
    staffName,
    occasion,
    status,
    timestamp: formatted,
    reviewer
  });
}

function syncSenderEverywhere() {
  const senderEl = document.getElementById("senderName");
  const subjectEl =
    document.getElementById("emailSubject") || document.getElementById("subjectInput");
  const bodyEl =
    document.getElementById("emailBody") || document.getElementById("messageDraft");

  if (!senderEl) return;
  const senderVal = senderEl.value;

  if (subjectEl) {
    subjectEl.value = formatSubjectWithSender(subjectEl.value, senderVal);
  }
  if (bodyEl) {
    bodyEl.value = formatSignOffWithSender(bodyEl.value, senderVal);
  }
}

function showToast(message, durationMs = 2600) {
  let toast = document.getElementById("toastBanner");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toastBanner";
    toast.className = "toast-banner";
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, durationMs);
}

function placeSecondaryScreensInMain() {
  const mainEl = document.querySelector("main.main-content");
  if (!mainEl) return;

  const topbar = mainEl.querySelector("header.topbar");
  const ids = ["screen-templates", "screen-audit", "screen-analytics"];

  ids.forEach((id) => {
    const sec = document.getElementById(id);
    if (!sec) return;
    if (sec.parentElement !== mainEl) {
      if (topbar && topbar.nextSibling) {
        mainEl.insertBefore(sec, topbar.nextSibling);
      } else {
        mainEl.appendChild(sec);
      }
    }
  });
}

function bindEvents() {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.screen) {
        setActiveScreen(btn.dataset.screen);
      }
    });
  });

  const occasionFilter = document.getElementById("occasionFilter");
  if (occasionFilter) {
    occasionFilter.addEventListener("change", (e) => {
      state.selectedOccasion = e.target.value;
      renderMilestones();
    });
  }

  const searchInput = document.getElementById("searchInput");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderMilestones();
    });
  }

  const milestonesList = document.getElementById("milestonesList");
  if (milestonesList) {
    milestonesList.addEventListener("click", (e) => {
      const card = e.target.closest(".milestone-card");
      if (!card) return;

      const clickedId = card.dataset.id;
      const chosen = state.milestones.find((m) => String(m.id) === String(clickedId));
      if (!chosen) return;

      state.selectedMilestoneId = String(chosen.id);
      state.selectedMilestoneId = String(chosen.id);
  state.activeTemplateOccasion = chosen.occasion;
  isTemplateSaved = false;
  if (typeof updateProceedButtonState === "function") {
    updateProceedButtonState();
  }

  state.fromMilestoneReview = true;
  state._keepReviewRecipient = true;
  setActiveScreen("templates");
  state._keepReviewRecipient = false;

  const occSelect =
    document.getElementById("templateOccasionSelect") ||
    document.getElementById("templateOccasion") ||
    document.querySelector("#screen-templates select");

  if (occSelect) {
    occSelect.value = chosen.occasion;
    Array.from(occSelect.options).forEach((opt) => {
      const matches = String(opt.value) === String(chosen.occasion);
      opt.hidden = !matches;
      opt.disabled = !matches;
    });
  }
  if (typeof loadTemplateForOccasion === "function") {
    loadTemplateForOccasion(chosen.occasion);
  }
  const editorEl =
    document.getElementById("templateEditor") ||
    document.getElementById("templateBody") ||
    document.querySelector("#screen-templates textarea");

  if (editorEl && chosen.staffName) {
    editorEl.value = editorEl.value
      .replace(/\{\{\s*name\s*\}\}/gi, chosen.staffName)
      .replace(/\[Recipient Name\]/gi, chosen.staffName);
    editorEl.dispatchEvent(new Event("input", { bubbles: true }));
  }
  if (editorEl && chosen.date) {
    editorEl.value = editorEl.value
      .replace(/\{\{\s*date\s*\}\}/gi, chosen.date)
      .replace(/\[Date\]/gi, chosen.date);
    editorEl.dispatchEvent(new Event("input", { bubbles: true }));
  }
  triggerCelebration(chosen.occasion);
    });
  }
  
  const approveBtn = document.getElementById("approveBtn");
  if (approveBtn) {
    approveBtn.addEventListener("click", () => {
      const senderInput =
        document.getElementById("senderName") ||
        document.querySelector('#screen-review input[type="text"]');
      const reviewerName = senderInput ? senderInput.value.trim() : "";

      if (!reviewerName) {
        showToast("Please enter your name in 'Your Name (Sender)' before approving.", 5500);
        if (senderInput) {
          senderInput.style.borderColor = "#8A1538";
          senderInput.focus();
        }
        return;
      }

      if (senderInput) {
        senderInput.style.borderColor = "";
      }

      const current = state.milestones.find(
        (m) => String(m.id) === String(state.selectedMilestoneId)
      );

      const subjectEl = document.getElementById("emailSubject");
      const bodyEl = document.getElementById("emailBody");
      const cleanBody = bodyEl ? bodyEl.value.trim() : "";
      const withoutGreetingAndSignOff = cleanBody
      .replace(/^(?:Dear|Respected)\s+[^\r\n]+(?:\r?\n)+/i, "")
      .replace(/(?:\r?\n)*Warm regards[\s\S]*$/i, "")
      .trim();

    if (!cleanBody || !withoutGreetingAndSignOff) {
      showToast("Missing body: please write a message body before approving & scheduling.", 5000);
      if (bodyEl) {
        bodyEl.style.borderColor = "#8A1538";
        bodyEl.focus();
      }
      return;
    }
    if (bodyEl) {
      bodyEl.style.borderColor = "";
    }
    if (!current) {
        const recipientInput = document.getElementById("recipientEmail");
        const scheduleInput =
          document.getElementById("scheduleDateTime") ||
          document.querySelector('#screen-approval input[type="datetime-local"]');
        const recipientEmail = recipientInput ? recipientInput.value.trim() : "";

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!recipientEmail || !emailRegex.test(recipientEmail)) {
          showToast("Please enter a valid Receiver's Email ID before approving & scheduling.", 5000);
          if (recipientInput) {
            recipientInput.style.borderColor = "#8A1538";
            recipientInput.focus();
          }
          return;
        }
        if (recipientInput) recipientInput.style.borderColor = "";

        state.customScheduled = state.customScheduled || [];
        state.customScheduled.unshift({
          id: `custom-${Date.now()}`,
          recipientEmail,
          subject: (subjectEl && subjectEl.value.trim()) || `Greetings — ${reviewerName}, Amrita Vishwa Vidyapeetham`,
          body: cleanBody,
          scheduledFor: (scheduleInput && scheduleInput.value) || "Scheduled",
          status: "Approved & Scheduled"
        });

        try {
          if (typeof addAuditEntry === "function") {
            addAuditEntry(recipientEmail, "Custom Email", "Approved & Scheduled", reviewerName);
          }
          if (typeof triggerCelebration === "function") {
            triggerCelebration("Joining Anniversary");
          }
          if (typeof renderAll === "function") {
            renderAll();
          }
          if (typeof showToast === "function") {
            showToast(`Approved & scheduled email for ${recipientEmail}`);
          }
        } finally {
          if (typeof setActiveScreen === "function") {
            setActiveScreen("scheduled");
          }
        }
        return;
      }
      current.subject = (subjectEl && subjectEl.value.trim()) || current.subject;
      current.body = cleanBody;
      current.status = "Approved & Scheduled";

      addAuditEntry(current.staffName, current.occasion, "Approved & Scheduled", reviewerName);
      triggerCelebration(current.occasion);
      renderAll();
      showToast(`Approved & scheduled email for ${current.staffName}`);
      setActiveScreen("milestones");
      state.selectedMilestoneId = null;
      state.templates = structuredClone(initialTemplates);
      if (typeof isTemplateSaved !== "undefined") isTemplateSaved = false;

      const occSelect =
        document.getElementById("templateOccasionSelect") ||
        document.getElementById("templateOccasion") ||
        document.querySelector("#screen-templates select");
      if (occSelect) {
        Array.from(occSelect.options).forEach((opt) => {
          opt.hidden = false;
          opt.disabled = false;
        });
        occSelect.value = "Birthday";
        if (typeof loadTemplateForOccasion === "function") {
          loadTemplateForOccasion("Birthday");
        }
      }

      const ta = document.querySelector("#screen-templates textarea");
      if (ta && typeof updateStationeryPreview === "function") {
        updateStationeryPreview("Birthday", ta.value);
      }

      const feedbackEl = document.getElementById("templateFeedback");
      if (feedbackEl) {
        feedbackEl.textContent = "";
      }

      const screenEl = document.getElementById("screen-templates");
      if (screenEl) {
        screenEl.querySelectorAll("*").forEach((el) => {
          if (
            el.children.length === 0 &&
            typeof el.textContent === "string" &&
            el.textContent.trim().toLowerCase().startsWith("saved template")
          ) {
            el.textContent = "";
          }
        });
      }

      if (typeof updateProceedButtonState === "function") {
        updateProceedButtonState();
      }
    });
  }

  const deleteDraftEl =
    document.getElementById("deleteDraftBtn") || document.getElementById("rejectBtn");
  if (deleteDraftEl) {
    deleteDraftEl.addEventListener("click", () => {
      const current = state.milestones.find(
        (m) => String(m.id) === String(state.selectedMilestoneId)
      );
      if (!current) return;

      const subjEl = document.getElementById("emailSubject");
      const bodyEl = document.getElementById("emailBody");
      const senderEl = document.getElementById("senderName");

      const cleanSender = (senderEl && senderEl.value.trim()) || "";

      const keptSubject =
      (subjEl && subjEl.value.trim()) ||
      state.syncedSubject ||
      "";

      const signOffBlock = cleanSender
        ? `${cleanSender}\nAmrita Vishwa Vidyapeetham`
        : "Amrita Vishwa Vidyapeetham";
      const currentText = bodyEl ? bodyEl.value : "";
      const salutationMatch = currentText.match(/^(?:Dear|Respected)\s+([^,\r\n]+),/im);
      const syncedRecipient =
      (salutationMatch && salutationMatch[1].trim()) ||
      "[Recipient Name]";

      const bodyWithoutMiddle = `Respected ${syncedRecipient},\n\n\n\nWarm regards,\n${signOffBlock}`;

      current.subject = keptSubject;
      current.body = bodyWithoutMiddle;
      current.draftBody = bodyWithoutMiddle;
      current.status = "Draft Cleared";

      if (subjEl && keptSubject) subjEl.value = keptSubject;
      if (bodyEl) {
        bodyEl.value = bodyWithoutMiddle;
        const cursorPos = `Respected ${syncedRecipient},\n\n`.length;
        bodyEl.focus();
        bodyEl.setSelectionRange(cursorPos, cursorPos);
      }

      addAuditEntry(
        syncedRecipient,
        current.occasion,
        "Draft Message Cleared",
        cleanSender || undefined
      );
      showToast(`Deleted message body for ${syncedRecipient}`);
      renderAuditTable();
      renderAnalytics();
    });
  }

  let isTemplateSaved = false;

function updateProceedButtonState() {
  const proceedBtn = document.getElementById("proceedToDraftBtn");
  if (!proceedBtn) return;

  if (isTemplateSaved) {
    proceedBtn.disabled = false;
    proceedBtn.classList.remove("btn-locked");
    proceedBtn.classList.add("btn-primary");
  } else {
    proceedBtn.disabled = true;
    proceedBtn.classList.remove("btn-primary");
    proceedBtn.classList.add("btn-locked");
  }
}

updateProceedButtonState();

const tplEditorEl =
  document.getElementById("templateEditor") ||
  document.getElementById("templateBody");
if (tplEditorEl) {
  tplEditorEl.addEventListener("input", () => {
    isTemplateSaved = false;
    updateProceedButtonState();
  });
}

const tplOccasionEl =
  document.getElementById("templateOccasionSelect") ||
  document.getElementById("templateOccasion") ||
  document.querySelector("#screen-templates select");
if (tplOccasionEl) {
  tplOccasionEl.addEventListener("change", () => {
    isTemplateSaved = false;
    updateProceedButtonState();
  });
}
  const saveTemplateBtn =
    document.getElementById("saveTemplateBtn") ||
    document.querySelector("#screen-templates .btn-primary");
  if (saveTemplateBtn) {
    saveTemplateBtn.addEventListener("click", () => {
      const occSelect =
        document.getElementById("templateOccasionSelect") ||
        document.getElementById("templateOccasion") ||
        document.querySelector("#screen-templates select");
      const occ = occSelect ? occSelect.value : "Birthday";
      const bodyEl =
        document.getElementById("templateEditor") ||
        document.getElementById("templateBody") ||
        document.querySelector("#screen-templates textarea");
      const approvalEl =
        document.getElementById("requireApproval") ||
        document.querySelector('#screen-templates input[type="checkbox"]');
      const feedbackEl = document.getElementById("templateFeedback");

      const rawBody = bodyEl ? bodyEl.value.trim() : "";
      if (!rawBody) {
        showToast("Please enter template text before saving.");
        return;
      }

      state.templates[occ] = {
        body: rawBody,
        requiresApproval: approvalEl ? approvalEl.checked : false
      };

      updateStationeryPreview(occ, rawBody);
      isTemplateSaved = true;
      updateProceedButtonState();
      state.milestones.forEach((m) => {
        if (String(m.occasion).toLowerCase() === String(occ).toLowerCase()) {
          const fullName = (m.staffName || "").trim();
          const renderedBody = rawBody
            .replace(/\{\{name\}\}/gi, fullName)
            .replace(/\{\{department\}\}/gi, m.department || "")
            .replace(/^(Dear|Respected)\s+[^\n]+,/im, `$1 ${fullName},`);

          m._templateUpdated = true;
          m.subject = "";
          m.body = renderedBody;
          m.draftBody = renderedBody;
          m.status = "Pending Review";
        }
      });

      if (feedbackEl) {
        feedbackEl.textContent = `Saved template for ${occ}.`;
      }

      renderApprovalScreen();
      showToast(`Saved "${occ}" template rule.`);
    });
  }

  const proceedToDraftBtn = document.getElementById("proceedToDraftBtn");
  if (proceedToDraftBtn) {
    proceedToDraftBtn.addEventListener("click", () => {
      if (!isTemplateSaved) {
        const feedbackEl = document.getElementById("templateFeedback");
        if (feedbackEl) {
        feedbackEl.textContent =
          "Please click 'Save Template Rule' before proceeding to Draft & Schedule.";
        feedbackEl.style.color = "#8A1538";
  }
  if (typeof showToast === "function") {
    showToast("Please save the template rule first before proceeding.", 4500);
  }
  return;
}
const activeOccSelect =
    document.getElementById("templateOccasionSelect") ||
    document.getElementById("templateOccasion") ||
    document.querySelector("#screen-templates select");
  const selectedOcc = activeOccSelect ? activeOccSelect.value : "Birthday";
  const savedTemplateObj = state.templates && state.templates[selectedOcc];

  state.activeTemplateOccasion = selectedOcc;

 const matchingMilestone = state.selectedMilestoneId
    ? state.milestones.find((m) => String(m.id) === String(state.selectedMilestoneId))
    : null;
  if (matchingMilestone) {
    state.selectedMilestoneId = matchingMilestone.id;
    state.fromMilestoneReview = true;
  }else {
    state.selectedMilestoneId = null;
    state.fromMilestoneReview = false;
    state.syncedTemplateBody = "";
    state.syncedSubject = "";
  }
const currentEditor =
  document.getElementById("templateEditor") ||
  document.getElementById("templateBody") ||
  document.querySelector("#screen-templates textarea");
const latestBody =
    (currentEditor && currentEditor.value) ||
    (savedTemplateObj && savedTemplateObj.body) ||
    state.syncedTemplateBody ||
    "";
  const recipientName =
    matchingMilestone && matchingMilestone.staffName
      ? String(matchingMilestone.staffName).trim()
      : "";
      state.syncedTemplateBody = latestBody;
      state.loadSyncedTemplateInDraft = true;
      setActiveScreen("approval");
      renderApprovalScreen();
      const draftArea =
  document.getElementById("emailBody") ||
  document.getElementById("messageDraft") ||
  document.querySelector("#screen-approval textarea");
if (draftArea && state.syncedTemplateBody) {
  draftArea.value = state.syncedTemplateBody;
}
const syncedSubj =
  (savedTemplateObj && savedTemplateObj.subject) ||
  (initialTemplates[selectedOcc] && initialTemplates[selectedOcc].subject) ||
  `Warm ${selectedOcc} Greetings — Amrita Vishwa Vidyapeetham`;

state.syncedSubject = syncedSubj;

const subjInput = document.getElementById("emailSubject");
if (subjInput) {
  subjInput.value = syncedSubj;
}
const activeMilestone = state.milestones.find(
  (m) => String(m.id) === String(state.selectedMilestoneId)
);
const scheduleInput =
  document.getElementById("scheduleDateTime") ||
  document.getElementById("scheduledDate") ||
  document.querySelector('#screen-approval input[type="datetime-local"]');

if (scheduleInput && activeMilestone && activeMilestone.date) {
  const rawDate = String(activeMilestone.date).trim();
  scheduleInput.value = rawDate.includes("T")
    ? rawDate.slice(0, 16)
    : `${rawDate}T09:00`;
}
    });
  }

  const occSelect =
    document.getElementById("templateOccasionSelect") ||
    document.getElementById("templateOccasion");
  const templateBodyEl =
    document.getElementById("templateEditor") ||
    document.getElementById("templateBody");

  if (occSelect) {
  occSelect.addEventListener("change", () => {
    loadTemplateForOccasion(occSelect.value);
    const activeMilestone = state.fromMilestoneReview
      ? state.milestones.find(
          (m) => String(m.id) === String(state.selectedMilestoneId)
        )
      : null;
    if (activeMilestone && activeMilestone.staffName) {
      const recipientName = String(activeMilestone.staffName).trim();
      const editorEl =
        document.getElementById("templateEditor") ||
        document.getElementById("templateBody") ||
        document.querySelector("#screen-templates textarea");
      if (editorEl && recipientName) {
        editorEl.value = editorEl.value
          .replace(/\{\{\s*name\s*\}\}/gi, recipientName)
          .replace(/\[Recipient Name\]/gi, recipientName);
        editorEl.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
    isTemplateSaved = false;
    updateProceedButtonState();
  });
}
  if (templateBodyEl) {
  templateBodyEl.addEventListener("input", () => {
    isTemplateSaved = false;
    updateProceedButtonState();
  });
}

  if (templateBodyEl) {
    templateBodyEl.addEventListener("input", () => {
      const currentOcc = occSelect ? occSelect.value : "Birthday";
      updateStationeryPreview(currentOcc, templateBodyEl.value);
    });
  }

  document.addEventListener("input", (e) => {
    if (e.target && e.target.id === "senderName") {
      syncSenderEverywhere();
    }
  });
  const scheduledList = document.getElementById("scheduledList");
  if (scheduledList) {
    scheduledList.addEventListener("click", (e) => {
      const previewBtn = e.target.closest(".preview-scheduled-btn");
      if (!previewBtn) return;

      const card = previewBtn.closest(".milestone-card");
      const previewBox = card ? card.querySelector(".scheduled-preview-box") : null;
      if (!previewBox) return;

      const isHidden = previewBox.style.display === "none";
      previewBox.style.display = isHidden ? "block" : "none";
      previewBtn.textContent = isHidden ? "Hide Preview" : "Preview Sent Email";
    });
  }
}

function initApp() {
  placeSecondaryScreensInMain();
  const occasionEl =
    document.getElementById("templateOccasion") ||
    document.getElementById("templateOccasionSelect");
  const initialOccasion = occasionEl ? occasionEl.value : "Birthday";
  loadTemplateForOccasion(initialOccasion);
  bindEvents();
  renderAll();

  window.__allowDraftSync = false;
  const bodyEl =
    document.getElementById("emailBody") || document.getElementById("messageDraft");
  if (bodyEl) bodyEl.value = "";
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initApp);
} else {
  initApp();
}
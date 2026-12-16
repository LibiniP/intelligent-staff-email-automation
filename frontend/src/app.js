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
  statusFilter: "All Pending",
  searchQuery: "",
  selectedMilestoneId: null,
  fromMilestoneReview: false,
  currentUserRole: "Admin",
  selectedDraftIds: [],
  aiGroupConfirmed: {},
  previewedDraftIds: []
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
  if (screenName === "templates" && state.currentUserRole !== "Admin") {
    showToast("Templates & Rules is restricted to Admin.", 3500);
    screenName = "milestones";
  }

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
    const rej = document.getElementById("rejectReasonInput");
    if (s) s.value = "";
    if (r) r.value = "";
    if (sub) sub.value = "";
    if (b) b.value = "";
    if (dt) dt.value = "";
    if (rej) rej.value = "";
  }
  renderAll();
  if (screenName === "approval") {
    const senderReset = document.getElementById("senderName");
    if (senderReset) senderReset.value = "";
    const schedReset = document.getElementById("scheduleDateTime");
    if (schedReset) schedReset.value = "";
    const dt =
      document.getElementById("scheduleDateTime") ||
      document.getElementById("scheduledDate") ||
      document.querySelector('#screen-approval input[type="datetime-local"]');
    if (dt) dt.value = "";

    const activeMilestone = state.selectedMilestoneId
      ? state.milestones.find((m) => String(m.id) === String(state.selectedMilestoneId))
      : null;
    if (activeMilestone) {
      populateDraftForMilestone(activeMilestone);
    }
  }
}

function isAiAssistedDraft(item) {
  return String(item?.generated_by || "").toLowerCase() === "llm";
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
      String(item.role || "").toLowerCase().includes(query) ||
      String(item.occasion || "").toLowerCase().includes(query);

    const isNotScheduled = item.status !== "Approved & Scheduled";
    const matchesStatus =
      state.statusFilter === "Rejected"
        ? item.status === "Rejected"
        : item.status !== "Rejected";

    return isNotScheduled && matchesStatus && matchesOccasion && matchesSearch;
  });
}

function groupDraftsByOccasionAndDate(items) {
  const groupsMap = new Map();
  items.forEach((item) => {
    const occ = item.occasion || "General";
    const dt = item.date || "Unscheduled Date";
    const key = `${occ}__${dt}`;
    if (!groupsMap.has(key)) {
      groupsMap.set(key, {
        key,
        occasion: occ,
        date: dt,
        items: []
      });
    }
    groupsMap.get(key).items.push(item);
  });
  return Array.from(groupsMap.values());
}

function getBodyPreviewText(item) {
  const raw = item.body || item.draftBody || "";
  return raw.replace(/\s+/g, " ").trim().slice(0, 120) || "No draft message yet.";
}

function updateBulkActionBar() {
  const bar = document.getElementById("bulkActionBar");
  const countEl = document.getElementById("bulkSelectedCount");
  const bulkApproveBtn = document.getElementById("bulkApproveBtn");
  const bulkRejectBtn = document.getElementById("bulkRejectBtn");
  const bulkRejectInput = document.getElementById("bulkRejectReasonInput");
  if (!bar) return;

  const canBulkApprove = state.currentUserRole !== "Coordinator";
  const selectedItems = state.milestones.filter((m) =>
    state.selectedDraftIds.includes(String(m.id))
  );

  if (selectedItems.length === 0) {
    bar.style.display = "none";
    return;
  }

  bar.style.display = "flex";
  if (countEl) {
    countEl.textContent = `${selectedItems.length} draft(s) selected`;
  }

  if (bulkApproveBtn) {
    bulkApproveBtn.style.display = canBulkApprove ? "" : "none";
    const hasUnconfirmedAi = selectedItems.some((item) => {
      if (!isAiAssistedDraft(item)) return false;
      const groupKey = `${item.occasion || "General"}__${item.date || "Unscheduled Date"}`;
      const groupConfirmed = Boolean(state.aiGroupConfirmed[groupKey]);
      const rowPreviewed = state.previewedDraftIds.includes(String(item.id));
      return !groupConfirmed && !rowPreviewed;
    });
    bulkApproveBtn.disabled = hasUnconfirmedAi;
    bulkApproveBtn.title = hasUnconfirmedAi
      ? "Preview an AI-assisted draft or tick the AI confirmation box in its group first."
      : "";
  }

  if (bulkRejectBtn) bulkRejectBtn.style.display = "";
  if (bulkRejectInput) bulkRejectInput.style.display = "";
}

function renderBulkResultBanner(summary) {
  const banner = document.getElementById("bulkResultBanner");
  if (!banner) return;
  if (!summary) {
    banner.style.display = "none";
    banner.innerHTML = "";
    return;
  }
  banner.style.display = "block";
  banner.innerHTML = summary;
}

function renderMilestones() {
  const container = document.getElementById("milestonesList");
  if (!container) return;

  const filtered = getFilteredMilestones();
  updateBulkActionBar();

  if (filtered.length === 0) {
    container.innerHTML = `<div class="card"><p>No matching staff milestones or drafts found.</p></div>`;
    return;
  }

  const canBulkApprove = state.currentUserRole !== "Coordinator";
  const groups = groupDraftsByOccasionAndDate(filtered);

  container.innerHTML = groups
    .map((group) => {
      const groupIds = group.items.map((i) => String(i.id));
      const allGroupSelected =
        groupIds.length > 0 && groupIds.every((id) => state.selectedDraftIds.includes(id));
      const hasAiInGroup = group.items.some((i) => isAiAssistedDraft(i));
      const isGroupAiConfirmed = Boolean(state.aiGroupConfirmed[group.key]);

      const rowsHtml = group.items
        .map((item) => {
          const idStr = String(item.id);
          const checked = state.selectedDraftIds.includes(idStr) ? "checked" : "";
          const aiDraft = isAiAssistedDraft(item);
          const badgeClass = aiDraft ? "badge-ai" : "badge-template";
          const badgeLabel = aiDraft ? "AI-assisted" : "template";
          const subjectLine =
            item.subject || `Warm ${item.occasion} Greetings — Amrita Vishwa Vidyapeetham`;
          const failReason = item._validationError
            ? `<p class="draft-error-text">Validation failed: ${item._validationError}</p>`
            : "";
          const rejectNote =
            item.status === "Rejected" && item.rejectionReason
              ? `<p class="draft-error-text">Rejected reason: ${item.rejectionReason}</p>`
              : "";

          return `
            <div class="draft-review-row ${item._validationError ? "row-failed" : ""}" data-id="${item.id}">
              <div class="draft-row-main">
                <input type="checkbox" class="draft-select-checkbox" data-id="${item.id}" ${checked} />
                <div class="draft-row-content">
                  <div class="draft-row-top">
                    <strong>${item.staffName}</strong>
                    <span class="source-badge ${badgeClass}">${badgeLabel}</span>
                    <span style="font-size: 0.8rem; color: var(--text-muted);">${item.status || "Pending Review"}</span>
                  </div>
                  <p style="font-size: 0.84rem; color: var(--text-muted);">
                    ${item.role || ""} ${item.department ? `• ${item.department}` : ""}
                  </p>
                  <p style="font-size: 0.86rem; margin-top: 4px;"><strong>Subject:</strong> ${subjectLine}</p>
                  <p class="draft-preview-snippet">${getBodyPreviewText(item)}</p>
                  ${failReason}
                  ${rejectNote}
                </div>
              </div>
              <div class="draft-row-actions">
                <button type="button" class="btn btn-primary open-draft-btn" data-id="${item.id}">
                  Open Draft
                </button>
              </div>
            </div>
          `;
        })
        .join("");

      const aiGuardHtml =
        canBulkApprove && hasAiInGroup
          ? `<label class="ai-guard-label">
               <input type="checkbox" class="ai-group-confirm-checkbox" data-group-key="${group.key}" ${isGroupAiConfirmed ? "checked" : ""} />
               Confirm AI-assisted group review
             </label>`
          : "";

      const selectAllHtml = canBulkApprove
        ? `<label class="ai-guard-label" style="color: var(--text-main);">
             <input type="checkbox" class="group-select-all-checkbox" data-group-key="${group.key}" ${allGroupSelected ? "checked" : ""} />
             Select all in group (${group.items.length})
           </label>`
        : "";

      return `
        <section class="review-group-card" data-group-key="${group.key}">
          <div class="review-group-header">
            <div class="review-group-title-wrap">
              <span class="badge" style="margin-bottom: 0;">${group.occasion}</span>
              <strong>Date: ${group.date}</strong>
            </div>
            <div class="review-group-actions">
              ${aiGuardHtml}
              ${selectAllHtml}
            </div>
          </div>
          <div class="review-rows-list">
            ${rowsHtml}
          </div>
        </section>
      `;
    })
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

function replaceTemplatePlaceholders(text, milestone) {
  const occasion = getMilestoneField(milestone, ["occasion", "occasionType", "type"], "Birthday");
  const staffName = getMilestoneField(
    milestone,
    ["staffName", "name", "facultyName"],
    "Dr. Lakshmi Narayanan"
  );
  const department = getMilestoneField(milestone, ["department", "dept"], "ECE");
  const role = getMilestoneField(milestone, ["role", "designation"], "Faculty Member");
  const dateVal = getMilestoneField(milestone, ["date", "milestoneDate"], "");

  return String(text || "")
    .replace(/\{\{\s*name\s*\}\}/gi, staffName)
    .replace(/\{\{\s*staffName\s*\}\}/gi, staffName)
    .replace(/\{\{\s*department\s*\}\}/gi, department)
    .replace(/\{\{\s*dept\s*\}\}/gi, department)
    .replace(/\{\{\s*role\s*\}\}/gi, role)
    .replace(/\{\{\s*occasion\s*\}\}/gi, occasion)
    .replace(/\{\{\s*date\s*\}\}/gi, dateVal);
}

function buildReadyDraft(milestone) {
  const occasion = getMilestoneField(milestone, ["occasion", "occasionType", "type"], "Birthday");
  const staffName = getMilestoneField(
    milestone,
    ["staffName", "name", "facultyName"],
    "Dr. Lakshmi Narayanan"
  );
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

  const personalizedBody = replaceTemplatePlaceholders(rawBody, milestone)
    .replace(/^Respected\s+[^,\n]+,/i, `Respected ${staffName},`)
    .replace(/On behalf of the Amrita faculty and administrative team, we extend our/gi, "I extend my")
    .replace(/from all of us in \{\{department\}\} at Amrita/gi, "from me")
    .replace(/from all of us at Amrita/gi, "from me")
    .replace(/Amrita Staff Communications/gi, signOffName);

  return {
    subject: formatSubjectWithSender(replaceTemplatePlaceholders(rawSubject, milestone), cleanSender),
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

function renderAiDiffPanel(milestone) {
  const diffPanel = document.getElementById("aiDiffPanel");
  const tplOut = document.getElementById("aiTemplateText");
  const aiOut = document.getElementById("aiGeneratedText");
  if (!diffPanel || !tplOut || !aiOut) return;

  if (!milestone || !isAiAssistedDraft(milestone)) {
    diffPanel.style.display = "none";
    return;
  }

  const tplObj = state.templates ? state.templates[milestone.occasion] : null;
  const baseTplText =
    milestone.template_body ||
    (typeof tplObj === "string" ? tplObj : tplObj && tplObj.body) ||
    "";
  const resolvedTpl = replaceTemplatePlaceholders(baseTplText, milestone);

  tplOut.textContent = resolvedTpl;
  aiOut.textContent = milestone.body || milestone.draftBody || "";
  diffPanel.style.display = "block";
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
    renderAiDiffPanel(null);
    return;
  }

  const sourceLabel = isAiAssistedDraft(milestone) ? "AI-assisted" : "template";
  if (contextBox) {
    contextBox.innerHTML = `
      <p style="margin-top: 10px;"><strong>Name:</strong> ${milestone.staffName} <span class="source-badge ${isAiAssistedDraft(milestone) ? "badge-ai" : "badge-template"}">${sourceLabel}</span></p>
      <p><strong>Role:</strong> ${milestone.role || ""}</p>
      <p><strong>Department:</strong> ${milestone.department || ""}</p>
      <p><strong>Occasion:</strong> ${milestone.occasion || ""}</p>
      <p><strong>Milestone Date:</strong> ${milestone.date || ""}</p>
      <p><strong>Current Status:</strong> ${milestone.status || "Pending Review"}</p>
    `;
  }

  renderAiDiffPanel(milestone);

  const bodyEl =
    document.getElementById("emailBody") ||
    document.getElementById("messageDraft") ||
    document.querySelector("#screen-approval textarea");

  if (bodyEl && state.loadSyncedTemplateInDraft) {
    bodyEl.value =
      state.syncedTemplateBody ||
      milestone.draftBody ||
      milestone.body ||
      "";
    state.loadSyncedTemplateInDraft = false;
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
        <td>${log.status || "—"}${log.batchId ? ` <span style="color: var(--text-muted); font-size: 0.78rem;">(${log.batchId})</span>` : ""}</td>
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

function applyRoleVisibility() {
  const role = state.currentUserRole || "Admin";
  const templatesNav = document.querySelector('.nav-btn[data-screen="templates"]');
  if (templatesNav) {
    templatesNav.style.display = role === "Admin" ? "" : "none";
  }
  if (role !== "Admin" && state.activeScreen === "templates") {
    setActiveScreen("milestones");
  }
}

function renderAll() {
  applyRoleVisibility();
  renderMilestones();
  renderScheduledMilestones();
  renderApprovalScreen();
  renderTemplatesScreen();
  renderAuditTable();
  renderAnalytics();
}

function addAuditEntry(staffName, occasion, status, reviewer = "Faculty Coordinator", batchId = null) {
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
    reviewer,
    batchId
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

function validateDraftForApproval(subjectText, bodyText) {
  const subj = String(subjectText || "").trim();
  const body = String(bodyText || "").trim();
  if (!subj) {
    return "Subject line cannot be empty.";
  }
  if (subj.length > 200) {
    return "Subject line exceeds 200 characters.";
  }
  if (!body) {
    return "Message body cannot be empty.";
  }
  const withoutGreetingAndSignOff = body
    .replace(/^(?:Dear|Respected)\s+[^\r\n]+(?:\r?\n)+/i, "")
    .replace(/(?:\r?\n)*Warm regards[\s\S]*$/i, "")
    .trim();
  if (!withoutGreetingAndSignOff) {
    return "Message body is missing greeting/body content.";
  }
  if (/\$[a-zA-Z_][a-zA-Z0-9_]*/.test(subj) || /\$[a-zA-Z_][a-zA-Z0-9_]*/.test(body)) {
    return "Draft contains an unresolved $placeholder.";
  }
  return null;
}

function bindEvents() {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.screen) {
        setActiveScreen(btn.dataset.screen);
      }
    });
  });

  const roleSwitcher = document.getElementById("roleSwitcher");
  if (roleSwitcher) {
    roleSwitcher.addEventListener("change", (e) => {
      state.currentUserRole = e.target.value || "Admin";
      if (state.currentUserRole === "Coordinator") {
        state.selectedDraftIds = [];
      }
      renderAll();
      showToast(`Switched active role to ${state.currentUserRole}`);
    });
  }

  const occasionFilter = document.getElementById("occasionFilter");
  if (occasionFilter) {
    occasionFilter.addEventListener("change", (e) => {
      state.selectedOccasion = e.target.value;
      renderMilestones();
    });
  }

  const statusFilter = document.getElementById("statusFilter");
  if (statusFilter) {
    statusFilter.addEventListener("change", (e) => {
      state.statusFilter = e.target.value;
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
    milestonesList.addEventListener("change", (e) => {
      if (e.target.classList.contains("draft-select-checkbox")) {
        const idStr = String(e.target.dataset.id);
        if (e.target.checked) {
          if (!state.selectedDraftIds.includes(idStr)) {
            state.selectedDraftIds.push(idStr);
          }
        } else {
          state.selectedDraftIds = state.selectedDraftIds.filter((x) => x !== idStr);
        }
        renderMilestones();
        return;
      }

      if (e.target.classList.contains("group-select-all-checkbox")) {
        const groupKey = e.target.dataset.groupKey;
        const groups = groupDraftsByOccasionAndDate(getFilteredMilestones());
        const targetGroup = groups.find((g) => g.key === groupKey);
        if (!targetGroup) return;
        const groupIds = targetGroup.items.map((i) => String(i.id));

        if (e.target.checked) {
          groupIds.forEach((idStr) => {
            if (!state.selectedDraftIds.includes(idStr)) {
              state.selectedDraftIds.push(idStr);
            }
          });
        } else {
          state.selectedDraftIds = state.selectedDraftIds.filter((idStr) => !groupIds.includes(idStr));
        }
        renderMilestones();
        return;
      }

      if (e.target.classList.contains("ai-group-confirm-checkbox")) {
        const groupKey = e.target.dataset.groupKey;
        state.aiGroupConfirmed[groupKey] = Boolean(e.target.checked);
        updateBulkActionBar();
      }
    });

    milestonesList.addEventListener("click", (e) => {
      const openBtn = e.target.closest(".open-draft-btn");
      const card = e.target.closest(".draft-review-row");
      if (!openBtn && !card) return;
      if (e.target.matches('input[type="checkbox"]')) return;

      const clickedId = openBtn ? openBtn.dataset.id : card.dataset.id;
      const chosen = state.milestones.find((m) => String(m.id) === String(clickedId));
      if (!chosen) return;

      const idStr = String(chosen.id);
      if (!state.previewedDraftIds.includes(idStr)) {
        state.previewedDraftIds.push(idStr);
      }

      state.selectedMilestoneId = idStr;
      state.fromMilestoneReview = true;
      setActiveScreen("approval");
      populateDraftForMilestone(chosen);
      triggerCelebration(chosen.occasion);
    });
  }

  const bulkApproveBtn = document.getElementById("bulkApproveBtn");
  if (bulkApproveBtn) {
    bulkApproveBtn.addEventListener("click", () => {
      if (state.currentUserRole === "Coordinator") {
        showToast("Coordinators cannot perform bulk approval.", 4000);
        return;
      }

      const selectedItems = state.milestones.filter((m) =>
        state.selectedDraftIds.includes(String(m.id))
      );
      if (selectedItems.length === 0) return;

      const batchId = `BATCH-${Date.now()}`;
      let successCount = 0;
      const failures = [];

      selectedItems.forEach((item) => {
        const err = validateDraftForApproval(item.subject, item.body || item.draftBody);
        if (err) {
          item._validationError = err;
          failures.push(`${item.staffName}: ${err}`);
        } else {
          delete item._validationError;
          item.status = "Approved & Scheduled";
          successCount += 1;
          addAuditEntry(
            item.staffName,
            item.occasion,
            "Approved & Scheduled",
            state.currentUserRole,
            batchId
          );
        }
      });

      state.selectedDraftIds = state.selectedDraftIds.filter((idStr) => {
        const found = state.milestones.find((m) => String(m.id) === idStr);
        return found && found.status !== "Approved & Scheduled";
      });

      renderAll();

      if (failures.length > 0) {
        renderBulkResultBanner(
          `<strong>Batch ${batchId}:</strong> ${successCount} approved &amp; scheduled, ${failures.length} stayed pending — ${failures.join(" | ")}`
        );
        showToast(`${successCount} approved, ${failures.length} failed validation.`, 5000);
      } else {
        renderBulkResultBanner(
          `<strong>Batch ${batchId}:</strong> All ${successCount} selected drafts approved &amp; scheduled.`
        );
        triggerCelebration("Joining Anniversary");
        showToast(`Bulk approved ${successCount} draft(s) (${batchId}).`);
      }
    });
  }

  const bulkRejectBtn = document.getElementById("bulkRejectBtn");
  if (bulkRejectBtn) {
    bulkRejectBtn.addEventListener("click", () => {
      const reasonInput = document.getElementById("bulkRejectReasonInput");
      const reason = reasonInput ? reasonInput.value.trim() : "";
      if (!reason) {
        showToast("Please enter a shared rejection reason before rejecting selected drafts.", 4500);
        if (reasonInput) {
          reasonInput.style.borderColor = "#8A1538";
          reasonInput.focus();
        }
        return;
      }
      if (reasonInput) reasonInput.style.borderColor = "";

      const selectedItems = state.milestones.filter((m) =>
        state.selectedDraftIds.includes(String(m.id))
      );
      if (selectedItems.length === 0) return;

      const batchId = `REJECT-BATCH-${Date.now()}`;
      selectedItems.forEach((item) => {
        item.status = "Rejected";
        item.rejectionReason = reason;
        addAuditEntry(
          item.staffName,
          item.occasion,
          `Rejected (${reason})`,
          state.currentUserRole,
          batchId
        );
      });

      state.selectedDraftIds = [];
      if (reasonInput) reasonInput.value = "";
      renderAll();
      renderBulkResultBanner(
        `<strong>${batchId}:</strong> Rejected ${selectedItems.length} draft(s) with reason: "${reason}".`
      );
      showToast(`Rejected ${selectedItems.length} selected draft(s).`);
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

      delete current._validationError;
      current.subject = (subjectEl && subjectEl.value.trim()) || current.subject;
      current.body = cleanBody;
      current.draftBody = cleanBody;
      current.status = "Approved & Scheduled";

      addAuditEntry(current.staffName, current.occasion, "Approved & Scheduled", reviewerName);
      triggerCelebration(current.occasion);
      renderAll();
      showToast(`Approved & scheduled email for ${current.staffName}`);
      setActiveScreen("milestones");
      state.selectedMilestoneId = null;
    });
  }

  const regenerateDraftBtn = document.getElementById("regenerateDraftBtn");
  if (regenerateDraftBtn) {
    regenerateDraftBtn.addEventListener("click", () => {
      const current = state.milestones.find(
        (m) => String(m.id) === String(state.selectedMilestoneId)
      );
      if (!current) return;

      const tpl = state.templates ? state.templates[current.occasion] : null;
      const tplBody =
        current.template_body ||
        (typeof tpl === "string" ? tpl : tpl && tpl.body) ||
        current.body;
      const regenerated = replaceTemplatePlaceholders(tplBody, current);

      current.body = regenerated;
      current.draftBody = regenerated;
      populateDraftForMilestone(current);
      renderAiDiffPanel(current);
      showToast(`Regenerated draft for ${current.staffName} from template.`);
    });
  }

  const rejectBtn = document.getElementById("rejectBtn") || document.getElementById("deleteDraftBtn");
  if (rejectBtn) {
    rejectBtn.addEventListener("click", () => {
      const current = state.milestones.find(
        (m) => String(m.id) === String(state.selectedMilestoneId)
      );
      if (!current) return;

      const reasonInput = document.getElementById("rejectReasonInput");
      const reason = reasonInput ? reasonInput.value.trim() : "";
      if (!reason) {
        showToast("Please enter a rejection reason before rejecting this draft.", 4500);
        if (reasonInput) {
          reasonInput.style.borderColor = "#8A1538";
          reasonInput.focus();
        }
        return;
      }
      if (reasonInput) reasonInput.style.borderColor = "";

      const senderEl = document.getElementById("senderName");
      const reviewerName = (senderEl && senderEl.value.trim()) || state.currentUserRole;

      current.status = "Rejected";
      current.rejectionReason = reason;
      addAuditEntry(current.staffName, current.occasion, `Rejected (${reason})`, reviewerName);
      showToast(`Rejected draft for ${current.staffName}`);
      state.selectedMilestoneId = null;
      setActiveScreen("milestones");
      renderAll();
    });
  }

  const proceedToDraftBtn = document.getElementById("proceedToDraftBtn");
  if (proceedToDraftBtn) {
    proceedToDraftBtn.addEventListener("click", () => {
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
      } else {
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

  const saveTemplateBtn =
    document.getElementById("saveTemplateBtn") ||
    document.querySelector("#screen-templates .btn-primary");
  if (saveTemplateBtn) {
    saveTemplateBtn.addEventListener("click", () => {
      if (state.currentUserRole !== "Admin") {
        showToast("Only Admin can save template rules.", 4000);
        return;
      }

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
      state.milestones.forEach((m) => {
        if (String(m.occasion).toLowerCase() === String(occ).toLowerCase()) {
          const fullName = (m.staffName || "").trim();
          const renderedBody = rawBody
            .replace(/\{\{name\}\}/gi, fullName)
            .replace(/\{\{department\}\}/gi, m.department || "")
            .replace(/^(Dear|Respected)\s+[^\n]+,/im, `$1 ${fullName},`);

          m._templateUpdated = true;
          m.template_body = rawBody;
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
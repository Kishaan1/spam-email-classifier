/* SENTINEL AI — RedSun-Inspired Motion, Navigation & ML Controller */

const SAMPLES = [
  {
    subject: "URGENT: Your bank account has been suspended",
    body: "Congratulations! You have been selected for an exclusive $1,000 cash reward. Verify your bank account details immediately at http://secure-verify-login.com to claim your prize before midnight.",
  },
  {
    subject: "Project Sync Moved to 3 PM",
    body: "Hi team, just a quick reminder that our weekly engineering sync has moved to 3:00 PM in Conference Room B. Please bring your laptop and review the Q3 timeline beforehand.",
  },
  {
    subject: "FLASH SALE: 85% Off Luxury Watches Today Only",
    body: "Limited time offer! Buy now and get 85% off designer watches with free worldwide shipping. Click here to claim your exclusive voucher before stock runs out!",
  },
];

let state = {
  history: [],
  bulkFile: null,
  bulkUploadId: null,
  bulkJobId: null,
  bulkJobSnapshot: null,
  bulkRows: [],
  bulkMode: "standard",
  bulkPage: 1,
  bulkPageSize: 10,
  bulkPollTimer: null,
  bulkSessionsCount: 0,
  ovPage: 1,
  ovPageSize: 5,
  sampleIdx: 0,
  charts: {},
  lastMetrics: null,
  analysisMode: "standard",
  aiVerified: false,
  aiStatus: { configured: false, provider: "gemini", model: "gemini-2.0-flash", supported_models: {} },
};

// ---------------------------------------------------------------------------
// Init, Theme, Scroll Progress, Parallax & Accessibility
// ---------------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", async () => {
  const savedTheme = localStorage.getItem("sentinel_theme") || "dark";
  applyTheme(savedTheme, false);
  lucide.createIcons();
  setupScrollBehavior();
  setupRevealObserver();
  setupDropzone();
  window.addEventListener("popstate", () => syncRouteFromURL());
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeModal();
      toggleMobileMenu(false);
    }
  });
  syncRouteFromURL();
  await checkHealth();
  await loadAiSettings();
  await refreshHistory();
  await refreshBulkHistory();
  await loadModelIntelligence();
});

function toggleTheme() {
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  applyTheme(current === "dark" ? "light" : "dark", true);
}

function applyTheme(theme, rerenderCharts = true) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("sentinel_theme", theme);
  const sel = document.getElementById("setting-theme");
  if (sel) sel.value = theme;

  const toggleBtn = document.getElementById("theme-toggle");
  if (toggleBtn) {
    toggleBtn.innerHTML = `<i data-lucide="${theme === "dark" ? "sun" : "moon"}"></i>`;
    lucide.createIcons();
  }

  if (rerenderCharts && state.lastMetrics) {
    renderDistChart(state.lastMetrics.spam_count, state.lastMetrics.ham_count);
    renderMetricsBar(state.lastMetrics);
  }
}

function setupScrollBehavior() {
  const header = document.querySelector(".site-header");
  const progress = document.getElementById("scroll-progress");
  const heroBack = document.querySelector(".hero-card-back");
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  window.addEventListener("scroll", () => {
    const y = window.scrollY || document.documentElement.scrollTop;
    if (header) header.classList.toggle("scrolled", y > 12);

    const doc = document.documentElement;
    const max = doc.scrollHeight - doc.clientHeight;
    if (progress) progress.style.width = `${max > 0 ? (y / max) * 100 : 0}%`;

    if (heroBack && !prefersReduced && y < 700) {
      heroBack.style.transform = `translateY(${Math.round(y * 0.04)}px)`;
    }
  }, { passive: true });
}

function animateCountUp(el, targetPct) {
  if (!el) return;
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prefersReduced) {
    el.textContent = `${targetPct.toFixed(1)}%`;
    return;
  }
  const duration = 550;
  const start = performance.now();
  function tick(now) {
    const t = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = `${(targetPct * eased).toFixed(1)}%`;
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function setupRevealObserver() {
  const obs = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in-view");
          obs.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.1 }
  );
  document.querySelectorAll(".reveal").forEach((el) => obs.observe(el));
}

// ---------------------------------------------------------------------------
// Client-Side Routing (/ , /features , /model-intelligence , /docs , /app/*)
// ---------------------------------------------------------------------------
const APP_TAB_TITLES = {
  dashboard: "Overview",
  scanner: "Email Scanner",
  bulk: "Bulk Analysis",
  history: "Detection History",
  intelligence: "Model Intelligence",
  "api-settings": "API Settings",
  settings: "Settings",
};

function toggleAppSidebar() {
  const sb = document.getElementById("app-sidebar");
  if (!sb) return;
  if (window.innerWidth <= 768) {
    sb.classList.toggle("mobile-open");
  } else {
    sb.classList.toggle("collapsed");
  }
}

function handleAppGlobalSearch(e) {
  if (e.key === "Enter") {
    const val = e.target.value.trim();
    const ovSearch = document.getElementById("ov-act-search");
    if (ovSearch) ovSearch.value = val;
    const hSearch = document.getElementById("hist-search");
    if (hSearch) hSearch.value = val;
    navigateRoute("/app/history");
  }
}

function navigateRoute(path, replace = false) {
  if (window.location.pathname !== path) {
    if (replace) {
      window.history.replaceState({}, "", path);
    } else {
      window.history.pushState({}, "", path);
    }
  }
  syncRouteFromURL();
}

function syncRouteFromURL() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const isAppRoute = path === "/app" || path.startsWith("/app/");

  const marketingHeader = document.getElementById("marketing-header");
  const marketingFooter = document.getElementById("marketing-footer");
  if (marketingHeader) marketingHeader.classList.toggle("hidden", isAppRoute);
  if (marketingFooter) marketingFooter.classList.toggle("hidden", isAppRoute);

  if (isAppRoute) {
    const sub = path === "/app" ? "dashboard" : path.replace("/app/", "");
    const validTab = APP_TAB_TITLES[sub] ? sub : "dashboard";
    switchSiteView("app", validTab);
    return;
  }

  const routeToView = {
    "/": "home",
    "/features": "features",
    "/model-intelligence": "intelligence",
    "/docs": "docs",
  };
  const view = routeToView[path] || "home";
  switchSiteView(view);
}

function switchSiteView(viewName, appTab = null) {
  document.querySelectorAll(".site-view").forEach((el) => el.classList.remove("active"));
  document.querySelectorAll(".nav-link[data-route]").forEach((el) => el.classList.remove("active"));

  document.getElementById(`view-${viewName}`)?.classList.add("active");
  const viewToRoute = {
    home: "/",
    features: "/features",
    intelligence: "/model-intelligence",
    docs: "/docs",
  };
  if (viewToRoute[viewName]) {
    document.querySelector(`.nav-link[data-route="${viewToRoute[viewName]}"]`)?.classList.add("active");
  }
  window.scrollTo({ top: 0, behavior: "instant" });

  setTimeout(() => {
    document.querySelectorAll(`#view-${viewName} .reveal`).forEach((el) => el.classList.add("in-view"));
  }, 40);

  if (viewName === "app") {
    switchAppTab(appTab || "scanner");
  }
  if (viewName === "intelligence") {
    loadModelIntelligence();
  }
}

function goHowItWorks() {
  navigateRoute("/");
  setTimeout(() => {
    document.getElementById("home-how-it-works")?.scrollIntoView({ behavior: "smooth" });
  }, 80);
}

function switchAppTab(tabName) {
  const actualTab = tabName === "api-settings" ? "settings" : tabName;
  document.querySelectorAll(".app-tab").forEach((el) => el.classList.remove("active"));
  document.querySelectorAll(".app-nav-item").forEach((el) => el.classList.remove("active"));
  document.getElementById(`tab-app-${actualTab}`)?.classList.add("active");
  document.querySelector(`.app-nav-item[data-tab="${actualTab}"]`)?.classList.add("active");
  const topTitle = document.getElementById("app-topbar-title");
  if (topTitle) topTitle.textContent = APP_TAB_TITLES[tabName] || "Overview";
  if (actualTab === "history") renderHistoryPage();
  if (actualTab === "dashboard") renderAppDashboard();
  if (tabName === "api-settings") {
    document.getElementById("api-key-input")?.focus();
  }
}

function toggleMobileMenu(forceState) {
  const menu = document.getElementById("mobile-menu");
  const btn = document.getElementById("mobile-menu-btn");
  if (typeof forceState === "boolean") {
    menu.classList.toggle("hidden", !forceState);
  } else {
    menu.classList.toggle("hidden");
  }
  if (btn) btn.setAttribute("aria-expanded", String(!menu.classList.contains("hidden")));
}

function switchShowcaseTab(tabKey, btnEl) {
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
  document.querySelectorAll(".showcase-panel").forEach((p) => p.classList.remove("active"));
  btnEl.classList.add("active");
  document.getElementById(`tab-${tabKey}`)?.classList.add("active");
}

function toggleFaq(btnEl) {
  btnEl.closest(".faq-item")?.classList.toggle("open");
}

function showToast(msg, type = "info") {
  const wrap = document.getElementById("toast-container");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

// ---------------------------------------------------------------------------
// Health & History
// ---------------------------------------------------------------------------
async function checkHealth() {
  try {
    const res = await fetch("/api/health");
    const data = await res.json();
    const ok = Boolean(data.model_ready);
    const side = document.getElementById("sidebar-model-status");
    const homeBadge = document.getElementById("home-engine-badge");
    if (side) {
      side.className = `status-tag ${ok ? "tag-green" : "tag-red"}`;
      side.textContent = ok ? "Active" : "Offline";
    }
    if (homeBadge) {
      homeBadge.className = `status-tag ${ok ? "tag-green" : "tag-red"}`;
      homeBadge.textContent = ok ? "Engine Active · TF-IDF + MultinomialNB" : "Model Offline";
    }
  } catch {
    showToast("Unable to reach backend health endpoint.", "error");
  }
}

async function refreshHistory() {
  try {
    const res = await fetch("/api/history");
    const data = await res.json();
    state.history = data.history || [];
    const cnt = document.getElementById("header-scan-count");
    if (cnt) cnt.textContent = state.history.length;
    renderHistoryPage();
    renderAppDashboard();
  } catch (err) {
    console.error(err);
  }
}

function changeOvPage(delta) {
  state.ovPage = Math.max(1, state.ovPage + delta);
  renderAppDashboard();
}

function renderAppDashboard() {
  const hist = state.history;
  const total = hist.length;
  const spam = hist.filter((h) => h.label === "spam").length;
  const ham = total - spam;

  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt("app-sum-total", total);
  setTxt("app-sum-spam", spam);
  setTxt("app-sum-ham", ham);
  setTxt("dash-total", total);
  setTxt("dash-spam", spam);
  setTxt("dash-ham", ham);
  setTxt("dash-bulk-count", state.bulkSessionsCount || 0);
  setTxt("ov-mode-val", state.analysisMode === "ai" ? "AI-Enhanced" : "Standard ML");
  setTxt("ov-last-scan", total > 0 ? hist[0].timestamp : "None yet");

  // Analysis Mode Status cards
  document.getElementById("ov-mode-card-std")?.classList.toggle("active", state.analysisMode === "standard");
  document.getElementById("ov-mode-card-ai")?.classList.toggle("active", state.analysisMode === "ai");

  const miniEl = document.getElementById("app-recent-mini");
  if (miniEl) {
    if (total === 0) {
      miniEl.innerHTML = `<span class="muted">No scans recorded yet.</span>`;
    } else {
      miniEl.innerHTML = hist.slice(0, 3).map((item) => `
        <div style="display:flex; justify-content:space-between; gap:8px; padding:5px 0; border-bottom:1px solid var(--border);">
          <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(item.subject)}</span>
          <span class="status-tag ${item.label === "spam" ? "tag-red" : "tag-green"}">${item.label === "spam" ? "SPAM" : "NOT SPAM"}</span>
        </div>
      `).join("");
    }
  }

  // Analytics Empty State vs Charts
  const anEmpty = document.getElementById("ov-analytics-empty");
  const anGrid = document.getElementById("ov-analytics-grid");
  if (anEmpty && anGrid) {
    if (total === 0) {
      anEmpty.classList.remove("hidden");
      anGrid.classList.add("hidden");
    } else {
      anEmpty.classList.add("hidden");
      anGrid.classList.remove("hidden");
      renderOverviewCharts();
    }
  }

  // Recent Activity (Search, Sort, Paginate)
  const dEmpty = document.getElementById("dash-recent-empty");
  const dWrap = document.getElementById("dash-recent-wrap");
  const dBody = document.getElementById("dash-recent-tbody");
  if (dEmpty && dWrap && dBody) {
    if (total === 0) {
      dEmpty.classList.remove("hidden");
      dWrap.classList.add("hidden");
    } else {
      dEmpty.classList.add("hidden");
      dWrap.classList.remove("hidden");

      const q = (document.getElementById("ov-act-search")?.value || "").trim().toLowerCase();
      const sort = document.getElementById("ov-act-sort")?.value || "newest";
      let rows = [...hist];
      if (q) rows = rows.filter((r) => r.subject.toLowerCase().includes(q) || r.preview.toLowerCase().includes(q));
      if (sort === "conf_desc") rows.sort((a, b) => b.confidence - a.confidence);
      if (sort === "conf_asc") rows.sort((a, b) => a.confidence - b.confidence);

      const totalPages = Math.max(1, Math.ceil(rows.length / state.ovPageSize));
      if (state.ovPage > totalPages) state.ovPage = totalPages;
      const start = (state.ovPage - 1) * state.ovPageSize;
      const pageRows = rows.slice(start, start + state.ovPageSize);

      setTxt("ov-page-info", `Page ${state.ovPage} of ${totalPages} (${rows.length} records)`);
      dBody.innerHTML = pageRows.map((item) => `
        <tr style="cursor:pointer;" onclick="viewRecord('${item.id}')">
          <td><strong>${escapeHtml(item.subject)}</strong></td>
          <td><span class="status-tag ${item.label === "spam" ? "tag-red" : "tag-green"}">${item.label === "spam" ? "SPAM" : "NOT SPAM"}</span></td>
          <td class="mono">${item.confidence.toFixed(1)}%</td>
          <td class="muted">${item.mode === "ai" ? "AI-Enhanced" : "Standard ML"}</td>
          <td class="muted mono">${item.timestamp}</td>
          <td class="text-right"><button class="btn btn-outline btn-sm" onclick="event.stopPropagation(); viewRecord('${item.id}')">View Details</button></td>
        </tr>
      `).join("");
    }
  }
}

function renderOverviewCharts() {
  const hist = state.history;
  if (!hist.length) return;
  const c = _chartColors();

  const limitVal = document.getElementById("ov-time-filter")?.value || "all";
  const sliced = limitVal === "all" ? [...hist].reverse() : [...hist.slice(0, Number(limitVal))].reverse();

  // Trend chart
  const ctxTrend = document.getElementById("chart-ov-trend");
  if (ctxTrend) {
    if (state.charts.ovTrend) state.charts.ovTrend.destroy();
    state.charts.ovTrend = new Chart(ctxTrend, {
      type: "line",
      data: {
        labels: sliced.map((h) => h.timestamp.slice(11, 19)),
        datasets: [
          {
            label: "Spam Prob (%)",
            data: sliced.map((h) => h.spam_probability),
            borderColor: "#FF5A2C",
            backgroundColor: "rgba(255, 90, 44, 0.14)",
            fill: true,
            tension: 0.3,
          },
          {
            label: "Safe Prob (%)",
            data: sliced.map((h) => h.ham_probability),
            borderColor: "#10B981",
            borderDash: [4, 4],
            fill: false,
            tension: 0.3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { ticks: { color: c.muted }, grid: { color: c.grid } },
          y: { min: 0, max: 100, ticks: { color: c.muted }, grid: { color: c.grid } },
        },
        plugins: { legend: { position: "bottom", labels: { color: c.text } } },
      },
    });
  }

  // Risk Category chart
  const high = hist.filter((h) => h.spam_probability >= 75).length;
  const elev = hist.filter((h) => h.spam_probability >= 50 && h.spam_probability < 75).length;
  const low = hist.filter((h) => h.spam_probability < 50).length;

  const ctxRisk = document.getElementById("chart-ov-risk");
  if (ctxRisk) {
    if (state.charts.ovRisk) state.charts.ovRisk.destroy();
    state.charts.ovRisk = new Chart(ctxRisk, {
      type: "bar",
      data: {
        labels: ["High Risk", "Elevated Risk", "Low Risk"],
        datasets: [{
          data: [high, elev, low],
          backgroundColor: ["#EF4444", "#FF5A2C", "#10B981"],
          borderRadius: 8,
          barThickness: 36,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: c.text }, grid: { display: false } },
          y: { beginAtZero: true, ticks: { color: c.muted, stepSize: 1 }, grid: { color: c.grid } },
        },
      },
    });
  }
}

// ---------------------------------------------------------------------------
// Email Scanner
// ---------------------------------------------------------------------------
function updateScannerCounter() {
  const txt = document.getElementById("scan-body").value;
  const words = txt.trim() ? txt.trim().split(/\s+/).length : 0;
  document.getElementById("scan-counter").textContent = `${txt.length} chars · ${words} words`;
}

function loadSampleEmail() {
  const sample = SAMPLES[state.sampleIdx % SAMPLES.length];
  state.sampleIdx += 1;
  document.getElementById("scan-subject").value = sample.subject;
  document.getElementById("scan-body").value = sample.body;
  updateScannerCounter();
}

function setScannerStep(stepNum) {
  for (let i = 1; i <= 3; i++) {
    const el = document.getElementById(`wf-pill-${i}`);
    if (!el) continue;
    el.classList.remove("active", "done");
    if (i < stepNum) el.classList.add("done");
    if (i === stepNum) el.classList.add("active");
  }
}

function showScanError(msg) {
  const errEl = document.getElementById("scan-error");
  if (!errEl) return;
  errEl.textContent = msg;
  errEl.classList.remove("hidden");
}

function clearScanError() {
  const errEl = document.getElementById("scan-error");
  if (errEl) errEl.classList.add("hidden");
}

function clearScanner() {
  document.getElementById("scan-subject").value = "";
  document.getElementById("scan-body").value = "";
  updateScannerCounter();
  clearScanError();
  setScannerStep(1);
  document.getElementById("scanner-idle").classList.remove("hidden");
  document.getElementById("scanner-loading").classList.add("hidden");
  document.getElementById("scanner-result").classList.add("hidden");
}

async function runEmailScan() {
  const subject = document.getElementById("scan-subject").value;
  const body = document.getElementById("scan-body").value;

  if (!subject.trim() && !body.trim()) {
    showScanError("Please enter an email subject or message content before analyzing.");
    return;
  }

  clearScanError();
  setScannerStep(2);

  const btn = document.getElementById("btn-analyze");
  btn.disabled = true;
  document.getElementById("scanner-idle").classList.add("hidden");
  document.getElementById("scanner-result").classList.add("hidden");
  document.getElementById("scanner-loading").classList.remove("hidden");

  try {
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, sender: "", body, mode: state.analysisMode }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Classification failed.");

    setScannerStep(3);
    renderScanResult(data);
    await refreshHistory();
    showToast("Email analysis complete.", "success");
  } catch (err) {
    setScannerStep(1);
    document.getElementById("scanner-loading").classList.add("hidden");
    document.getElementById("scanner-idle").classList.remove("hidden");
    showScanError(err.message);
  } finally {
    btn.disabled = false;
  }
}

function renderScanResult(data) {
  document.getElementById("scanner-loading").classList.add("hidden");
  document.getElementById("scanner-result").classList.remove("hidden");

  const isSpam = data.label === "spam";
  const banner = document.getElementById("result-banner");
  banner.className = `result-banner ${isSpam ? "spam" : "ham"}`;

  document.getElementById("result-icon").innerHTML = `<i data-lucide="${isSpam ? "shield-alert" : "shield-check"}"></i>`;
  document.getElementById("result-badge").textContent = isSpam ? "SPAM" : "NOT SPAM";
  document.getElementById("result-conf-val").textContent = `${data.confidence.toFixed(1)}%`;

  const riskLevel = data.spam_probability >= 75
    ? "High Risk"
    : data.spam_probability >= 50
      ? "Elevated Risk"
      : "Low Risk";
  document.getElementById("result-risk-val").textContent = riskLevel;

  document.getElementById("result-desc").textContent = isSpam
    ? "The Multinomial Naive Bayes model detected vocabulary patterns strongly associated with spam, phishing, or unsolicited promotions."
    : "Language patterns align with normal personal or workplace communication with low spam probability.";

  const metaEl = document.getElementById("result-meta");
  if (metaEl) {
    metaEl.textContent = `Subject: ${data.subject} · ID: ${data.id} · ${data.timestamp}`;
  }

  document.getElementById("prob-spam-val").textContent = `${data.spam_probability.toFixed(1)}%`;
  document.getElementById("prob-spam-bar").style.width = `${data.spam_probability}%`;
  document.getElementById("prob-ham-val").textContent = `${data.ham_probability.toFixed(1)}%`;
  document.getElementById("prob-ham-bar").style.width = `${data.ham_probability}%`;

  const sigBox = document.getElementById("signal-words-box");
  const pillsEl = document.getElementById("signal-pills");
  const spamPills = (data.spam_tokens || []).map(
    (t) => `<span class="token-pill spam">${escapeHtml(t.term)} (+${t.score})</span>`
  );
  const hamPills = (data.ham_tokens || []).map(
    (t) => `<span class="token-pill ham">${escapeHtml(t.term)} (-${t.score})</span>`
  );

  if (spamPills.length || hamPills.length) {
    sigBox.classList.remove("hidden");
    pillsEl.innerHTML = [...spamPills, ...hamPills].join("");
  } else {
    sigBox.classList.add("hidden");
  }

  // Dual AI-Enhanced Rendering or Automatic Fallback
  const fbBox = document.getElementById("ai-fallback-box");
  const aiBox = document.getElementById("ai-analysis-box");
  fbBox.classList.add("hidden");
  aiBox.classList.add("hidden");

  if (data.ai_status === "unavailable") {
    fbBox.classList.remove("hidden");
    fbBox.innerHTML = `
      <strong>AI-Enhanced Analysis Unavailable:</strong> ${escapeHtml(data.ai_error || "External AI could not be reached.")}
      <div class="mt-8" style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn btn-outline btn-sm" onclick="selectAnalysisMode('standard')">Continue with Standard ML</button>
        <button class="btn btn-outline btn-sm" onclick="navigateRoute('/app/api-settings')">Configure API Key</button>
      </div>
    `;
  } else if (data.ai_status === "success" && data.ai_analysis) {
    const ai = data.ai_analysis;
    const agreeMap = {
      agree: ["agree-ok", "Models Agree"],
      caution: ["agree-warn", "AI Flags Caution"],
      disagree: ["agree-diff", "Model Disagreement Detected"],
    };
    const [agreeCls, agreeTxt] = agreeMap[ai.agreement] || ["agree-warn", "Secondary Review"];
    const renderList = (title, arr) =>
      arr && arr.length
        ? `<div class="mt-12"><strong style="font-size:0.8rem;">${title}</strong><ul class="ai-list">${arr.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul></div>`
        : "";

    aiBox.classList.remove("hidden");
    aiBox.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
        <strong>AI Security Analysis <span class="muted mono" style="font-size:0.76rem;">(${escapeHtml(ai.provider)} · ${escapeHtml(ai.model)})</span></strong>
        <span class="agree-badge ${agreeCls}">${agreeTxt} · AI: ${escapeHtml(ai.ai_verdict)}</span>
      </div>
      <p style="margin:0; font-size:0.86rem;">${escapeHtml(ai.summary)}</p>
      ${renderList("Suspicious Phrases", ai.suspicious_phrases)}
      ${renderList("Phishing Indicators", ai.phishing_indicators)}
      ${renderList("Social Engineering Indicators", ai.social_engineering_indicators)}
      ${renderList("Security Recommendations", ai.recommendations)}
    `;
  }

  lucide.createIcons();
}

// ---------------------------------------------------------------------------
// Mode Selection & Backend API Settings
// ---------------------------------------------------------------------------
function selectAnalysisMode(mode) {
  state.analysisMode = mode;
  document.getElementById("mode-card-standard")?.classList.toggle("selected", mode === "standard");
  document.getElementById("mode-card-ai")?.classList.toggle("selected", mode === "ai");
  document.getElementById("mode-privacy-note")?.classList.toggle("hidden", mode !== "ai");
}

async function loadAiSettings() {
  try {
    const res = await fetch("/api/settings/ai");
    if (!res.ok) return;
    const data = await res.json();
    state.aiStatus = data;

    const badge = document.getElementById("mode-ai-badge");
    const bulkBadge = document.getElementById("bulk-ai-badge");
    const connBadge = document.getElementById("api-conn-badge");
    const sideApi = document.getElementById("sidebar-api-status");
    const ovApi = document.getElementById("ov-api-badge");
    const ovAiTag = document.getElementById("ov-ai-conn-tag");
    const ovAiProv = document.getElementById("ov-ai-provider-txt");
    const maskedHint = document.getElementById("api-masked-hint");
    const provSel = document.getElementById("api-provider");

    const labelTxt = data.configured
      ? (state.aiVerified ? `Connected (${data.provider})` : `Key Saved (${data.provider})`)
      : "Not Configured";
    const tagCls = data.configured ? (state.aiVerified ? "tag-green" : "tag-orange") : "tag-neutral";

    if (badge) { badge.className = `status-tag ${tagCls}`; badge.textContent = data.configured ? "Key Configured" : "API Key Required"; }
    if (bulkBadge) { bulkBadge.className = `status-tag ${tagCls}`; bulkBadge.textContent = data.configured ? "Key Configured" : "API Key Required"; }
    if (connBadge) { connBadge.className = `status-tag ${tagCls}`; connBadge.textContent = labelTxt; }
    if (sideApi) { sideApi.className = `status-tag ${tagCls}`; sideApi.textContent = data.configured ? (state.aiVerified ? "Connected" : "Saved") : "Not Configured"; }
    if (ovApi) { ovApi.className = `status-tag ${tagCls}`; ovApi.textContent = `API: ${labelTxt}`; }
    if (ovAiTag) { ovAiTag.className = `status-tag ${tagCls}`; ovAiTag.textContent = labelTxt; }
    if (ovAiProv) { ovAiProv.textContent = data.configured ? `${data.provider} · ${data.model}` : "External AI provider optional"; }
    if (maskedHint) {
      maskedHint.textContent = data.configured ? `Saved: ${data.masked_key}` : "No key saved";
    }
    if (provSel) {
      provSel.value = data.provider || "auto";
      updateModelOptions(data.model);
    }
    const baseInput = document.getElementById("api-base-url");
    if (baseInput && data.base_url !== undefined) {
      baseInput.value = data.base_url || "";
    }
  } catch (err) {
    console.error(err);
  }
}

function updateModelOptions(selectedModel = null) {
  const prov = document.getElementById("api-provider")?.value || "auto";
  const modSel = document.getElementById("api-model");
  const baseGrp = document.getElementById("api-base-url-group");
  if (baseGrp) baseGrp.classList.toggle("hidden", prov !== "custom");
  if (!modSel) return;
  const fallbackMap = {
    auto: ["auto (best default for key)"],
    gemini: ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"],
    openai: ["gpt-4o-mini", "gpt-4o"],
    anthropic: ["claude-3-5-haiku-latest", "claude-3-5-sonnet-latest"],
    groq: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"],
    openrouter: ["openai/gpt-4o-mini", "google/gemini-2.0-flash-001"],
    custom: ["gpt-4o-mini"],
  };
  const models = (state.aiStatus.supported_models && state.aiStatus.supported_models[prov]) || fallbackMap[prov] || fallbackMap.auto;
  modSel.innerHTML = models.map((m) => `<option value="${m}">${m}</option>`).join("");
  if (selectedModel && models.includes(selectedModel)) modSel.value = selectedModel;
}

async function saveAiSettings() {
  const provider = document.getElementById("api-provider").value;
  const model = document.getElementById("api-model").value;
  const apiKey = document.getElementById("api-key-input").value;
  const baseUrl = document.getElementById("api-base-url")?.value || "";

  const res = await fetch("/api/settings/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider, model, api_key: apiKey, base_url: baseUrl }),
  });
  const data = await res.json();
  if (!res.ok) {
    showToast(data.detail || "Failed to save settings.", "error");
    return;
  }
  document.getElementById("api-key-input").value = "";
  await loadAiSettings();
  showToast("API configuration saved securely on backend.", "success");
}

async function testAiSettings() {
  const msgEl = document.getElementById("api-test-msg");
  if (msgEl) msgEl.textContent = "Testing connection...";
  const res = await fetch("/api/settings/ai/test", { method: "POST" });
  const data = await res.json();
  state.aiVerified = Boolean(data.ok);
  if (msgEl) msgEl.textContent = data.message;
  await loadAiSettings();
  showToast(data.message, data.ok ? "success" : "error");
}

async function removeAiKey() {
  await fetch("/api/settings/ai", { method: "DELETE" });
  document.getElementById("api-key-input").value = "";
  const msgEl = document.getElementById("api-test-msg");
  if (msgEl) msgEl.textContent = "API key removed.";
  await loadAiSettings();
  showToast("API key removed from backend.", "info");
}

// ---------------------------------------------------------------------------
// Advanced Bulk Email Analysis (Standard ML + AI-Enhanced)
// ---------------------------------------------------------------------------
function selectBulkMode(mode) {
  state.bulkMode = mode;
  document.getElementById("bulk-mode-standard")?.classList.toggle("selected", mode === "standard");
  document.getElementById("bulk-mode-ai")?.classList.toggle("selected", mode === "ai");
  document.getElementById("bulk-privacy-note")?.classList.toggle("hidden", mode !== "ai");
}

function setupDropzone() {
  const dz = document.getElementById("dropzone");
  if (!dz) return;
  dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("dragover"); });
  dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
  dz.addEventListener("drop", (e) => {
    e.preventDefault();
    dz.classList.remove("dragover");
    if (e.dataTransfer.files.length) handleBulkFileSelect(e.dataTransfer.files[0]);
  });
}

async function handleBulkFileSelect(file) {
  if (!file) return;
  const errEl = document.getElementById("bulk-validation-error");
  errEl?.classList.add("hidden");

  if (!file.name.toLowerCase().endsWith(".csv")) {
    if (errEl) {
      errEl.textContent = "Invalid file format. Please select a .csv file.";
      errEl.classList.remove("hidden");
    }
    return;
  }

  state.bulkFile = file;
  document.getElementById("dropzone-title").textContent = `Validating: ${file.name}...`;

  try {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/bulk/inspect", { method: "POST", body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "CSV validation failed.");

    state.bulkUploadId = data.upload_id;
    document.getElementById("dropzone-title").textContent = `Ready: ${data.filename}`;
    document.getElementById("bulk-filename").textContent = data.filename;
    document.getElementById("bulk-record-count").textContent = `${data.total_rows} rows · ${data.duplicates_count} duplicates · ${data.empty_count} empty`;
    document.getElementById("bulk-controls").classList.remove("hidden");

    const cols = data.columns || [];
    const fillSelect = (id, selected, optional) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      const opts = optional ? ['<option value="">(None)</option>', ...cols.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)] : cols.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`);
      sel.innerHTML = opts.join("");
      if (selected) sel.value = selected;
    };
    fillSelect("map-msg-col", data.suggested_mapping.text_column, false);
    fillSelect("map-subj-col", data.suggested_mapping.subject_column, true);
    fillSelect("map-id-col", data.suggested_mapping.id_column, true);
    showToast(`Validated ${data.total_rows} rows from ${data.filename}.`, "success");
  } catch (err) {
    document.getElementById("dropzone-title").textContent = "Drag & drop a CSV file here, or click to select";
    if (errEl) {
      errEl.textContent = err.message;
      errEl.classList.remove("hidden");
    }
  }
}

async function startBulkAnalysisJob() {
  if (!state.bulkUploadId) return;
  const btn = document.getElementById("btn-bulk-run");
  btn.disabled = true;

  if (state.bulkPollTimer) clearInterval(state.bulkPollTimer);

  try {
    const res = await fetch("/api/bulk/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        upload_id: state.bulkUploadId,
        mode: state.bulkMode,
        text_column: document.getElementById("map-msg-col").value,
        subject_column: document.getElementById("map-subj-col").value,
        id_column: document.getElementById("map-id-col").value,
      }),
    });
    const snap = await res.json();
    if (!res.ok) throw new Error(snap.detail || "Failed to start bulk analysis.");

    state.bulkJobId = snap.job_id;
    state.bulkPage = 1;
    applyBulkSnapshot(snap);

    if (snap.status === "running") {
      state.bulkPollTimer = setInterval(() => pollBulkJob(snap.job_id), 900);
    } else {
      await refreshBulkHistory();
    }
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    btn.disabled = false;
  }
}

async function pollBulkJob(jobId) {
  try {
    const res = await fetch(`/api/bulk/jobs/${jobId}`);
    if (!res.ok) return;
    const snap = await res.json();
    applyBulkSnapshot(snap);
    if (snap.status !== "running") {
      clearInterval(state.bulkPollTimer);
      state.bulkPollTimer = null;
      await refreshBulkHistory();
      if (snap.status === "completed") showToast("Bulk analysis completed.", "success");
    }
  } catch (err) {
    console.error(err);
  }
}

async function continueBulkStandardFallback(jobId) {
  const res = await fetch(`/api/bulk/jobs/${jobId}/fallback`, { method: "POST" });
  if (!res.ok) return;
  const snap = await res.json();
  applyBulkSnapshot(snap);
  await refreshBulkHistory();
  showToast("Remaining records completed using Standard ML.", "success");
}

function applyBulkSnapshot(snap) {
  state.bulkJobSnapshot = snap;
  state.bulkRows = snap.results || [];

  // Live Progress Card
  document.getElementById("bulk-progress-card").classList.remove("hidden");
  document.getElementById("bulk-prog-title").textContent =
    snap.status === "running" ? "Processing Emails..." : snap.status === "partial_fallback" ? "AI Paused — Fallback Ready" : "Analysis Complete";
  document.getElementById("bulk-prog-mode").textContent = snap.mode === "ai" ? "AI-Enhanced" : "Standard ML";
  document.getElementById("bulk-prog-pct").textContent = `${snap.progress_pct}%`;
  document.getElementById("bulk-prog-bar").style.width = `${snap.progress_pct}%`;
  document.getElementById("bp-total").textContent = snap.total;
  document.getElementById("bp-proc").textContent = snap.processed;
  document.getElementById("bp-rem").textContent = snap.remaining;
  document.getElementById("bp-fail").textContent = snap.failed;
  document.getElementById("bp-current").textContent = snap.current_item ? `Currently processing: ${snap.current_item}` : "";

  const fbBanner = document.getElementById("bulk-fallback-banner");
  if (snap.ai_unavailable_reason) {
    fbBanner.classList.remove("hidden");
    fbBanner.innerHTML = `
      <strong>AI Analysis Paused:</strong> ${escapeHtml(snap.ai_unavailable_reason)}
      <div class="mt-8" style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn btn-outline btn-sm" onclick="continueBulkStandardFallback('${snap.job_id}')">Continue Remaining with Standard ML</button>
        <button class="btn btn-outline btn-sm" onclick="navigateRoute('/app/api-settings')">API Settings</button>
      </div>
    `;
  } else {
    fbBanner.classList.add("hidden");
  }

  // Results Dashboard
  const s = snap.summary;
  document.getElementById("bulk-results-wrap").classList.remove("hidden");
  document.getElementById("bulk-total").textContent = s.total;
  document.getElementById("bulk-spam").textContent = s.spam;
  document.getElementById("bulk-ham").textContent = s.ham;
  document.getElementById("bulk-invalid").textContent = s.failed;

  renderBulkCharts(snap);
  renderBulkTable();
}

function renderBulkCharts(snap) {
  const c = _chartColors();
  const s = snap.summary;

  const mkChart = (key, canvasId, cfg) => {
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;
    if (state.charts[key]) state.charts[key].destroy();
    state.charts[key] = new Chart(ctx, cfg);
  };

  mkChart("bulkDist", "chart-bulk-dist", {
    type: "doughnut",
    data: {
      labels: ["Spam", "Legitimate"],
      datasets: [{ data: [s.spam, s.ham], backgroundColor: ["#EF4444", "#10B981"], borderColor: c.surface, borderWidth: 3 }],
    },
    options: { responsive: true, maintainAspectRatio: false, cutout: "60%", plugins: { legend: { position: "bottom", labels: { color: c.text } } } },
  });

  mkChart("bulkRisk", "chart-bulk-risk", {
    type: "bar",
    data: {
      labels: ["High Risk", "Elevated Risk", "Low Risk"],
      datasets: [{ data: [s.risk_counts["High Risk"], s.risk_counts["Elevated Risk"], s.risk_counts["Low Risk"]], backgroundColor: ["#EF4444", "#FF5A2C", "#10B981"], borderRadius: 6 }],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { ticks: { color: c.text }, grid: { display: false } }, y: { beginAtZero: true, ticks: { color: c.muted, stepSize: 1 }, grid: { color: c.grid } } } },
  });

  mkChart("bulkConf", "chart-bulk-conf", {
    type: "bar",
    data: {
      labels: ["50-65%", "65-80%", "80-95%", "95-100%"],
      datasets: [{ data: [s.conf_buckets["50-65%"], s.conf_buckets["65-80%"], s.conf_buckets["80-95%"], s.conf_buckets["95-100%"]], backgroundColor: "#3B82F6", borderRadius: 6 }],
    },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { ticks: { color: c.text }, grid: { display: false } }, y: { beginAtZero: true, ticks: { color: c.muted, stepSize: 1 }, grid: { color: c.grid } } } },
  });

  const agreeCard = document.getElementById("bulk-agree-card");
  if (snap.mode === "ai") {
    agreeCard?.classList.remove("hidden");
    mkChart("bulkAgree", "chart-bulk-agree", {
      type: "doughnut",
      data: {
        labels: ["Agree", "Caution", "Disagree"],
        datasets: [{ data: [s.agreement_counts.Agree, s.agreement_counts.Caution, s.agreement_counts.Disagree], backgroundColor: ["#10B981", "#FF5A2C", "#EF4444"], borderColor: c.surface, borderWidth: 3 }],
      },
      options: { responsive: true, maintainAspectRatio: false, cutout: "60%", plugins: { legend: { position: "bottom", labels: { color: c.text } } } },
    });
  } else {
    agreeCard?.classList.add("hidden");
  }
}

function getFilteredBulkRows() {
  const q = document.getElementById("bulk-search").value.trim().toLowerCase();
  const filter = document.getElementById("bulk-filter").value;
  const sort = document.getElementById("bulk-sort").value;

  let rows = [...state.bulkRows];
  if (q) {
    rows = rows.filter(
      (r) => r.email_id.toLowerCase().includes(q) || r.subject.toLowerCase().includes(q) || r.message.toLowerCase().includes(q)
    );
  }
  if (filter !== "All") rows = rows.filter((r) => r.prediction === filter);
  if (sort === "desc") rows.sort((a, b) => b.confidence - a.confidence);
  if (sort === "asc") rows.sort((a, b) => a.confidence - b.confidence);
  return rows;
}

function changeBulkPage(delta) {
  const totalPages = Math.max(1, Math.ceil(getFilteredBulkRows().length / state.bulkPageSize));
  state.bulkPage = Math.min(Math.max(1, state.bulkPage + delta), totalPages);
  renderBulkTable();
}

function renderBulkTable() {
  const allRows = getFilteredBulkRows();
  const totalPages = Math.max(1, Math.ceil(allRows.length / state.bulkPageSize));
  if (state.bulkPage > totalPages) state.bulkPage = totalPages;

  const start = (state.bulkPage - 1) * state.bulkPageSize;
  const pageRows = allRows.slice(start, start + state.bulkPageSize);

  document.getElementById("bulk-page-info").textContent = `Page ${state.bulkPage} of ${totalPages} (${allRows.length} records)`;
  document.getElementById("bulk-tbody").innerHTML = pageRows.map((r) => {
    const tag = r.prediction === "Spam" ? "tag-red" : r.prediction === "Not Spam" ? "tag-green" : "tag-neutral";
    const aiLabel = r.ai_status === "success"
      ? (r.ai_analysis?.ai_verdict || "Analyzed")
      : r.ai_status === "not_requested"
        ? "Standard ML"
        : r.ai_status;
    return `
      <tr>
        <td class="mono muted">${escapeHtml(r.email_id)}</td>
        <td><strong>${escapeHtml(r.subject)}</strong></td>
        <td><span class="status-tag ${tag}">${escapeHtml(r.prediction)}</span></td>
        <td class="mono">${r.confidence.toFixed(1)}%</td>
        <td>${escapeHtml(r.risk_level)}</td>
        <td class="muted">${escapeHtml(aiLabel)}</td>
        <td class="text-right"><button class="btn btn-outline btn-sm" onclick="viewBulkEmailDetail(${r.row})">View Details</button></td>
      </tr>
    `;
  }).join("");
}

function viewBulkEmailDetail(rowNum) {
  const r = state.bulkRows.find((x) => x.row === rowNum);
  if (!r) return;

  const ai = r.ai_analysis;
  const aiSection = ai
    ? `
      <div class="ai-panel">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <strong>AI Security Analysis</strong>
          <span class="status-tag tag-neutral">${escapeHtml(ai.ai_verdict)} (${escapeHtml(ai.agreement)})</span>
        </div>
        <p style="margin:0; font-size:0.84rem;">${escapeHtml(ai.summary)}</p>
        ${ai.suspicious_phrases?.length ? `<div class="mt-8"><strong style="font-size:0.78rem;">Suspicious Phrases:</strong> ${ai.suspicious_phrases.map((x) => `<span class="token-pill spam">${escapeHtml(x)}</span>`).join(" ")}</div>` : ""}
        ${ai.recommendations?.length ? `<div class="mt-8"><strong style="font-size:0.78rem;">Recommendations:</strong><ul class="ai-list">${ai.recommendations.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul></div>` : ""}
      </div>
    `
    : `<p class="muted mt-12" style="font-size:0.82rem;">AI Status: ${escapeHtml(r.ai_error || r.ai_status)}</p>`;

  document.getElementById("modal-title").textContent = `${r.email_id} · Email Detail`;
  document.getElementById("modal-body").innerHTML = `
    <div class="info-list">
      <div><span>Subject</span><strong>${escapeHtml(r.subject)}</strong></div>
      <div><span>ML Classification</span><span class="status-tag ${r.prediction === "Spam" ? "tag-red" : "tag-green"}">${escapeHtml(r.prediction)}</span></div>
      <div><span>ML Confidence</span><strong class="mono">${r.confidence.toFixed(1)}%</strong></div>
      <div><span>Risk Level</span><strong>${escapeHtml(r.risk_level)}</strong></div>
    </div>
    <div class="mt-12">
      <strong style="font-size:0.82rem;">Original Message</strong>
      <p class="muted mt-8" style="font-size:0.84rem; max-height:120px; overflow:auto;">${escapeHtml(r.message)}</p>
    </div>
    ${r.ml_signals?.length ? `<div class="mt-8"><strong style="font-size:0.78rem;">ML Signal Words:</strong> ${r.ml_signals.map((x) => `<span class="token-pill ${r.label === "spam" ? "spam" : "ham"}">${escapeHtml(x)}</span>`).join(" ")}</div>` : ""}
    ${aiSection}
  `;
  document.getElementById("modal-footer").innerHTML = `<button class="btn btn-outline" onclick="closeModal()">Close</button>`;
  document.getElementById("modal-overlay").classList.remove("hidden");
  lucide.createIcons();
}

function exportBulkJob(fmt) {
  if (!state.bulkJobId) return;
  window.location.href = `/api/bulk/jobs/${state.bulkJobId}/export?format=${fmt}`;
}

async function refreshBulkHistory() {
  try {
    const res = await fetch("/api/bulk/history");
    if (!res.ok) return;
    const data = await res.json();
    const sessions = data.sessions || [];
    state.bulkSessionsCount = sessions.length;
    const bulkCountEl = document.getElementById("dash-bulk-count");
    if (bulkCountEl) bulkCountEl.textContent = sessions.length;
    const emptyEl = document.getElementById("bulk-sessions-empty");
    const wrapEl = document.getElementById("bulk-sessions-wrap");
    const tbody = document.getElementById("bulk-sessions-tbody");
    if (!emptyEl || !wrapEl || !tbody) return;

    if (sessions.length === 0) {
      emptyEl.classList.remove("hidden");
      wrapEl.classList.add("hidden");
      return;
    }
    emptyEl.classList.add("hidden");
    wrapEl.classList.remove("hidden");
    tbody.innerHTML = sessions.map((s) => `
      <tr>
        <td class="mono muted">${s.job_id}</td>
        <td><strong>${escapeHtml(s.filename)}</strong></td>
        <td>${s.mode === "ai" ? "AI-Enhanced" : "Standard ML"}</td>
        <td class="mono muted">${s.created_at}</td>
        <td class="mono">${s.total}</td>
        <td class="mono text-red">${s.spam_count}</td>
        <td class="mono text-green">${s.ham_count}</td>
        <td><span class="status-tag tag-neutral">${escapeHtml(s.status)}</span></td>
        <td class="text-right"><button class="btn btn-outline btn-sm" onclick="reopenBulkSession('${s.job_id}')">Reopen</button></td>
      </tr>
    `).join("");
  } catch (err) {
    console.error(err);
  }
}

async function reopenBulkSession(jobId) {
  const res = await fetch(`/api/bulk/jobs/${jobId}`);
  if (!res.ok) return;
  const snap = await res.json();
  state.bulkJobId = snap.job_id;
  state.bulkPage = 1;
  applyBulkSnapshot(snap);
  showToast(`Loaded session ${jobId}.`, "info");
}

function downloadSampleCsv() {
  const csv = [
    "email_id,subject,message",
    '"EML-01","URGENT Prize","Congratulations! You won a free $1000 gift card. Click here to claim now!"',
    '"EML-02","Team Sync","Hi team, our weekly engineering sync is moved to 3 PM in Room B."',
    '"EML-03","Security Alert","Your bank account has been suspended. Verify your PIN immediately."',
    '"EML-04","Lunch Plans","Are we still meeting for lunch tomorrow at 12:30 PM?"',
  ].join("\n");
  triggerDownload(csv, "sentinel_sample_emails.csv");
}

function triggerDownload(content, filename) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------
function renderHistoryPage() {
  const hist = state.history;
  const q = document.getElementById("hist-search").value.trim().toLowerCase();
  const cls = document.getElementById("hist-filter-cls").value;
  const dateVal = document.getElementById("hist-filter-date").value;

  let filtered = hist;
  if (q) filtered = filtered.filter((h) => h.subject.toLowerCase().includes(q) || h.preview.toLowerCase().includes(q));
  if (cls !== "All") filtered = filtered.filter((h) => h.label === cls);
  if (dateVal) filtered = filtered.filter((h) => h.timestamp.startsWith(dateVal));

  const emptyEl = document.getElementById("hist-empty");
  const wrapEl = document.getElementById("hist-table-wrap");

  if (filtered.length === 0) {
    emptyEl.classList.remove("hidden");
    wrapEl.classList.add("hidden");
    return;
  }

  emptyEl.classList.add("hidden");
  wrapEl.classList.remove("hidden");

  document.getElementById("hist-tbody").innerHTML = filtered.map((item) => `
    <tr>
      <td class="mono muted">${item.id}</td>
      <td><strong>${escapeHtml(item.subject)}</strong></td>
      <td><span class="status-tag ${item.label === "spam" ? "tag-red" : "tag-green"}">${item.label === "spam" ? "SPAM" : "NOT SPAM"}</span></td>
      <td class="mono">${item.confidence.toFixed(1)}%</td>
      <td class="muted mono">${item.timestamp}</td>
      <td class="text-right">
        <button class="btn btn-outline btn-sm" onclick="viewRecord('${item.id}')">View</button>
        <button class="btn btn-danger-outline btn-sm" onclick="deleteRecord('${item.id}')">Delete</button>
      </td>
    </tr>
  `).join("");
}

function viewRecord(id) {
  const item = state.history.find((h) => h.id === id);
  if (!item) return;

  document.getElementById("modal-title").textContent = `${item.id} · Scan Details`;
  document.getElementById("modal-body").innerHTML = `
    <div class="info-list">
      <div><span>Subject</span><strong>${escapeHtml(item.subject)}</strong></div>
      <div><span>Result</span><span class="status-tag ${item.label === "spam" ? "tag-red" : "tag-green"}">${item.label === "spam" ? "SPAM" : "NOT SPAM"}</span></div>
      <div><span>Confidence</span><strong class="mono">${item.confidence.toFixed(1)}%</strong></div>
      <div><span>Timestamp</span><strong class="mono">${item.timestamp}</strong></div>
    </div>
    <p class="mt-12 muted">${escapeHtml(item.preview)}</p>
  `;
  document.getElementById("modal-footer").innerHTML = `<button class="btn btn-outline" onclick="closeModal()">Close</button>`;
  document.getElementById("modal-overlay").classList.remove("hidden");
  lucide.createIcons();
}

async function deleteRecord(id) {
  await fetch(`/api/history/${id}`, { method: "DELETE" });
  await refreshHistory();
  showToast(`Deleted ${id}.`, "info");
}

function promptClearHistory() {
  document.getElementById("modal-title").textContent = "Clear Analysis History";
  document.getElementById("modal-body").innerHTML = `<p>Are you sure you want to clear all recorded email scans from this session?</p>`;
  document.getElementById("modal-footer").innerHTML = `
    <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
    <button class="btn btn-danger-outline" onclick="confirmClearHistory()">Confirm Clear</button>
  `;
  document.getElementById("modal-overlay").classList.remove("hidden");
  lucide.createIcons();
}

async function confirmClearHistory() {
  await fetch("/api/history", { method: "DELETE" });
  closeModal();
  await refreshHistory();
  showToast("Session history cleared.", "success");
}

function closeModal() {
  document.getElementById("modal-overlay").classList.add("hidden");
}

// ---------------------------------------------------------------------------
// Model Intelligence (Home Summary + Dedicated Page)
// ---------------------------------------------------------------------------
async function loadModelIntelligence() {
  try {
    const res = await fetch("/api/model/metrics");
    if (!res.ok) return;
    const data = await res.json();
    const m = data.metrics;
    state.lastMetrics = m;

    const acc = `${(m.accuracy * 100).toFixed(1)}%`;
    const prec = `${(m.precision * 100).toFixed(1)}%`;
    const rec = `${(m.recall * 100).toFixed(1)}%`;
    const f1 = `${(m.f1_score * 100).toFixed(1)}%`;

    animateCountUp(document.getElementById("home-acc"), m.accuracy * 100);
    animateCountUp(document.getElementById("home-prec"), m.precision * 100);
    animateCountUp(document.getElementById("home-rec"), m.recall * 100);
    animateCountUp(document.getElementById("home-f1"), m.f1_score * 100);
    document.getElementById("sc-acc").textContent = acc;
    document.getElementById("sc-pr").textContent = `${prec} / ${rec}`;
    document.getElementById("sc-f1").textContent = f1;

    animateCountUp(document.getElementById("intel-acc"), m.accuracy * 100);
    animateCountUp(document.getElementById("intel-prec"), m.precision * 100);
    animateCountUp(document.getElementById("intel-rec"), m.recall * 100);
    animateCountUp(document.getElementById("intel-f1"), m.f1_score * 100);
    document.getElementById("intel-test-sz").textContent = `Test split: ${m.test_size} emails`;
    document.getElementById("intel-train-sz").textContent = `Train split: ${m.train_size} emails`;
    document.getElementById("intel-vocab").textContent = `${m.vocabulary_size} features`;
    document.getElementById("intel-total").textContent = `${m.dataset_total} labeled emails`;

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt("app-mini-acc", acc);
    setTxt("app-mini-pr", `${prec} / ${rec}`);
    setTxt("app-mini-f1", f1);
    setTxt("app-intel-acc", acc);
    setTxt("app-intel-prec", prec);
    setTxt("app-intel-rec", rec);
    setTxt("app-intel-f1", f1);
    setTxt("mh-dataset", `${m.dataset_total} emails`);
    setTxt("mh-metrics", `${acc} / ${f1}`);

    renderConfusionMatrix(m.confusion_matrix, "confusion-matrix");
    renderConfusionMatrix(m.confusion_matrix, "app-confusion-matrix");
    renderDistChart(m.spam_count, m.ham_count);
    renderMetricsBar(m);
  } catch (err) {
    console.error(err);
  }
}

function renderConfusionMatrix(cm, targetId = "confusion-matrix") {
  const el = document.getElementById(targetId);
  if (!el) return;
  const [[tn, fp], [fn, tp]] = cm;
  el.innerHTML = `
    <div></div>
    <div class="cm-header">Predicted: Not Spam</div>
    <div class="cm-header">Predicted: Spam</div>
    <div class="cm-row-label">Actual: Not Spam</div>
    <div class="cm-cell ok"><div class="cm-num">${tn}</div><div style="font-size:0.72rem;">True Negative</div></div>
    <div class="cm-cell err"><div class="cm-num">${fp}</div><div style="font-size:0.72rem;">False Positive</div></div>
    <div class="cm-row-label">Actual: Spam</div>
    <div class="cm-cell err"><div class="cm-num">${fn}</div><div style="font-size:0.72rem;">False Negative</div></div>
    <div class="cm-cell ok"><div class="cm-num">${tp}</div><div style="font-size:0.72rem;">True Positive</div></div>
  `;
}

function _chartColors() {
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  return {
    text: dark ? "#CBD5E1" : "#374151",
    muted: dark ? "#94A3B8" : "#6B7280",
    grid: dark ? "#243045" : "#E5E7EB",
    surface: dark ? "#111827" : "#FFFFFF",
    barNeutral: dark ? "#60A5FA" : "#111827",
  };
}

function renderDistChart(spamCount, hamCount) {
  const ctx = document.getElementById("chart-intel-dist");
  if (!ctx) return;
  const c = _chartColors();
  if (state.charts.intelDist) state.charts.intelDist.destroy();
  state.charts.intelDist = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: ["Spam", "Not Spam (Ham)"],
      datasets: [{
        data: [spamCount, hamCount],
        backgroundColor: ["#DC2626", "#059669"],
        borderColor: c.surface,
        borderWidth: 3,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "62%",
      plugins: { legend: { position: "bottom", labels: { color: c.text, padding: 14 } } },
    },
  });
}

function renderMetricsBar(m) {
  const ctx = document.getElementById("chart-intel-metrics");
  if (!ctx) return;
  const c = _chartColors();
  if (state.charts.intelMetrics) state.charts.intelMetrics.destroy();
  state.charts.intelMetrics = new Chart(ctx, {
    type: "bar",
    data: {
      labels: ["Accuracy", "Precision", "Recall", "F1-Score"],
      datasets: [{
        data: [
          +(m.accuracy * 100).toFixed(1),
          +(m.precision * 100).toFixed(1),
          +(m.recall * 100).toFixed(1),
          +(m.f1_score * 100).toFixed(1),
        ],
        backgroundColor: ["#2563EB", "#6D28D9", "#059669", c.barNeutral],
        borderRadius: 8,
        barThickness: 34,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: c.text }, grid: { display: false } },
        y: { min: 0, max: 105, ticks: { color: c.muted }, grid: { color: c.grid } },
      },
    },
  });
}

async function retrainModel() {
  try {
    showToast("Retraining Multinomial Naive Bayes model...", "info");
    const res = await fetch("/api/model/retrain", { method: "POST" });
    if (!res.ok) throw new Error("Retraining failed.");
    await checkHealth();
    await loadModelIntelligence();
    showToast("Model retrained and reloaded.", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

function setTableDensity(val) {
  document.body.classList.toggle("density-compact", val === "compact");
  showToast(`Table density set to ${val}.`, "info");
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

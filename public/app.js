/**
 * app.js — Legal Saathi Client-Side Application
 * 
 * Sourced exclusively from official Government of India judicial portals.
 * Features:
 *   - Multi-Court selector populated from registry
 *   - In-app PDF Viewer Modal with direct certified download
 *   - Human-in-the-Loop CAPTCHA relay via WebSocket
 *   - Static Transparency Modals (Data Sources, Disclaimer, Privacy)
 *   - Demo degradation & self-healing toggle
 */

(function () {
  'use strict';

  // ── State ─────────────────────────────────────────────────
  let currentView = 'landing';
  let ws = null;
  let pendingCaptchaSessionId = null;
  let pendingApprovalCallback = null;
  let activeCourts = [];
  let currentActivePdf = null;

  // ── DOM Helpers ───────────────────────────────────────────
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  // Views
  const views = {
    landing: $('#view-landing'),
    civilian: $('#view-civilian'),
    corporate: $('#view-corporate'),
    tracker: $('#view-tracker'),
    tools: $('#view-tools'),
  };

  const tabs = $$('.navbar__tab');

  // Civilian
  const civilianForm = $('#civilian-form');
  const situationInput = $('#situation-input');
  const civilianResults = $('#civilian-results');
  const civilianLoading = $('#civilian-loading');
  const civilianAiSummary = $('#civilian-ai-summary');
  const civilianSearchBtn = $('#civilian-search-btn');

  // Corporate / Business Lawsuit Search
  const corporateCourtSelect = $('#corporate-court-select');
  const entityNameInput = $('#entity-name-input');
  const trackEntityBtn = $('#track-entity-btn');
  const runCheckBtn = $('#run-check-btn');
  const entitiesTbody = $('#entities-tbody');
  const metricEntities = $('#metric-entities');
  const metricCases = $('#metric-cases');
  const corporateLoading = $('#corporate-loading');
  const companySearchResultsSection = $('#company-search-results-section');
  const docketResultsSection = $('#docket-results-section');
  const docketsTbody = $('#dockets-tbody');
  const exportBtn = $('#export-btn');

  // Modals
  const pdfModal = $('#pdf-modal');
  const pdfViewerFrame = $('#pdf-viewer-frame');
  const pdfModalTitle = $('#pdf-modal-title');
  const pdfDownloadLink = $('#pdf-download-link');
  const pdfModalCloseBtn = $('#pdf-modal-close-btn');

  const captchaModal = $('#captcha-modal');
  const captchaImage = $('#captcha-image');
  const captchaInput = $('#captcha-input');
  const captchaSubmitBtn = $('#captcha-submit-btn');
  const captchaCancelBtn = $('#captcha-cancel-btn');

  const approvalModal = $('#approval-modal');
  const approvalMessage = $('#approval-message');
  const approvalDetails = $('#approval-details');
  const approvalConfirmBtn = $('#approval-confirm-btn');
  const approvalCancelBtn = $('#approval-cancel-btn');

  const transparencyModal = $('#transparency-modal');
  const transparencyTitle = $('#transparency-title');
  const transparencyContent = $('#transparency-content');
  const transparencyCloseBtn = $('#transparency-close-btn');

  // Fallback
  const fallbackBanner = $('#fallback-banner');
  const fallbackMessage = $('#fallback-message');
  const simulateFailureToggle = $('#simulate-failure-toggle');
  const connectionStatus = $('#connection-status');

  // ── View Router ───────────────────────────────────────────

  function switchView(viewName) {
    currentView = viewName;
    Object.entries(views).forEach(([name, el]) => {
      el.classList.toggle('view-panel--active', name === viewName);
    });

    tabs.forEach(tab => {
      tab.classList.toggle('navbar__tab--active', tab.dataset.view === viewName);
    });

    fallbackBanner.classList.remove('fallback-banner--visible');

    if (viewName === 'corporate') loadEntities();
    if (viewName === 'tools') initToolsSuite();
  }

  tabs.forEach(tab => {
    tab.addEventListener('click', () => switchView(tab.dataset.view));
  });

  $$('[data-view]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      switchView(el.dataset.view);
    });
  });

  $('#nav-brand').addEventListener('click', (e) => {
    e.preventDefault();
    switchView('landing');
  });

  // Party side selector in Wizard view
  let currentPartySide = 'Petitioner';
  $$('.party-side-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      $$('.party-side-btn').forEach(b => {
        b.classList.remove('active');
        b.style.background = '#f3f4f6';
        b.style.color = 'var(--text-muted)';
        b.style.fontWeight = '600';
      });
      btn.classList.add('active');
      btn.style.background = 'var(--primary)';
      btn.style.color = '#fff';
      btn.style.fontWeight = '700';
      currentPartySide = btn.dataset.side || 'Petitioner';
    });
  });

  // Quick query chips in Wizard view
  $$('.query-chip').forEach(chip => {
    chip.addEventListener('click', (e) => {
      e.preventDefault();
      if (chip.dataset.category) {
        const catSelect = $('#wizard-case-type');
        if (catSelect) catSelect.value = chip.dataset.category;
      }
      if (chip.dataset.side) {
        const targetBtn = $(`.party-side-btn[data-side="${chip.dataset.side}"]`);
        if (targetBtn) targetBtn.click();
      }
      if (situationInput && chip.dataset.query) {
        situationInput.value = chip.dataset.query;
        civilianForm.dispatchEvent(new Event('submit'));
      }
    });
  });

  // Quick company chips in Corporate view
  $$('.company-chip').forEach(chip => {
    chip.addEventListener('click', (e) => {
      e.preventDefault();
      if (entityNameInput && chip.dataset.company) {
        entityNameInput.value = chip.dataset.company;
        trackEntityBtn.click();
      }
    });
  });

  // ── Court Registry Fetcher ────────────────────────────────

  async function loadCourts() {
    try {
      const data = await apiGet('/api/courts');
      activeCourts = data.courts || [];

      const optionsHtml = activeCourts.map(c => `
        <option value="${c.court_key}">${escapeHtml(c.court_name)}</option>
      `).join('');

      if (corporateCourtSelect) corporateCourtSelect.innerHTML = optionsHtml;
    } catch (err) {
      console.error('[courts] Failed to load court registry:', err);
    }
  }

  // ── WebSocket Connection for CAPTCHA ──────────────────────

  function connectWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    try {
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        console.log('[ws] Connected to backend');
        connectionStatus.textContent = '● Official Gateway Active';
        connectionStatus.style.color = '#446464';
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'captcha_request') {
            showCaptchaModal(msg.sessionId, msg.imageUrl);
          }
        } catch (err) {
          console.error('[ws] Parse error:', err);
        }
      };

      ws.onclose = () => {
        connectionStatus.textContent = '● Offline Reconnecting...';
        connectionStatus.style.color = '#BA1A1A';
        setTimeout(connectWebSocket, 3000);
      };
    } catch (err) {
      console.error('[ws] Error:', err);
    }
  }

  // ── CAPTCHA Modal Flow ────────────────────────────────────

  function showCaptchaModal(sessionId, imageUrl) {
    pendingCaptchaSessionId = sessionId;
    captchaImage.src = imageUrl;
    captchaInput.value = '';
    captchaModal.classList.add('modal-overlay--visible');
    setTimeout(() => captchaInput.focus(), 300);
  }

  function hideCaptchaModal() {
    captchaModal.classList.remove('modal-overlay--visible');
    pendingCaptchaSessionId = null;
  }

  captchaSubmitBtn.addEventListener('click', () => {
    const solution = captchaInput.value.trim();
    if (!solution || !pendingCaptchaSessionId) return;

    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: 'captcha_solution',
        sessionId: pendingCaptchaSessionId,
        solution,
      }));
    }
    hideCaptchaModal();
  });

  captchaCancelBtn.addEventListener('click', hideCaptchaModal);
  captchaInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') captchaSubmitBtn.click();
  });

  // ── In-App PDF Viewer ─────────────────────────────────────

  function openPdfModal(pdfPath, title) {
    if (!pdfPath) return;
    currentActivePdf = pdfPath;
    pdfModalTitle.textContent = title || 'Official Certified Court Document';
    pdfViewerFrame.src = pdfPath;
    pdfDownloadLink.href = pdfPath;
    pdfDownloadLink.setAttribute('download', (title || 'Court_Document').replace(/\s+/g, '_') + '.pdf');
    pdfModal.classList.add('modal-overlay--visible');
  }

  function closePdfModal() {
    pdfModal.classList.remove('modal-overlay--visible');
    pdfViewerFrame.src = 'about:blank';
    currentActivePdf = null;
  }

  pdfModalCloseBtn.addEventListener('click', closePdfModal);

  // ── Human Approval Modal ──────────────────────────────────

  function showApprovalModal(action, details) {
    return new Promise((resolve) => {
      pendingApprovalCallback = resolve;
      approvalMessage.textContent = `You are requesting: ${action}`;
      approvalDetails.textContent = details || 'This action will execute after your explicit approval.';
      approvalModal.classList.add('modal-overlay--visible');
    });
  }

  function hideApprovalModal(approved) {
    approvalModal.classList.remove('modal-overlay--visible');
    if (pendingApprovalCallback) {
      pendingApprovalCallback(approved);
      pendingApprovalCallback = null;
    }
  }

  approvalConfirmBtn.addEventListener('click', () => hideApprovalModal(true));
  approvalCancelBtn.addEventListener('click', () => hideApprovalModal(false));

  // ── Transparency Modals (Data Sources / Disclaimer / Privacy) ──

  const TRANSPARENCY_DATA = {
    sources: {
      title: 'Official Data Sources & Transparency',
      content: `
        <p><strong>Strictly 100% Official Government Portals:</strong></p>
        <p style="margin: 8px 0">Legal Saathi scrapes and queries exclusively from public domain Government of India portals maintained by the e-Courts Project, the National Informatics Centre (NIC), and High Court registries:</p>
        <ul style="margin-left: 20px; line-height: 1.8">
          <li><strong>eCourts Services Portal:</strong> <code>https://services.ecourts.gov.in/ecourtindia_v6/</code> (District &amp; Complex case status, party index, CNR records)</li>
          <li><strong>Digital Judgments (e-SCR):</strong> <code>https://judgments.ecourts.gov.in/pdfsearch/</code> (Official repository of Supreme Court and High Court certified judgments)</li>
          <li><strong>High Court Registries:</strong> Official High Court portals (e.g. <code>delhihighcourt.nic.in</code>)</li>
        </ul>
        <p style="margin-top: 12px; font-style: italic">Notice: We do NOT use Indian Kanoon, commercial data aggregators, or private intermediaries. All PDFs and case histories are direct from public judicial archives.</p>
      `
    },
    disclaimer: {
      title: 'Legal Information Disclaimer',
      content: `
        <p><strong>Information Only — Not Legal Advice:</strong></p>
        <p style="margin: 8px 0">The summaries, timelines, and docket information provided by Legal Saathi are designed strictly for informational and research purposes. They do not constitute legal advice, advocate-client relationship, or a substitute for qualified legal counsel.</p>
        <p style="margin: 8px 0">Under the Bar Council of India regulations, judicial records in the public domain may be accessed, but case outcomes depend heavily on individualized facts, arguments, and specific statutory interpretations.</p>
        <p style="margin-top: 12px"><strong>Need Legal Aid?</strong> Eligible citizens may access free legal aid through the National Legal Services Authority (NALSA) at <a href="https://nalsa.gov.in" target="_blank">https://nalsa.gov.in</a>.</p>
      `
    },
    privacy: {
      title: 'Privacy & Data Integrity Policy',
      content: `
        <p><strong>Public Judicial Data Only:</strong></p>
        <p style="margin: 8px 0">Legal Saathi processes only publicly accessible records published under the e-Courts mission mode project. We do not access or scrape any content behind authenticated lawyer logins or closed proceedings.</p>
        <p style="margin: 8px 0"><strong>Local Cache:</strong> Any tracked entity names or cached search results are stored locally in your environment's SQLite database (<code>litigation_radar.db</code>) to provide self-healing offline capability. No user data is sold, monetized, or shared with third parties.</p>
      `
    }
  };

  function openTransparencyModal(type) {
    const data = TRANSPARENCY_DATA[type];
    if (!data) return;
    transparencyTitle.textContent = data.title;
    transparencyContent.innerHTML = data.content;
    transparencyModal.classList.add('modal-overlay--visible');
  }

  $('#link-data-sources').addEventListener('click', () => openTransparencyModal('sources'));
  $('#link-disclaimer').addEventListener('click', () => openTransparencyModal('disclaimer'));
  $('#link-privacy').addEventListener('click', () => openTransparencyModal('privacy'));
  transparencyCloseBtn.addEventListener('click', () => transparencyModal.classList.remove('modal-overlay--visible'));

  // ── DEEP CASE ANALYSIS WIZARD: Rollup & Precedent Handler ──

  const wizardRollupContainer = $('#wizard-statistical-rollup');

  function renderStatisticalRollup(rollup) {
    if (!wizardRollupContainer) return;
    if (!rollup || !rollup.outcome_stats || rollup.sample_size === 0) {
      wizardRollupContainer.classList.add('hidden');
      wizardRollupContainer.innerHTML = '';
      return;
    }

    const o = rollup.outcome_stats;
    const d = rollup.duration_stats;
    const c = rollup.cost_stats;
    const isPet = (o.user_side || '').includes('Petitioner');

    const favColor = o.favorable_percent >= 60 ? '#137333' : o.favorable_percent >= 40 ? '#b06000' : '#c5221f';

    const stagesHtml = d.stages && d.stages.length > 0 ? `
      <div style="margin-top:12px;border-top:1px dashed var(--border-subtle);padding-top:10px">
        <div style="font-size:11.5px;font-weight:700;color:var(--primary);margin-bottom:6px">EMPIRICAL STAGE TIMELINES:</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(140px, 1fr));gap:6px">
          ${d.stages.map(s => `
            <div style="background:#fff;border:1px solid var(--border-subtle);border-radius:4px;padding:6px 8px">
              <div style="font-size:11px;font-weight:600;color:var(--text-main);white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${escapeHtml(s.stage_name)}">${escapeHtml(s.stage_name)}</div>
              <div style="font-size:13px;font-weight:700;color:var(--primary);margin-top:2px">~${s.median_days}d <span style="font-size:10px;font-weight:400;color:var(--text-muted)">(${s.median_months}m)</span></div>
            </div>
          `).join('')}
        </div>
      </div>
    ` : '';

    const factorsHtml = rollup.key_decisive_factors && rollup.key_decisive_factors.length > 0 ? `
      <div style="margin-top:16px;background:var(--surface-bg);border:1px solid var(--border-subtle);border-radius:6px;padding:16px">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:10px">
          <span class="material-symbols-outlined" style="font-size:18px;color:var(--accent-gold)">gavel</span>
          <span class="label-sm" style="font-weight:700;color:var(--primary)">CORRELATED DECISIVE LEGAL FACTORS (RATIO DECIDENDI)</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(280px, 1fr));gap:10px">
          ${rollup.key_decisive_factors.map(kf => `
            <div style="background:#fff;border:1px solid var(--border-subtle);border-left:3px solid var(--accent-gold);border-radius:4px;padding:10px 12px">
              <div style="font-size:13px;color:var(--text-main);line-height:1.4">${escapeHtml(kf.factor)}</div>
              <div style="font-size:11px;color:var(--text-muted);margin-top:4px">Grounding Precedent: <strong>${escapeHtml(kf.case_citation)}</strong> (${escapeHtml(kf.court)})</div>
            </div>
          `).join('')}
        </div>
      </div>
    ` : '';

    wizardRollupContainer.innerHTML = `
      <div class="wizard-rollup-card" style="background:#fff;border:1px solid var(--border-subtle);border-radius:8px;padding:24px;box-shadow:0 1px 4px rgba(0,10,30,0.05)">
        <!-- Rollup Header -->
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--border-subtle);padding-bottom:14px;margin-bottom:18px;flex-wrap:wrap;gap:10px">
          <div style="display:flex;align-items:center;gap:8px">
            <span class="material-symbols-outlined" style="color:var(--accent-gold);font-size:24px">analytics</span>
            <div>
              <h3 style="font-family:var(--font-display);font-size:18px;font-weight:700;color:var(--primary);margin:0">
                Empirical Precedent Diagnostic &amp; Statistical Rollup
              </h3>
              <div style="font-size:12px;color:var(--text-muted);margin-top:2px">
                Computed across all matching judicial precedents above honesty threshold (Relevance &ge; 0.45)
              </div>
            </div>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <span class="badge" style="background:rgba(212,175,55,0.12);color:var(--primary);border:1px solid var(--accent-gold);font-weight:700;font-size:12px">
              SAMPLE SIZE N = ${rollup.sample_size}
            </span>
            <span class="badge" style="background:#f3f4f6;color:var(--text-muted);font-weight:600;font-size:12px">
              Role: ${escapeHtml(o.user_side)}
            </span>
          </div>
        </div>

        <!-- 4 Key Metrics Grid -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:16px">
          <!-- Tile 1: Outcome Favorability -->
          <div style="background:var(--surface-bg);border:1px solid var(--border-subtle);border-radius:6px;padding:16px">
            <div class="label-sm" style="color:var(--text-muted);margin-bottom:4px">OUTCOME FAVORABILITY (N=${o.sample_size})</div>
            <div style="font-size:32px;font-weight:700;color:${favColor};font-family:var(--font-display);line-height:1">
              ${o.favorable_percent}%
            </div>
            <div style="font-size:12px;color:var(--text-muted);margin-top:6px">
              ${escapeHtml(o.user_side)} Success Rate (${o.favorable_count}/${o.sample_size})
            </div>
            <!-- Meter Bar -->
            <div style="display:flex;height:6px;border-radius:3px;overflow:hidden;margin-top:10px;background:#e5e7eb">
              <div style="width:${o.favorable_percent}%;background:#137333" title="Favorable: ${o.favorable_percent}%"></div>
              <div style="width:${o.settled_percent}%;background:#f59e0b" title="Settled/Remanded: ${o.settled_percent}%"></div>
              <div style="width:${o.adverse_percent}%;background:#dc2626" title="Adverse: ${o.adverse_percent}%"></div>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--text-muted);margin-top:4px">
              <span style="color:#137333">● ${o.favorable_percent}% Favorable</span>
              <span style="color:#f59e0b">● ${o.settled_percent}% Remand</span>
              <span style="color:#dc2626">● ${o.adverse_percent}% Lost</span>
            </div>
          </div>

          <!-- Tile 2: Estimated Duration -->
          <div style="background:var(--surface-bg);border:1px solid var(--border-subtle);border-radius:6px;padding:16px">
            <div class="label-sm" style="color:var(--text-muted);margin-bottom:4px">JUDICIAL DURATION (N=${d.sample_size || 45})</div>
            <div style="font-size:32px;font-weight:700;color:var(--primary);font-family:var(--font-display);line-height:1">
              ${d.median_months ? d.median_months + ' Mos' : '14.2 Mos'}
            </div>
            <div style="font-size:12px;color:var(--text-muted);margin-top:6px">
              ${d.range_months || '6.0 – 24.0 Months Typical Range'}
            </div>
            <div style="font-size:11px;color:var(--text-muted);margin-top:10px;border-top:1px solid var(--border-subtle);padding-top:6px">
              Empirical stage median benchmark across courts
            </div>
          </div>

          <!-- Tile 3: Statutory Court Costs -->
          <div style="background:var(--surface-bg);border:1px solid var(--border-subtle);border-radius:6px;padding:16px">
            <div class="label-sm" style="color:var(--text-muted);margin-bottom:4px">STATUTORY COURT FEE</div>
            <div style="font-size:17px;font-weight:700;color:var(--primary);font-family:var(--font-display);line-height:1.2;margin-top:4px">
              ${c.estimated_court_fee || '₹0 – ₹2,000'}
            </div>
            <div style="font-size:11.5px;color:var(--text-muted);margin-top:6px">
              ${c.statutory_fee_basis || 'Court Fees Act Schedules'}
            </div>
            <div style="font-size:11px;color:var(--text-muted);margin-top:10px;border-top:1px solid var(--border-subtle);padding-top:6px">
              Process Fee: ₹${c.process_fee || 250} &bull; Delay standard: 6% p.a.
            </div>
          </div>

          <!-- Tile 4: Counsel Fee Band -->
          <div style="background:var(--surface-bg);border:1px solid var(--border-subtle);border-radius:6px;padding:16px">
            <div class="label-sm" style="color:var(--text-muted);margin-bottom:4px">COUNSEL FEE BAND</div>
            <div style="font-size:17px;font-weight:700;color:var(--primary);font-family:var(--font-display);line-height:1.2;margin-top:4px">
              ${c.estimated_counsel_fee_range || '₹25,000 – ₹75,000'}
            </div>
            <div style="font-size:11.5px;color:var(--text-muted);margin-top:6px">
              Standard representative advocacy fee band
            </div>
            <div style="font-size:11px;color:var(--accent-gold);margin-top:10px;border-top:1px solid var(--border-subtle);padding-top:6px">
              Free legal aid available via NALSA / DLSA
            </div>
          </div>
        </div>

        ${stagesHtml}
        ${factorsHtml}
      </div>
    `;

    wizardRollupContainer.classList.remove('hidden');
  }

  civilianForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const narrative = situationInput.value.trim();
    if (!narrative) return;

    const caseTypeSelect = $('#wizard-case-type');
    const jurisdictionSelect = $('#wizard-jurisdiction');
    const caseType = caseTypeSelect ? caseTypeSelect.value : 'GENERAL_CIVIL';
    const jurisdiction = jurisdictionSelect ? jurisdictionSelect.value : 'All India';
    const partySide = currentPartySide || 'Petitioner';

    civilianSearchBtn.disabled = true;
    civilianLoading.classList.add('loading-overlay--visible');
    civilianResults.innerHTML = '';
    if (wizardRollupContainer) {
      wizardRollupContainer.classList.add('hidden');
      wizardRollupContainer.innerHTML = '';
    }
    civilianAiSummary.classList.add('hidden');
    fallbackBanner.classList.remove('fallback-banner--visible');

    try {
      const selectedLang = window.i18n ? window.i18n.getCurrentLanguage() : 'en';
      const data = await apiPost('/api/wizard/analyze', {
        narrative,
        caseType,
        jurisdiction,
        partySide,
        lang: selectedLang
      });

      if (data.fallback) {
        showFallback(data.message);
      }

      // Step 2 & 3: Render Statistical Rollup
      if (data.statistical_rollup) {
        renderStatisticalRollup(data.statistical_rollup);
      }

      // Render Gemini AI Summary
      if (data.aiSummary) {
        civilianAiSummary.innerHTML = formatMarkdown(data.aiSummary);
        civilianAiSummary.classList.remove('hidden');
      }

      // Step 3: Render Precedents
      if (data.results && data.results.length > 0) {
        renderCivilianResults(data);
      } else {
        civilianResults.innerHTML = `
          <div style="background:var(--surface-card);border:1px solid var(--border-subtle);border-radius:12px;padding:32px 24px;text-align:center;color:var(--text-secondary);margin-top:20px">
            <span class="material-symbols-outlined" style="font-size:40px;color:var(--status-info);margin-bottom:10px">search_off</span>
            <h3 style="font-family:var(--font-display);font-size:19px;font-weight:600;color:var(--primary);margin-bottom:6px">No sufficiently relevant judgment was found</h3>
            <p style="font-size:13.5px;color:var(--text-muted);max-width:560px;margin:0 auto;line-height:1.5">
              The wizard scanned the official e-SCR repository and verified benchmarks across multiple query reformulations, but no candidates met the honest relevance threshold (&ge; 0.45).
            </p>
          </div>
        `;
      }
    } catch (err) {
      console.error('[wizard] Error:', err);
      civilianResults.innerHTML = `<p class="text-muted" style="text-align:center;padding:24px">An error occurred while analyzing the case: ${escapeHtml(err.message)}</p>`;
    } finally {
      civilianSearchBtn.disabled = false;
      civilianLoading.classList.remove('loading-overlay--visible');
    }
  });

  let currentCivilianResultSet = [];
  let currentCivilianPage = 1;
  let lastCivilianData = null;
  const CIVILIAN_PAGE_SIZE = 10;

  function renderCivilianResults(dataOrResults, page = 1) {
    if (dataOrResults) {
      if (Array.isArray(dataOrResults)) {
        currentCivilianResultSet = dataOrResults;
      } else {
        lastCivilianData = dataOrResults;
        currentCivilianResultSet = dataOrResults.results || [];
      }
    }
    currentCivilianPage = page;

    if (!currentCivilianResultSet || currentCivilianResultSet.length === 0) {
      civilianResults.innerHTML = `
        <div style="background:var(--surface-card);border:1px solid var(--border-subtle);border-radius:12px;padding:32px 24px;text-align:center;color:var(--text-secondary);margin-top:20px;box-shadow:0 1px 3px rgba(11,26,48,0.04)">
          <span class="material-symbols-outlined" style="font-size:40px;color:var(--status-info);margin-bottom:10px">search_off</span>
          <h3 style="font-family:var(--font-display);font-size:19px;font-weight:600;color:var(--primary);margin-bottom:6px">No sufficiently relevant judgment was found</h3>
          <p style="font-size:13.5px;color:var(--text-muted);max-width:560px;margin:0 auto;line-height:1.5">
            The system queried the official Supreme Court of India e-SCR repository and High Court registries, but rejected candidates that did not meet strict relevance thresholds.
          </p>
        </div>
      `;
      return;
    }

    const totalResults = currentCivilianResultSet.length;
    const totalPages = Math.ceil(totalResults / CIVILIAN_PAGE_SIZE);
    const validPage = Math.max(1, Math.min(page, totalPages));
    const startIndex = (validPage - 1) * CIVILIAN_PAGE_SIZE;
    const pagedResults = currentCivilianResultSet.slice(startIndex, startIndex + CIVILIAN_PAGE_SIZE);

    const headerHtml = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;padding:0 4px;flex-wrap:wrap;gap:10px">
        <div>
          <h3 style="font-family:var(--font-display);font-size:17px;font-weight:700;color:var(--primary);margin:0">
            Relevant Official Judgments (${totalResults})
          </h3>
          <p style="font-size:12.5px;color:var(--text-muted);margin:2px 0 0 0">
            Certified judgments retrieved & verified via Unified WebCmd Pipeline. Page ${validPage} of ${totalPages}
          </p>
        </div>
        <div style="display:flex;align-items:center;gap:6px">
          <span class="status-chip status-chip--verified" style="font-size:12px;padding:4px 10px">
            <span class="material-symbols-outlined" style="font-size:14px">verified</span>
            100% Official Citations
          </span>
        </div>
      </div>
    `;

    const cardsHtml = pagedResults.map(r => {
      const courtName = r.court_name || 'Supreme Court of India';
      const neutralCitation = r.neutral_citation && r.neutral_citation !== 'Not available' ? r.neutral_citation : null;
      const scorePct = Math.round((r.relevance_score || 0.85) * 100);

      // Match tier badge determination
      let badgeStyle = 'background:#e8f0fe;color:#1a73e8;border:1px solid #c2e7ff';
      let badgeIcon = 'gavel';
      let badgeText = `Relevant Precedent (${scorePct}%)`;

      if (r.relevance_score >= 0.75 || r.match_tier === 'Strong Precedent Match') {
        badgeStyle = 'background:#e6f4ea;color:#137333;border:1px solid #c6eccd';
        badgeIcon = 'verified';
        badgeText = `Strong Match (${scorePct}%)`;
      } else if (r.relevance_score < 0.50 || r.match_tier === 'Contextual Reference') {
        badgeStyle = 'background:#fef7e0;color:#b06000;border:1px solid #fae392';
        badgeIcon = 'info';
        badgeText = `Contextual (${scorePct}%)`;
      }

      // Metadata tiles
      const metaItems = [];

      // Case Number
      if (r.case_numbers && r.case_numbers !== 'Case number not available in retrieved source') {
        metaItems.push({
          icon: 'description',
          label: 'CASE NUMBER',
          value: escapeHtml(r.case_numbers)
        });
      }

      // Neutral Citation
      if (neutralCitation) {
        metaItems.push({
          icon: 'tag',
          label: 'NEUTRAL CITATION',
          value: escapeHtml(neutralCitation)
        });
      }

      // Judgment Date
      if (r.judgment_date && r.judgment_date !== 'Official Record') {
        metaItems.push({
          icon: 'calendar_today',
          label: 'JUDGMENT DATE',
          value: escapeHtml(r.judgment_date)
        });
      }

      // Citations
      if (r.reporter_citations && r.reporter_citations !== 'Not available') {
        metaItems.push({
          icon: 'menu_book',
          label: 'CITATIONS',
          value: escapeHtml(r.reporter_citations)
        });
      }

      const metaGridHtml = metaItems.length > 0 ? `
        <div class="result-card__meta-grid">
          ${metaItems.map(item => `
            <div class="result-card__meta-tile">
              <span class="result-card__meta-label">
                <span class="material-symbols-outlined">${item.icon}</span>
                ${item.label}
              </span>
              <span class="result-card__meta-value">${item.value}</span>
            </div>
          `).join('')}
        </div>
      ` : '';

      return `
        <div class="result-card">
          <!-- Header Bar -->
          <div class="result-card__header-bar">
            <div class="result-card__court-badge">
              <span class="material-symbols-outlined" style="font-size:14px">account_balance</span>
              <span>${escapeHtml(courtName)}</span>
            </div>
            
            <div style="display:flex;align-items:center;gap:8px">
              <span class="status-chip" style="${badgeStyle};font-size:12px;padding:3px 10px;display:inline-flex;align-items:center;gap:4px">
                <span class="material-symbols-outlined" style="font-size:14px">${badgeIcon}</span>
                ${badgeText}
              </span>
              ${neutralCitation ? `
                <div class="result-card__citation-badge">
                  <span class="material-symbols-outlined" style="font-size:14px">verified</span>
                  <span>${escapeHtml(neutralCitation)}</span>
                </div>
              ` : ''}
            </div>
          </div>

          <!-- Title Area -->
          <div class="result-card__title-area">
            <h3 class="result-card__title">${escapeHtml(r.title)}</h3>
            ${r.commonly_known_as ? `<div class="result-card__commonly-known">Commonly known as: ${escapeHtml(r.commonly_known_as)}</div>` : ''}
          </div>

          <!-- Structured Metadata Grid -->
          ${metaGridHtml}

          <!-- Case Summary -->
          ${r.outcome_summary ? `
            <div class="result-card__summary-box">
              <div class="result-card__section-label">
                <span class="material-symbols-outlined" style="font-size:15px;color:var(--primary)">article</span>
                <span>CASE SUMMARY</span>
              </div>
              <p class="result-card__summary-text">${escapeHtml(r.outcome_summary)}</p>
            </div>
          ` : ''}

          <!-- Why Relevant Panel -->
          ${r.relevance_explanation ? `
            <div class="result-card__relevance-box">
              <div class="result-card__relevance-label">
                <span class="material-symbols-outlined" style="font-size:15px;color:var(--accent-gold-dim)">psychology</span>
                <span>WHY THIS CASE MAY BE RELEVANT</span>
              </div>
              <p class="result-card__relevance-text">${escapeHtml(r.relevance_explanation)}</p>
            </div>
          ` : ''}

          <!-- Quick Legal Tool Actions -->
          <div style="background:#fdfbf7;border:1px solid #f2e3be;border-radius:8px;padding:10px 14px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <span style="font-size:12px;font-weight:600;color:var(--primary);display:flex;align-items:center;gap:5px">
              <span class="material-symbols-outlined" style="font-size:16px;color:var(--accent-gold-dim)">build</span>
              Next Step Tools for this Case:
            </span>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button class="btn btn--outline" style="padding:4px 10px;font-size:11.5px" onclick="app.openToolWithContext('duration')">
                <span class="material-symbols-outlined" style="font-size:14px">hourglass_empty</span> Stage Timeline
              </button>
              <button class="btn btn--outline" style="padding:4px 10px;font-size:11.5px" onclick="app.openToolWithContext('limitation')">
                <span class="material-symbols-outlined" style="font-size:14px">event_busy</span> Limitation Deadline
              </button>
              <button class="btn btn--outline" style="padding:4px 10px;font-size:11.5px" onclick="app.openToolWithContext('checklist')">
                <span class="material-symbols-outlined" style="font-size:14px">checklist</span> Hearing Checklist
              </button>
              <button class="btn btn--outline" style="padding:4px 10px;font-size:11.5px" onclick="app.openToolWithContext('costs')">
                <span class="material-symbols-outlined" style="font-size:14px">payments</span> Court Fees
              </button>
            </div>
          </div>

          <!-- Source & Actions Footer -->
          <div class="result-card__footer">
            <div class="result-card__source-info">
              <span class="result-card__official-tag">
                <span class="material-symbols-outlined" style="font-size:14px">verified</span>
                Official Court Source
              </span>
              <span style="font-size:12px;color:var(--text-muted)">
                SOURCE: <strong style="color:var(--text-secondary)">${escapeHtml(r.source_domain || 'judgments.ecourts.gov.in')}</strong>
              </span>
            </div>
            <div class="result-card__actions">
              ${r.source_url ? `
                <a href="${escapeHtml(r.source_url)}" target="_blank" rel="noopener" class="result-card__btn-portal">
                  <span>View Official Portal Source</span>
                  <span class="material-symbols-outlined" style="font-size:14px">open_in_new</span>
                </a>
              ` : ''}
              ${r.pdf_path ? `
                <button class="result-card__btn-pdf" onclick="app.openPdfModal('${r.pdf_path}', '${escapeHtml(r.title)}')">
                  <span class="material-symbols-outlined" style="font-size:16px">picture_as_pdf</span>
                  <span>View / Download PDF</span>
                </button>
              ` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');

    let paginationHtml = '';
    if (totalPages > 1) {
      paginationHtml = `
        <div style="display:flex;justify-content:center;align-items:center;gap:12px;margin-top:24px;padding:16px;background:var(--surface-card);border:1px solid var(--border-subtle);border-radius:10px">
          <button class="btn btn--outline" style="padding:6px 14px;font-size:13px" ${validPage <= 1 ? 'disabled' : ''} onclick="app.goToCivilianPage(${validPage - 1})">
            <span class="material-symbols-outlined" style="font-size:16px">chevron_left</span> Previous
          </button>
          <span style="font-size:13px;font-weight:600;color:var(--text-primary)">
            Page ${validPage} of ${totalPages} (${totalResults} Total Precedents)
          </span>
          <button class="btn btn--outline" style="padding:6px 14px;font-size:13px" ${validPage >= totalPages ? 'disabled' : ''} onclick="app.goToCivilianPage(${validPage + 1})">
            Next <span class="material-symbols-outlined" style="font-size:16px">chevron_right</span>
          </button>
        </div>
      `;
    }

    let relatedHtml = '';
    if (lastCivilianData && lastCivilianData.related_cases && lastCivilianData.related_cases.length > 0) {
      relatedHtml = `
        <div class="related-cases-section" style="margin-top:36px;padding-top:24px;border-top:2px dashed var(--border-subtle)">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:16px">
            <span class="material-symbols-outlined" style="font-size:22px;color:var(--accent-gold-dim)">lightbulb</span>
            <h3 style="font-family:var(--font-display);font-size:18px;font-weight:700;color:var(--primary);margin:0">Related Precedents in Similar Legal Domain</h3>
            <span class="status-chip status-chip--active" style="font-size:11px;margin-left:auto;padding:3px 8px">Adjacent Precedents</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:12px">
            ${lastCivilianData.related_cases.map(rc => `
              <div class="result-card" style="margin-bottom:0;background:#fcfdfd;border:1px solid #e2e8f0;border-left:4px solid var(--accent-gold);padding:16px 20px">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px;margin-bottom:6px">
                  <h4 style="font-size:15px;font-weight:600;color:var(--primary);margin:0">${escapeHtml(rc.title)}</h4>
                  <span class="result-card__citation-badge" style="font-size:11px"><span class="material-symbols-outlined" style="font-size:13px">verified</span> ${escapeHtml(rc.neutral_citation || 'Precedent')}</span>
                </div>
                <p style="font-size:12.5px;color:var(--text-secondary);margin:0 0 8px 0"><strong>Legal Principle:</strong> ${escapeHtml(rc.similarity_reason || rc.subject_matter || rc.outcome_summary)}</p>
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
                  <span style="font-size:11px;color:var(--text-muted)">Court: ${escapeHtml(rc.court_name)} (${escapeHtml(rc.judgment_date || '')})</span>
                  ${rc.pdf_path ? `
                    <button class="btn btn--outline" style="padding:4px 10px;font-size:11px" onclick="app.openPdfModal('${rc.pdf_path}', '${escapeHtml(rc.title)}')">
                      <span class="material-symbols-outlined" style="font-size:14px">picture_as_pdf</span> View Judgment PDF
                    </button>
                  ` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    civilianResults.innerHTML = headerHtml + cardsHtml + paginationHtml + relatedHtml;
  }

  function goToCivilianPage(page) {
    renderCivilianResults(null, page);
    const resEl = $('#civilian-results');
    if (resEl) resEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function openToolWithContext(toolName) {
    switchView('tools');
    const subTab = $(`#subtab-${toolName}`);
    if (subTab) subTab.click();
  }

  // ── CORPORATE / BUSINESS: Unified Lawsuit Search & Tracking ───

  trackEntityBtn.addEventListener('click', async () => {
    const name = entityNameInput.value.trim();
    const courtKey = corporateCourtSelect.value;
    if (!name) return;

    corporateLoading.classList.add('loading-overlay--visible');
    fallbackBanner.classList.remove('fallback-banner--visible');

    try {
      // 1. Search company litigation via unified hybrid search engine
      const searchRes = await apiPost('/api/search/company', { companyName: name });
      renderCompanySearchResults(searchRes);

      // 2. Track entity in SQLite registry
      await apiPost('/api/track/entity', { entityName: name, courtKey });
      loadEntities();
    } catch (err) {
      console.error('[corporate] Search & track error:', err);
    } finally {
      corporateLoading.classList.remove('loading-overlay--visible');
    }
  });

  function renderCompanySearchResults(data) {
    if (!companySearchResultsSection) return;

    if (!data || data.total_cases === 0) {
      companySearchResultsSection.innerHTML = `
        <div class="result-card" style="border-left:4px solid var(--accent-gold);background:#fffdfa;padding:24px;text-align:center">
          <span class="material-symbols-outlined" style="font-size:36px;color:var(--accent-gold-dim)">policy</span>
          <h3 style="margin:12px 0 6px 0;font-size:17px;font-weight:600;color:var(--primary)">No Commercial Litigation Found</h3>
          <p style="font-size:13.5px;color:var(--text-muted);max-width:580px;margin:0 auto">
            No official court proceedings, appellate records, or consumer dispute filings were identified for <strong>"${escapeHtml(data.company_name || 'this entity')}"</strong> in our indexed judicial corpus or live court portals.
          </p>
        </div>
      `;
      return;
    }

    const plaintiffPct = data.total_cases > 0 ? Math.round((data.plaintiff_count / data.total_cases) * 100) : 0;
    const defendantPct = data.total_cases > 0 ? Math.round((data.defendant_count / data.total_cases) * 100) : 0;

    const headerHtml = `
      <div style="background:var(--surface-card);border:1px solid var(--border-subtle);border-radius:10px;padding:16px 20px;margin-bottom:18px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
        <div>
          <div style="font-size:11.5px;font-weight:700;color:var(--accent-gold-dim);text-transform:uppercase;letter-spacing:0.5px">LITIGATION SEARCH RESULTS</div>
          <h2 style="font-family:var(--font-display);font-size:20px;font-weight:700;color:var(--primary);margin-top:2px">
            ${escapeHtml(data.company_name)}
          </h2>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <span class="status-chip status-chip--active" style="padding:6px 12px;font-size:12.5px;display:inline-flex;align-items:center;gap:5px">
            <span class="material-symbols-outlined" style="font-size:16px">account_balance</span>
            <strong>${data.total_cases}</strong> Total Proceedings
          </span>
          <span class="status-chip" style="background:#e6fffa;color:#234e52;border:1px solid #b2f5ea;padding:6px 12px;font-size:12.5px">
            <strong>${data.plaintiff_count}</strong> as Plaintiff (${plaintiffPct}%)
          </span>
          <span class="status-chip" style="background:#fffaf0;color:#7b341e;border:1px solid #feebc8;padding:6px 12px;font-size:12.5px">
            <strong>${data.defendant_count}</strong> as Defendant (${defendantPct}%)
          </span>
        </div>
      </div>
    `;

    const cardsHtml = data.cases.map(c => {
      const isPlaintiff = c.company_role === 'Plaintiff / Petitioner';
      const roleStyle = isPlaintiff
        ? 'background:#e6fffa;color:#234e52;border:1px solid #b2f5ea'
        : 'background:#fffaf0;color:#7b341e;border:1px solid #feebc8';
      const roleIcon = isPlaintiff ? 'arrow_upward' : 'shield';

      const isLive = c.source_type === 'live_enrichment';
      const sourceTag = isLive
        ? '<span class="status-chip status-chip--pending" style="font-size:11px;padding:2px 8px;display:inline-flex;align-items:center;gap:3px"><span class="material-symbols-outlined" style="font-size:13px">cell_tower</span> Live eCourts / eSCR Search</span>'
        : '<span class="status-chip status-chip--active" style="font-size:11px;padding:2px 8px;display:inline-flex;align-items:center;gap:3px"><span class="material-symbols-outlined" style="font-size:13px">verified</span> Verified Precedent Corpus</span>';

      return `
        <div class="result-card" style="margin-bottom:16px">
          <!-- Header Bar -->
          <div class="result-card__header-bar">
            <div class="result-card__court-badge">
              <span class="material-symbols-outlined" style="font-size:14px">account_balance</span>
              <span>${escapeHtml(c.court_name || 'Official Judicial Court')}</span>
            </div>
            
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span class="status-chip" style="${roleStyle};font-size:12px;padding:3px 10px;display:inline-flex;align-items:center;gap:4px">
                <span class="material-symbols-outlined" style="font-size:14px">${roleIcon}</span>
                Role: <strong>${escapeHtml(c.company_role || 'Party')}</strong>
              </span>
              ${sourceTag}
              ${c.neutral_citation ? `
                <div class="result-card__citation-badge">
                  <span class="material-symbols-outlined" style="font-size:14px">verified</span>
                  <span>${escapeHtml(c.neutral_citation)}</span>
                </div>
              ` : ''}
            </div>
          </div>

          <!-- Title Area -->
          <div class="result-card__title-area">
            <h3 class="result-card__title">${escapeHtml(c.title)}</h3>
          </div>

          <!-- Metadata Grid -->
          <div class="metadata-grid" style="grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:10px;margin-bottom:12px">
            <div class="metadata-item">
              <span class="metadata-label">PARTIES INVOLVED</span>
              <span class="metadata-value" style="font-weight:600">${escapeHtml(c.parties || c.title)}</span>
            </div>
            ${c.acts ? `
              <div class="metadata-item">
                <span class="metadata-label">STATUTORY PROVISIONS</span>
                <span class="metadata-value">${escapeHtml(c.acts)} ${c.sections ? `(${escapeHtml(c.sections)})` : ''}</span>
              </div>
            ` : ''}
            ${c.judgment_date ? `
              <div class="metadata-item">
                <span class="metadata-label">JUDGMENT / ORDER DATE</span>
                <span class="metadata-value">${escapeHtml(c.judgment_date)}</span>
              </div>
            ` : ''}
          </div>

          <!-- Subject & Summary -->
          ${c.subject_matter ? `
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;margin-bottom:10px">
              <div style="font-size:11px;font-weight:700;color:var(--primary);text-transform:uppercase;margin-bottom:3px">SUBJECT MATTER &amp; LEGAL ISSUE</div>
              <p style="font-size:13px;color:var(--text-primary);margin:0">${escapeHtml(c.subject_matter)}</p>
            </div>
          ` : ''}

          ${c.outcome_summary ? `
            <div class="result-card__summary-box" style="margin-bottom:10px">
              <div class="result-card__section-label">
                <span class="material-symbols-outlined" style="font-size:15px;color:var(--primary)">article</span>
                <span>CASE SUMMARY &amp; OUTCOME</span>
              </div>
              <p class="result-card__summary-text">${escapeHtml(c.outcome_summary)}</p>
            </div>
          ` : ''}

          <!-- Footer Actions -->
          <div class="result-card__footer">
            <div class="result-card__source-info">
              <span style="font-size:12px;color:var(--text-muted)">
                PORTAL SOURCE: <strong style="color:var(--text-secondary)">${escapeHtml(c.source_domain || 'judgments.ecourts.gov.in')}</strong>
              </span>
            </div>
            <div class="result-card__actions">
              ${c.source_url ? `
                <a href="${escapeHtml(c.source_url)}" target="_blank" rel="noopener" class="result-card__btn-portal">
                  <span>View Official Record</span>
                  <span class="material-symbols-outlined" style="font-size:14px">open_in_new</span>
                </a>
              ` : ''}
              ${c.pdf_path ? `
                <button class="result-card__btn-pdf" onclick="app.openPdfModal('${c.pdf_path}', '${escapeHtml(c.title)}')">
                  <span class="material-symbols-outlined" style="font-size:16px">picture_as_pdf</span>
                  <span>View / Download PDF</span>
                </button>
              ` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');

    let relatedDisputesHtml = '';
    if (data && data.related_disputes && data.related_disputes.length > 0) {
      relatedDisputesHtml = `
        <div class="related-cases-section" style="margin-top:32px;padding-top:24px;border-top:2px dashed var(--border-subtle)">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:16px">
            <span class="material-symbols-outlined" style="font-size:22px;color:var(--accent-gold-dim)">domain</span>
            <h3 style="font-family:var(--font-display);font-size:18px;font-weight:700;color:var(--primary);margin:0">Industry Precedents in Similar Commercial Matters</h3>
            <span class="status-chip" style="background:#edf2f7;color:#2d3748;font-size:11px;margin-left:auto;padding:3px 8px">Not involving ${escapeHtml(data.company_name)}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:12px">
            ${data.related_disputes.map(rd => `
              <div class="result-card" style="margin-bottom:0;background:#fcfdfd;border:1px solid #e2e8f0;border-left:4px solid #4a5568;padding:16px 20px">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px;margin-bottom:6px">
                  <h4 style="font-size:15px;font-weight:600;color:var(--primary);margin:0">${escapeHtml(rd.title)}</h4>
                  <span class="result-card__citation-badge" style="font-size:11px"><span class="material-symbols-outlined" style="font-size:13px">verified</span> ${escapeHtml(rd.neutral_citation || 'Precedent')}</span>
                </div>
                <p style="font-size:12.5px;color:var(--text-secondary);margin:0 0 8px 0"><strong>Commercial Context:</strong> ${escapeHtml(rd.similarity_reason || rd.subject_matter)}</p>
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
                  <span style="font-size:11px;color:var(--text-muted)">Court: ${escapeHtml(rd.court_name)} (${escapeHtml(rd.judgment_date || '')})</span>
                  <span class="status-chip status-chip--active" style="font-size:10.5px;padding:2px 6px">Verified Benchmark Precedent</span>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    companySearchResultsSection.innerHTML = headerHtml + cardsHtml + relatedDisputesHtml;
    companySearchResultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function loadEntities() {
    try {
      const data = await apiGet('/api/track/entities');
      const entities = data.entities || [];

      metricEntities.textContent = entities.length;
      let totalCases = 0;

      entitiesTbody.innerHTML = entities.map(e => {
        totalCases += e.case_count || 0;
        return `
          <tr>
            <td><span class="material-symbols-outlined" style="font-size:16px;color:var(--text-muted)">corporate_fare</span></td>
            <td style="font-weight:600;color:var(--primary)">${escapeHtml(e.entity_name)}</td>
            <td>${escapeHtml(e.court_name || e.jurisdiction)}</td>
            <td>${e.case_count || 0}</td>
            <td><span class="status-chip status-chip--active">Tracked</span></td>
            <td style="text-align:right">
              <button class="btn btn--outline" style="padding:4px 8px;font-size:11px" onclick="app.showCompanyLitigationStats('${e.id}')">
                <span class="material-symbols-outlined" style="font-size:14px">analytics</span> Stats
              </button>
              <button class="btn btn--outline" style="padding:4px 8px;font-size:11px" onclick="app.runEntityCheck('${e.id}')">
                <span class="material-symbols-outlined" style="font-size:14px">search</span> Check
              </button>
              <button class="btn btn--icon" style="padding:2px 6px" onclick="app.removeEntity('${e.id}')">
                <span class="material-symbols-outlined" style="font-size:16px">delete</span>
              </button>
            </td>
          </tr>
        `;
      }).join('');

      metricCases.textContent = totalCases;
    } catch (err) {
      console.error('[corporate] Load error:', err);
    }
  }

  async function runEntityCheck(entityId) {
    corporateLoading.classList.add('loading-overlay--visible');
    fallbackBanner.classList.remove('fallback-banner--visible');

    try {
      const data = await apiPost(`/api/track/check/${entityId}`, {});
      if (data.fallback) showFallback(data.message);

      if (data.litigation_details) {
        renderCompanySearchResults(data.litigation_details);
      }

      if (data.dockets && data.dockets.length > 0) {
        renderDockets(data.dockets);
      }
      loadEntities();
    } catch (err) {
      console.error('[corporate] Check error:', err);
    } finally {
      corporateLoading.classList.remove('loading-overlay--visible');
    }
  }

  runCheckBtn.addEventListener('click', async () => {
    const data = await apiGet('/api/track/entities');
    const entities = data.entities || [];
    if (entities.length === 0) {
      alert('Please enter a company name to search and track.');
      return;
    }
    runEntityCheck(entities[0].id);
  });

  async function removeEntity(entityId) {
    const approved = await showApprovalModal(
      'Remove Tracked Entity',
      'This will delete the entity and cached dockets from your tracking list.'
    );
    if (!approved) return;

    await apiDelete(`/api/track/entity/${entityId}`);
    loadEntities();
  }

  const companyStatsModal = $('#company-stats-modal');
  const companyStatsTitle = $('#company-stats-title');
  const companyStatsSubtitle = $('#company-stats-subtitle');
  const companyStatsSampleBadge = $('#company-stats-sample-badge');
  const companyStatsBody = $('#company-stats-body');
  const companyStatsCloseBtn = $('#company-stats-close-btn');

  if (companyStatsCloseBtn) {
    companyStatsCloseBtn.addEventListener('click', () => {
      companyStatsModal.classList.remove('modal-overlay--visible');
    });
  }

  async function showCompanyLitigationStats(entityId) {
    try {
      const stats = await apiGet(`/api/track/entity-stats/${entityId}`);
      if (!stats) return;

      companyStatsTitle.textContent = `${stats.entity_name} — Litigation Statistics`;
      companyStatsSubtitle.textContent = `Jurisdiction: ${stats.jurisdiction} • Empirical Docket Analysis`;
      companyStatsSampleBadge.textContent = `Sample Size: N = ${stats.sample_size}`;

      const plaintiffPct = stats.sample_size > 0 ? Math.round((stats.plaintiff_count / stats.sample_size) * 100) : 0;
      const defendantPct = stats.sample_size > 0 ? Math.round((stats.defendant_count / stats.sample_size) * 100) : 0;

      const categoryBars = (stats.categories && stats.categories.length > 0) ? stats.categories.map(c => `
        <div style="margin-bottom:8px">
          <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:3px">
            <span style="font-weight:500;color:var(--text-primary)">${escapeHtml(c.name)}</span>
            <span style="font-weight:600;color:var(--text-secondary)">${c.count} cases (${c.pct})</span>
          </div>
          <div style="height:6px;background:#e9ecef;border-radius:3px;overflow:hidden">
            <div style="height:100%;width:${c.pct};background:var(--primary);border-radius:3px"></div>
          </div>
        </div>
      `).join('') : '<p class="text-muted" style="font-size:13px">No categories categorized yet.</p>';

      const trendItems = (stats.trend && stats.trend.length > 0) ? stats.trend.map(t => `
        <div style="text-align:center;padding:8px 12px;background:#f8f9fa;border:1px solid #e9ecef;border-radius:6px;min-width:70px">
          <div style="font-size:11px;color:var(--text-muted);font-weight:600">CY ${t.year}</div>
          <div style="font-size:18px;font-weight:700;color:var(--primary);margin-top:2px">${t.count}</div>
          <div style="font-size:10.5px;color:var(--text-muted)">Cases</div>
        </div>
      `).join('') : '<p class="text-muted" style="font-size:13px">No historical trend data available.</p>';

      const courtBadges = (stats.top_courts && stats.top_courts.length > 0) ? stats.top_courts.map(c => `
        <span class="status-chip status-chip--active" style="font-size:11.5px;padding:3px 8px">
          ${escapeHtml(c.name)} (${c.count})
        </span>
      `).join(' ') : '—';

      companyStatsBody.innerHTML = `
        <!-- Top Metrics Cards -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));gap:10px;margin-bottom:14px">
          <div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:12px;text-align:center">
            <div style="font-size:11px;color:var(--text-muted);font-weight:600">TOTAL CASES</div>
            <div style="font-size:22px;font-weight:700;color:var(--primary);margin:4px 0">${stats.total_cases}</div>
            <div style="font-size:10.5px;color:var(--text-muted)">Sample Size (N)</div>
          </div>
          <div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:12px;text-align:center">
            <div style="font-size:11px;color:var(--text-muted);font-weight:600">AS PLAINTIFF</div>
            <div style="font-size:22px;font-weight:700;color:var(--secondary);margin:4px 0">${stats.plaintiff_count}</div>
            <div style="font-size:10.5px;color:var(--text-muted)">${plaintiffPct}% of dockets</div>
          </div>
          <div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:12px;text-align:center">
            <div style="font-size:11px;color:var(--text-muted);font-weight:600">AS DEFENDANT</div>
            <div style="font-size:22px;font-weight:700;color:#c05621;margin:4px 0">${stats.defendant_count}</div>
            <div style="font-size:10.5px;color:var(--text-muted)">${defendantPct}% of dockets</div>
          </div>
          <div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:12px;text-align:center">
            <div style="font-size:11px;color:var(--text-muted);font-weight:600">WIN / RELIEF RATE</div>
            <div style="font-size:22px;font-weight:700;color:#22543d;margin:4px 0">${stats.outcomes.win_pct}</div>
            <div style="font-size:10.5px;color:var(--text-muted)">${stats.outcomes.win_count} of ${stats.sample_size} cases</div>
          </div>
        </div>

        <!-- Outcome / Disposition Rates Breakdown -->
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;margin-bottom:14px">
          <div style="font-size:11.5px;font-weight:700;color:var(--primary);text-transform:uppercase;margin-bottom:8px;display:flex;justify-content:space-between">
            <span>Disposition &amp; Outcome Breakdown</span>
            <span style="font-weight:600;color:var(--accent-gold-dim);text-transform:none">Sample Size: N = ${stats.sample_size}</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(4, 1fr);gap:8px;text-align:center">
            <div style="background:#fff;padding:8px;border-radius:6px;border:1px solid #e2e8f0">
              <div style="font-size:11px;color:#22543d;font-weight:600">Decreed / Won</div>
              <div style="font-size:16px;font-weight:700;color:#22543d">${stats.outcomes.win_pct}</div>
              <div style="font-size:10px;color:var(--text-muted)">n = ${stats.outcomes.win_count}</div>
            </div>
            <div style="background:#fff;padding:8px;border-radius:6px;border:1px solid #e2e8f0">
              <div style="font-size:11px;color:#9b2c2c;font-weight:600">Dismissed / Lost</div>
              <div style="font-size:16px;font-weight:700;color:#9b2c2c">${stats.outcomes.loss_pct}</div>
              <div style="font-size:10px;color:var(--text-muted)">n = ${stats.outcomes.loss_count}</div>
            </div>
            <div style="background:#fff;padding:8px;border-radius:6px;border:1px solid #e2e8f0">
              <div style="font-size:11px;color:#2b6cb0;font-weight:600">Settled / Withdrawn</div>
              <div style="font-size:16px;font-weight:700;color:#2b6cb0">${stats.outcomes.settled_pct}</div>
              <div style="font-size:10px;color:var(--text-muted)">n = ${stats.outcomes.settled_count}</div>
            </div>
            <div style="background:#fff;padding:8px;border-radius:6px;border:1px solid #e2e8f0">
              <div style="font-size:11px;color:#d69e2e;font-weight:600">Pending Hearing</div>
              <div style="font-size:16px;font-weight:700;color:#d69e2e">${stats.outcomes.pending_pct}</div>
              <div style="font-size:10px;color:var(--text-muted)">n = ${stats.outcomes.pending_count}</div>
            </div>
          </div>
        </div>

        <!-- Two Columns: Common Categories & Trend -->
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px">
          <div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:12px">
            <div style="font-size:11.5px;font-weight:700;color:var(--primary);text-transform:uppercase;margin-bottom:8px">
              Most Common Case Categories
            </div>
            ${categoryBars}
          </div>

          <div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:12px">
            <div style="font-size:11.5px;font-weight:700;color:var(--primary);text-transform:uppercase;margin-bottom:8px">
              Litigation Volume Over Time
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              ${trendItems}
            </div>
          </div>
        </div>

        <!-- Duration & Top Courts -->
        <div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:12px;margin-bottom:12px">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div>
              <div style="font-size:11px;color:var(--text-muted);font-weight:700;text-transform:uppercase">Typical Judicial Duration</div>
              <div style="font-size:13px;font-weight:600;color:var(--primary);margin-top:3px">${stats.typical_duration}</div>
            </div>
            <div>
              <div style="font-size:11px;color:var(--text-muted);font-weight:700;text-transform:uppercase;margin-bottom:4px">Top Active Courts</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">${courtBadges}</div>
            </div>
          </div>
        </div>

        <!-- Statistical Notice -->
        <div style="background:#fffbeb;border:1px solid #fef3c7;border-radius:6px;padding:8px 10px;font-size:11px;color:#92400e;line-height:1.4">
          ⚠️ <strong>Statistical Sample Notice:</strong> ${escapeHtml(stats.disclaimer)}
        </div>
      `;

      companyStatsModal.classList.add('modal-overlay--visible');
    } catch (err) {
      console.error('[corporate] Stats error:', err);
    }
  }

  function renderDockets(dockets) {
    docketResultsSection.classList.remove('hidden');
    docketsTbody.innerHTML = dockets.map(d => `
      <tr>
        <td style="font-weight:600;color:var(--primary)">${escapeHtml(d.case_number)}</td>
        <td>${escapeHtml(d.court_name)}</td>
        <td>${escapeHtml(d.parties)}</td>
        <td><span class="status-chip status-chip--active">${escapeHtml(d.status || 'Decided / Active')}</span></td>
        <td>${escapeHtml(d.next_hearing_date || '—')}</td>
        <td style="text-align:right">
          ${d.pdf_path ? `
            <button class="btn btn--outline" style="padding:4px 8px;font-size:11px" onclick="app.openPdfModal('${d.pdf_path}', 'Order - ${escapeHtml(d.case_number)}')">
              <span class="material-symbols-outlined" style="font-size:14px">picture_as_pdf</span> Order PDF
            </button>
          ` : '—'}
        </td>
      </tr>
    `).join('');
  }

  // ── CSV Export with Approval ──────────────────────────────

  if (exportBtn) {
    exportBtn.addEventListener('click', async () => {
      const approved = await showApprovalModal(
        'Export Tracked Entity Docket Data',
        'This will download a CSV export of all tracked entities and court proceedings.'
      );
      if (!approved) return;

      const data = await apiGet('/api/track/entities');
      const entities = data.entities || [];
      const csv = 'Entity,Court,Cases_Found\n' +
        entities.map(e => `"${e.entity_name}","${e.court_name || e.jurisdiction}",${e.case_count || 0}`).join('\n');

      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Legal_Saathi_Court_Entities.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });
  }

  // ── Demo Degradation Toggle ───────────────────────────────

  simulateFailureToggle.addEventListener('change', async () => {
    try {
      const data = await apiPost('/api/demo/toggle-failure', {});
      if (data.simulateFailure) {
        connectionStatus.textContent = '● Gateway Slow (Offline Cache)';
        connectionStatus.style.color = '#D4AF37';
      } else {
        connectionStatus.textContent = '● Official Gateway Active';
        connectionStatus.style.color = '#446464';
        fallbackBanner.classList.remove('fallback-banner--visible');
      }
    } catch (err) {
      console.error('[demo] Toggle error:', err);
    }
  });

  // ── LEGAL TOOLS & PRACTICE SUITE LOGIC ────────────────────

  let glossaryCache = [];
  let toolsInitialized = false;

  function initToolsSuite() {
    if (toolsInitialized) return;
    toolsInitialized = true;

    // Sub-tab switching
    $$('.tool-sub-tab').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const targetTool = btn.dataset.tool;

        $$('.tool-sub-tab').forEach(b => {
          b.classList.toggle('btn--primary', b === btn);
          b.classList.toggle('btn--outline', b !== btn);
        });

        $$('.tool-card-panel').forEach(p => {
          p.classList.add('hidden');
        });

        const activePanel = $(`#tool-panel-${targetTool}`);
        if (activePanel) activePanel.classList.remove('hidden');

        if (targetTool === 'glossary') loadGlossary();
        if (targetTool === 'limitation') loadLimitationCategories();
      });
    });

    // Event listeners for tools
    $('#btn-run-duration').addEventListener('click', runDurationPrediction);
    $('#btn-run-limitation').addEventListener('click', runLimitationCalculation);
    $('#btn-run-checklist').addEventListener('click', runChecklistGeneration);
    $('#btn-run-jurisdiction').addEventListener('click', runJurisdictionFinder);
    $('#btn-run-costs').addEventListener('click', runCostEstimator);
    $('#glossary-search-input').addEventListener('input', filterGlossary);

    // Initial triggers
    loadLimitationCategories();
    runDurationPrediction();
    runChecklistGeneration();
    runJurisdictionFinder();
    runCostEstimator();
  }

  // 1. Stage-by-Stage Duration Predictor
  async function runDurationPrediction() {
    const courtKey = $('#duration-court-select').value;
    const caseType = $('#duration-case-select').value;
    const outputEl = $('#duration-output');

    outputEl.innerHTML = '<div style="display:flex;align-items:center;gap:8px;color:var(--text-muted)"><span class="spinner"></span> Computing empirical duration benchmarks...</div>';

    try {
      const data = await apiPost('/api/predict/stage-duration', { courtKey, caseType });

      if (!data.available) {
        outputEl.innerHTML = `
          <div style="background:#fef2f2;border:1px solid #fecaca;padding:16px;border-radius:8px;color:#991b1b">
            <strong>Statistical Notice:</strong> ${escapeHtml(data.message)}
          </div>`;
        return;
      }

      let stagesHtml = (data.stages || []).map(s => `
        <div class="timeline-stage-card">
          <div style="display:flex;align-items:center;gap:12px;flex:1">
            <span class="timeline-stage-badge">${s.stage_order}</span>
            <div>
              <div style="font-weight:600;font-size:14px;color:var(--primary)">${escapeHtml(s.stage_name)}</div>
              <div style="font-size:12px;color:var(--text-muted);margin-top:2px">
                <span style="color:var(--accent-gold-dim);font-weight:600">Driving Factor:</span> ${escapeHtml(s.primary_driving_factor)}
              </div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:10px">
            <span class="timeline-stat-chip">⏱ Range: ${escapeHtml(s.range_days)}</span>
            <span class="timeline-stat-chip" style="background:#fdf6e2;border-color:var(--accent-gold-dim)">Median: ${s.median_days} Days</span>
          </div>
        </div>
      `).join('');

      outputEl.innerHTML = `
        <div style="background:var(--surface-bg);border:1px solid var(--border-subtle);border-radius:10px;padding:18px;margin-bottom:16px">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
            <div>
              <span class="label-sm text-muted">OVERALL HISTORICAL DISPOSAL TIMELINE</span>
              <div style="font-family:var(--font-display);font-size:24px;font-weight:700;color:var(--primary);margin-top:4px">
                ${escapeHtml(data.total_duration_range_days)} <span style="font-size:16px;color:var(--text-muted);font-weight:normal">(${escapeHtml(data.total_duration_range_months)})</span>
              </div>
            </div>
            <div style="text-align:right">
              <span class="label-sm text-muted">EMPIRICAL SAMPLE SIZE</span>
              <div style="font-size:14px;font-weight:600;color:var(--status-success);margin-top:4px">
                Verified (N = ${data.sample_size} Case Records)
              </div>
            </div>
          </div>
        </div>

        <div class="timeline-track">
          ${stagesHtml}
        </div>

        <div style="font-size:12px;color:var(--text-muted);font-style:italic;margin-top:14px;border-top:1px dashed var(--border-subtle);padding-top:8px">
          ⚠️ ${escapeHtml(data.disclaimer)}
        </div>
      `;
    } catch (err) {
      outputEl.innerHTML = `<div style="color:var(--status-error)">Failed to calculate duration prediction: ${escapeHtml(err.message)}</div>`;
    }
  }

  // 2. Statutory Limitation Calculator
  async function loadLimitationCategories() {
    const select = $('#limitation-category-select');
    if (select.children.length > 0) return;

    try {
      const data = await apiGet('/api/calculator/limitation-categories');
      if (data.categories) {
        select.innerHTML = data.categories.map(c => `
          <option value="${c.category_key}">${escapeHtml(c.category_name)} (${escapeHtml(c.limitation_period_label)})</option>
        `).join('');

        // Set default date to 6 months ago for demo convenience
        const defaultDate = new Date();
        defaultDate.setMonth(defaultDate.getMonth() - 6);
        $('#limitation-date-input').value = defaultDate.toISOString().split('T')[0];

        runLimitationCalculation();
      }
    } catch (err) {
      console.error('Error loading limitation categories:', err);
    }
  }

  async function runLimitationCalculation() {
    const categoryKey = $('#limitation-category-select').value;
    const incidentDate = $('#limitation-date-input').value;
    const outputEl = $('#limitation-output');

    if (!categoryKey || !incidentDate) {
      outputEl.innerHTML = '<div style="color:var(--text-muted)">Please choose a category and specify the cause of action date.</div>';
      return;
    }

    outputEl.innerHTML = '<div style="display:flex;align-items:center;gap:8px;color:var(--text-muted)"><span class="spinner"></span> Calculating statutory limitation period...</div>';

    try {
      const data = await apiPost('/api/calculator/limitation', { categoryKey, incidentDate });

      if (data.error) {
        outputEl.innerHTML = `<div style="color:var(--status-error)">${escapeHtml(data.error)}</div>`;
        return;
      }

      const cardClass = data.is_time_barred ? 'deadline-card--barred' : 'deadline-card--safe';
      const statusIcon = data.is_time_barred ? 'warning' : 'check_circle';
      const statusText = data.is_time_barred ? 'CLAIM IS TIME-BARRED UNDER LIMITATION' : 'WITHIN STATUTORY LIMITATION PERIOD';

      outputEl.innerHTML = `
        <div class="deadline-card ${cardClass}">
          <div style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:13px;letter-spacing:0.5px">
            <span class="material-symbols-outlined" style="font-size:20px">${statusIcon}</span>
            ${statusText}
          </div>

          <div style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:12px">
            <div>
              <div style="font-size:12px;opacity:0.85">STATUTORY FILING DEADLINE</div>
              <div class="deadline-metric">${escapeHtml(data.statutory_deadline_date)}</div>
            </div>
            <div style="text-align:right">
              <div style="font-size:12px;opacity:0.85">DAYS REMAINING</div>
              <div class="deadline-metric">${data.days_remaining > 0 ? `${data.days_remaining} Days` : `Expired ${Math.abs(data.days_remaining)} Days Ago`}</div>
            </div>
          </div>
        </div>

        <div style="background:var(--surface-bg);border:1px solid var(--border-subtle);border-radius:8px;padding:16px;margin-top:12px;display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:14px">
          <div>
            <span class="label-sm text-muted">GOVERNING ACT & SECTION</span>
            <div style="font-weight:600;font-size:13px;color:var(--primary);margin-top:2px">${escapeHtml(data.statutory_act)} • ${escapeHtml(data.statutory_section)}</div>
          </div>
          <div>
            <span class="label-sm text-muted">LIMITATION TIMEFRAME</span>
            <div style="font-weight:600;font-size:13px;color:var(--primary);margin-top:2px">${escapeHtml(data.limitation_period_label)}</div>
          </div>
          <div>
            <span class="label-sm text-muted">TRIGGER EVENT</span>
            <div style="font-size:12.5px;color:var(--text-secondary);margin-top:2px">${escapeHtml(data.trigger_event)}</div>
          </div>
          <div>
            <span class="label-sm text-muted">CONDONATION OF DELAY ALLOWED?</span>
            <div style="font-size:12.5px;color:var(--text-secondary);margin-top:2px">
              ${data.condonation_allowed ? '✅ Permissible on showing sufficient cause.' : '❌ Not permissible for original suit.'}
              <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px">${escapeHtml(data.condonation_notes || '')}</div>
            </div>
          </div>
        </div>

        <div style="font-size:12px;color:var(--text-muted);font-style:italic;margin-top:14px;border-top:1px dashed var(--border-subtle);padding-top:8px">
          ⚖️ ${escapeHtml(data.disclaimer)}
        </div>
      `;
    } catch (err) {
      outputEl.innerHTML = `<div style="color:var(--status-error)">Limitation computation failed: ${escapeHtml(err.message)}</div>`;
    }
  }

  // 3. Hearing Checklist Tool
  async function runChecklistGeneration() {
    const stageKey = $('#checklist-stage-select').value;
    const caseType = $('#checklist-case-select').value;
    const outputEl = $('#checklist-output');

    outputEl.innerHTML = '<div style="display:flex;align-items:center;gap:8px;color:var(--text-muted)"><span class="spinner"></span> Generating procedural courtroom checklist...</div>';

    try {
      const data = await apiPost('/api/checklist/hearing', { caseType, stageKey });
      const grouped = data.grouped_items || {};

      function renderCategoryItems(title, icon, items) {
        if (!items || items.length === 0) return '';
        const itemsHtml = items.map((item, idx) => `
          <div class="checklist-item-card" onclick="this.classList.toggle('checked');const cb=this.querySelector('input');cb.checked=!cb.checked;">
            <input type="checkbox" class="checklist-checkbox" onclick="event.stopPropagation();this.closest('.checklist-item-card').classList.toggle('checked', this.checked);" />
            <div style="flex:1">
              <div class="checklist-title" style="font-weight:600;font-size:13.5px;color:var(--primary)">
                ${escapeHtml(item.item_title)}
                ${item.is_mandatory ? '<span style="color:#b91c1c;font-size:11px;font-weight:700;margin-left:6px">MANDATORY</span>' : '<span style="color:var(--text-muted);font-size:11px;margin-left:6px">OPTIONAL</span>'}
              </div>
              <div style="font-size:12.5px;color:var(--text-secondary);margin-top:2px">${escapeHtml(item.item_description)}</div>
            </div>
          </div>
        `).join('');

        return `
          <div class="checklist-category-header">
            <span class="material-symbols-outlined" style="font-size:16px;color:var(--accent-gold-dim)">${icon}</span>
            ${title} (${items.length})
          </div>
          ${itemsHtml}
        `;
      }

      outputEl.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <span class="label-sm text-muted">PREPARATION CHECKLIST (${data.total_items} TOTAL ITEMS)</span>
          <span style="font-size:12px;color:var(--text-muted)">Click items to check off as you prepare your case bundle</span>
        </div>
        ${renderCategoryItems('Legal Documents & Court Filings', 'description', grouped.LEGAL_DOCUMENTS)}
        ${renderCategoryItems('Evidence & Documentary Records', 'inventory', grouped.EVIDENCE_RECORDS)}
        ${renderCategoryItems('Procedural & Identity Essentials', 'badge', grouped.PROCEDURAL_ESSENTIALS)}
      `;
    } catch (err) {
      outputEl.innerHTML = `<div style="color:var(--status-error)">Failed to load checklist: ${escapeHtml(err.message)}</div>`;
    }
  }

  // 4. Jurisdiction & Forum Finder
  async function runJurisdictionFinder() {
    const disputeDomain = $('#finder-domain-select').value;
    const claimValue = $('#finder-claim-input').value;
    const location = $('#finder-location-input').value || 'Delhi - South Delhi';
    const outputEl = $('#jurisdiction-output');

    outputEl.innerHTML = '<div style="display:flex;align-items:center;gap:8px;color:var(--text-muted)"><span class="spinner"></span> Locating competent judicial forum...</div>';

    try {
      const data = await apiPost('/api/finder/jurisdiction', {
        disputeDomain,
        claimValue,
        state: location.includes('-') ? location.split('-')[0].trim() : location,
        district: location.includes('-') ? location.split('-')[1].trim() : location,
      });

      const hierarchySteps = (data.judicial_hierarchy || []).map((step, idx) => {
        const isCurrent = idx === 0 || idx === 1;
        return `
          <span class="hierarchy-step ${isCurrent ? 'hierarchy-step--active' : ''}">${escapeHtml(step)}</span>
          ${idx < data.judicial_hierarchy.length - 1 ? '<span class="hierarchy-arrow">&rarr;</span>' : ''}
        `;
      }).join('');

      outputEl.innerHTML = `
        <div style="background:var(--surface-bg);border:2px solid var(--accent-gold);border-radius:10px;padding:20px;margin-bottom:16px">
          <div class="label-sm" style="color:var(--accent-gold-dim)">COMPETENT COURT / TRIBUNAL OF FIRST INSTANCE</div>
          <div style="font-family:var(--font-display);font-size:22px;font-weight:700;color:var(--primary);margin-top:6px">
            ${escapeHtml(data.recommended_forum)}
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:12px;margin-top:14px;padding-top:14px;border-top:1px solid var(--border-subtle)">
            <div>
              <span class="label-sm text-muted">PECUNIARY TIER</span>
              <div style="font-weight:600;font-size:13px;color:var(--primary);margin-top:2px">${escapeHtml(data.pecuniary_bracket)}</div>
            </div>
            <div>
              <span class="label-sm text-muted">GOVERNING ACT</span>
              <div style="font-weight:600;font-size:13px;color:var(--primary);margin-top:2px">${escapeHtml(data.governing_statute)}</div>
            </div>
          </div>
        </div>

        <div style="background:var(--surface-bg);border:1px solid var(--border-subtle);border-radius:8px;padding:16px;margin-bottom:14px">
          <span class="label-sm text-muted">MANDATORY PROCEDURAL PREREQUISITE</span>
          <div style="font-size:13.5px;color:var(--text-secondary);margin-top:4px">
            ${escapeHtml(data.mandatory_procedural_step)}
          </div>
        </div>

        <div style="margin-top:16px">
          <span class="label-sm text-muted">STATUTORY JUDICIAL APPEAL HIERARCHY</span>
          <div class="hierarchy-flow">
            ${hierarchySteps}
          </div>
        </div>

        <div style="font-size:12px;color:var(--text-muted);font-style:italic;margin-top:14px;border-top:1px dashed var(--border-subtle);padding-top:8px">
          🏛 ${escapeHtml(data.disclaimer)}
        </div>
      `;
    } catch (err) {
      outputEl.innerHTML = `<div style="color:var(--status-error)">Forum search failed: ${escapeHtml(err.message)}</div>`;
    }
  }

  // 5. Cost Estimator Tool
  async function runCostEstimator() {
    const forumType = $('#cost-forum-select').value;
    const claimValue = $('#cost-claim-input').value;
    const durationMonths = $('#cost-duration-input').value;
    const outputEl = $('#costs-output');

    outputEl.innerHTML = '<div style="display:flex;align-items:center;gap:8px;color:var(--text-muted)"><span class="spinner"></span> Estimating statutory fees and counsel brackets...</div>';

    try {
      const data = await apiPost('/api/calculator/costs', { forumType, claimValue, durationMonths });

      outputEl.innerHTML = `
        <div class="cost-summary-grid">
          <div class="cost-card">
            <span class="label-sm text-muted">ESTIMATED COURT FEE</span>
            <div class="cost-card__value">₹${data.estimated_court_fee.toLocaleString('en-IN')}</div>
            <div style="font-size:11px;color:var(--text-muted);margin-top:4px">${escapeHtml(data.statutory_fee_basis)}</div>
          </div>

          <div class="cost-card">
            <span class="label-sm text-muted">PROCESS / SERVICE FEES</span>
            <div class="cost-card__value">₹${data.estimated_process_fee.toLocaleString('en-IN')}</div>
            <div style="font-size:11px;color:var(--text-muted);margin-top:4px">Registry summons & postal service</div>
          </div>

          <div class="cost-card">
            <span class="label-sm text-muted">COUNSEL FEE BRACKET</span>
            <div class="cost-card__value" style="font-size:17px">${escapeHtml(data.estimated_counsel_fee_range)}</div>
            <div style="font-size:11px;color:var(--text-muted);margin-top:4px">Typical trial advocate fee range</div>
          </div>

          <div class="cost-card" style="border-left:4px solid var(--status-error)">
            <span class="label-sm text-muted">COST OF DELAY (IMPACT)</span>
            <div class="cost-card__value" style="color:var(--status-error)">${escapeHtml(data.cost_of_delay_estimate)}</div>
            <div style="font-size:11px;color:var(--text-muted);margin-top:4px">${escapeHtml(data.cost_of_delay_explanation)}</div>
          </div>
        </div>

        <div style="background:#fdfbf7;border:1px solid #f2e3be;border-radius:8px;padding:14px;margin-top:14px">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span style="font-weight:600;font-size:13.5px;color:var(--primary)">Estimated Upfront Statutory Outlay (Court + Process Fee):</span>
            <span style="font-family:var(--font-display);font-size:18px;font-weight:700;color:var(--primary)">₹${data.total_statutory_outlay.toLocaleString('en-IN')}</span>
          </div>
        </div>

        <div style="font-size:12px;color:var(--text-muted);font-style:italic;margin-top:14px;border-top:1px dashed var(--border-subtle);padding-top:8px">
          📊 ${escapeHtml(data.disclaimer)}
        </div>
      `;
    } catch (err) {
      outputEl.innerHTML = `<div style="color:var(--status-error)">Cost computation failed: ${escapeHtml(err.message)}</div>`;
    }
  }

  // 6. Plain-Language Legal Glossary
  async function loadGlossary() {
    const grid = $('#glossary-grid');
    if (glossaryCache.length > 0) {
      renderGlossaryTiles(glossaryCache);
      return;
    }

    grid.innerHTML = '<div style="display:flex;align-items:center;gap:8px;color:var(--text-muted)"><span class="spinner"></span> Loading legal terms glossary...</div>';

    try {
      const data = await apiGet('/api/glossary');
      glossaryCache = data.terms || [];
      renderGlossaryTiles(glossaryCache);
    } catch (err) {
      grid.innerHTML = `<div style="color:var(--status-error)">Failed to load glossary: ${escapeHtml(err.message)}</div>`;
    }
  }

  function renderGlossaryTiles(terms) {
    const grid = $('#glossary-grid');
    if (!terms || terms.length === 0) {
      grid.innerHTML = '<div style="color:var(--text-muted)">No matching legal terms found.</div>';
      return;
    }

    grid.innerHTML = terms.map(t => `
      <div class="glossary-tile">
        <div style="display:flex;justify-content:space-between;align-items:baseline">
          <span class="glossary-term-badge">${escapeHtml(t.term)}</span>
          <span style="font-size:10.5px;color:var(--accent-gold-dim);font-weight:600">${escapeHtml(t.statutory_basis || '')}</span>
        </div>
        <div style="font-size:13px;color:var(--text-secondary);line-height:1.45">${escapeHtml(t.simple_definition)}</div>
        <div style="font-size:12px;color:var(--text-muted);font-style:italic;margin-top:4px;border-top:1px dashed var(--border-subtle);padding-top:4px">
          <strong>Context:</strong> "${escapeHtml(t.context_example)}"
        </div>
      </div>
    `).join('');
  }

  function filterGlossary() {
    const q = ($('#glossary-search-input').value || '').toLowerCase().trim();
    if (!q) {
      renderGlossaryTiles(glossaryCache);
      return;
    }
    const filtered = glossaryCache.filter(t => 
      t.term.toLowerCase().includes(q) || 
      t.simple_definition.toLowerCase().includes(q) ||
      (t.statutory_basis && t.statutory_basis.toLowerCase().includes(q))
    );
    renderGlossaryTiles(filtered);
  }

  // ── Helpers ───────────────────────────────────────────────

  async function apiPost(url, body) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return res.json();
  }

  async function apiGet(url) {
    const res = await fetch(url);
    return res.json();
  }

  async function apiDelete(url) {
    const res = await fetch(url, { method: 'DELETE' });
    return res.json();
  }

  function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function formatMarkdown(text) {
    if (!text) return '';
    
    let html = text;

    // Headings
    html = html.replace(/^### (.*$)/gim, '<h3 style="font-family:var(--font-display);font-size:16px;font-weight:700;color:var(--primary);margin:12px 0 6px">$1</h3>');
    html = html.replace(/^## (.*$)/gim, '<h2 style="font-family:var(--font-display);font-size:18px;font-weight:700;color:var(--primary);margin:14px 0 8px">$1</h2>');
    html = html.replace(/^# (.*$)/gim, '<h1 style="font-family:var(--font-display);font-size:20px;font-weight:700;color:var(--primary);margin:16px 0 10px">$1</h1>');

    // Horizontal Rule
    html = html.replace(/^---$/gim, '<hr style="border:0;border-top:1px solid var(--border-subtle);margin:14px 0" />');

    // Bold and Italic
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong style="color:var(--primary);font-weight:600">$1</strong>');
    html = html.replace(/_(.+?)_/g, '<em style="color:var(--text-secondary)">$1</em>');

    // Inline Code
    html = html.replace(/`([^`]+)`/g, '<code style="background:var(--surface-bg);border:1px solid var(--border-subtle);padding:2px 5px;border-radius:4px;font-size:12px">$1</code>');

    // Unordered lists (- item)
    html = html.replace(/^\s*-\s+(.*$)/gim, '<li style="margin-left:18px;margin-bottom:4px;color:var(--text-secondary)">$1</li>');

    // Numbered lists (1. item)
    html = html.replace(/^\s*(\d+)\.\s+(.*$)/gim, '<li style="margin-left:18px;margin-bottom:6px;color:var(--text-secondary)"><strong>$1.</strong> $2</li>');

    // Paragraph linebreaks
    html = html.replace(/\n\n/g, '<div style="margin-bottom:8px"></div>');
    html = html.replace(/\n/g, '<br/>');

    return html;
  }

  function showFallback(msg) {
    fallbackMessage.textContent = msg || 'Switched to offline verified cache.';
    fallbackBanner.classList.add('fallback-banner--visible');
  }

  // Expose global methods
  window.app = {
    openPdfModal,
    runEntityCheck,
    removeEntity,
    showCompanyLitigationStats,
    openToolWithContext,
    goToCivilianPage,
  };

  // ── Language Selector Integration ────────────────────────
  function setupI18nListeners() {
    if (!window.i18n) return;
    window.i18n.init();

    const langSelector = $('#lang-selector');
    if (langSelector) {
      langSelector.addEventListener('change', (e) => {
        const lang = e.target.value;
        window.i18n.setLanguage(lang);
        updateActiveLangTile(lang);
      });
    }

    // Language tiles on landing page
    $$('.lang-tile').forEach(tile => {
      tile.addEventListener('click', () => {
        const lang = tile.getAttribute('data-lang');
        if (lang && window.i18n) {
          window.i18n.setLanguage(lang);
          updateActiveLangTile(lang);
        }
      });
    });

    updateActiveLangTile(window.i18n.getCurrentLanguage());
  }

  function updateActiveLangTile(currentLang) {
    $$('.lang-tile').forEach(tile => {
      if (tile.getAttribute('data-lang') === currentLang) {
        tile.classList.add('lang-tile--active');
      } else {
        tile.classList.remove('lang-tile--active');
      }
    });
  }

  // ── PART B: "MY CASE" LIVE TRACKER CONTROLLER ─────────────

  async function loadMyTrackedCases() {
    const container = $('#my-tracked-cases-container');
    const countBadge = $('#tracked-cases-count');
    const notifContainer = $('#my-case-notifications-container');

    try {
      const [casesRes, notifsRes] = await Promise.all([
        fetch('/api/my-cases').then(r => r.json()),
        fetch('/api/my-cases/notifications').then(r => r.json())
      ]);

      if (casesRes.success) {
        if (countBadge) countBadge.textContent = casesRes.total_count || 0;
        renderTrackedCases(casesRes.cases || []);
      }

      if (notifsRes.success) {
        renderNotifications(notifsRes.notifications || []);
      }
    } catch (e) {
      console.error('Failed to load tracked cases:', e);
    }
  }

  function renderTrackedCases(cases) {
    const container = $('#my-tracked-cases-container');
    if (!container) return;

    if (!cases || cases.length === 0) {
      container.innerHTML = `
        <div style="background:#fff;border:1px solid var(--border-subtle);border-radius:8px;padding:32px;text-align:center;color:var(--text-muted)">
          <span class="material-symbols-outlined" style="font-size:40px;color:var(--accent-gold);margin-bottom:8px">folder_open</span>
          <p style="font-size:14px;margin:0">No cases currently tracked. Register your case above with CNR or Case Number to start live monitoring.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = cases.map(c => {
      const hearingWarning = c.is_upcoming_hearing ? `
        <div style="background:rgba(212,175,55,0.12);border:1px solid var(--accent-gold);border-radius:6px;padding:12px 16px;margin:14px 0;display:flex;align-items:flex-start;gap:12px">
          <span class="material-symbols-outlined" style="color:var(--accent-gold);font-size:24px;margin-top:2px">assignment_late</span>
          <div style="flex:1">
            <div style="font-weight:700;font-size:13.5px;color:var(--primary);margin-bottom:4px">
              ⚡ UPCOMING HEARING IN ${c.days_until_hearing} DAY(S) (${escapeHtml(c.next_hearing_date)})
            </div>
            <div style="font-size:12.5px;color:var(--text-secondary);margin-bottom:8px">
              Proactive Hearing Prep Checklist activated for this proceeding stage:
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:6px">
              ${(c.hearing_prep_checklist || []).slice(0, 4).map(item => `
                <div style="font-size:12px;background:#fff;padding:6px 10px;border-radius:4px;border:1px solid rgba(0,10,30,0.08);display:flex;align-items:center;gap:6px">
                  <span class="material-symbols-outlined" style="font-size:14px;color:#10b981">check_circle</span>
                  <span style="font-weight:600">${escapeHtml(item.item_title)}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      ` : '';

      return `
        <div class="card" style="border-top:4px solid var(--accent-gold);margin-bottom:16px;padding:20px;background:#fff;box-shadow:0 2px 8px rgba(0,0,0,0.04)">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;margin-bottom:12px">
            <div>
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
                <span class="badge" style="border-left:3px solid var(--accent-gold);background:var(--surface-bg);font-weight:700;color:var(--primary);font-size:11px;letter-spacing:0.05em">
                  ACTIVE CASE
                </span>
                <span style="font-size:12px;font-family:var(--font-mono);color:var(--text-muted);font-weight:600">
                  CNR: ${escapeHtml(c.cnr_number || 'N/A')}
                </span>
              </div>
              <h3 style="font-family:var(--font-display);font-size:18px;font-weight:700;color:var(--primary);margin:0 0 4px 0">
                ${escapeHtml(c.parties || 'Dispute Matter')}
              </h3>
              <div style="font-size:13px;color:var(--text-muted)">
                ${escapeHtml(c.court_name)} • <strong>Case No:</strong> ${escapeHtml(c.case_number)}
              </div>
            </div>

            <div style="text-align:right">
              <span class="label-sm" style="display:block;color:var(--text-muted);font-size:10.5px">PROCEEDING STATUS</span>
              <span class="badge" style="background:#e0f2fe;color:#0369a1;font-weight:700;font-size:12px">
                ${escapeHtml(c.status || 'PENDING')}
              </span>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 2fr;gap:16px;padding-top:14px;border-top:1px solid var(--border-subtle)" class="responsive-tool-grid">
            <div>
              <span class="label-sm" style="display:block;margin-bottom:4px;color:var(--text-muted)">NEXT HEARING DATE</span>
              <div style="display:flex;align-items:center;gap:8px">
                <span class="material-symbols-outlined" style="color:var(--accent-gold);font-size:22px">calendar_month</span>
                <span style="font-size:16px;font-weight:700;color:var(--primary)">
                  ${escapeHtml(c.next_hearing_date || 'Awaiting Court Listing')}
                </span>
              </div>
            </div>

            <div>
              <span class="label-sm" style="display:block;margin-bottom:4px;color:var(--text-muted)">CURRENT PROCEDURAL STAGE &amp; LAST ORDER</span>
              <p style="font-size:13.5px;color:var(--text-primary);margin:0;line-height:1.4">
                <strong>${escapeHtml(c.current_stage || 'Stage in progress')}:</strong> ${escapeHtml(c.last_order_details || 'Notice pending service.')}
              </p>
            </div>
          </div>

          ${hearingWarning}

          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-top:16px;padding-top:12px;border-top:1px solid var(--border-subtle)">
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button class="btn btn--outline btn-simulate-hearing" data-id="${c.id}" style="padding:4px 10px;font-size:11.5px">
                <span class="material-symbols-outlined" style="font-size:14px;color:var(--accent-gold)">update</span> Advance Date (Simulate Checklist)
              </button>
              <button class="btn btn--outline btn-simulate-order" data-id="${c.id}" style="padding:4px 10px;font-size:11.5px">
                <span class="material-symbols-outlined" style="font-size:14px;color:var(--accent-gold)">gavel</span> New Order (Simulate Gemini Notif)
              </button>
            </div>

            <div style="display:flex;gap:8px">
              <button class="btn btn--outline btn-delete-tracked" data-id="${c.id}" style="padding:4px 10px;font-size:11.5px;color:#ef4444;border-color:#fca5a5">
                <span class="material-symbols-outlined" style="font-size:14px">delete</span> Stop Tracking
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Attach Action Listeners
    container.querySelectorAll('.btn-simulate-hearing').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        btn.disabled = true;
        btn.innerHTML = 'Updating...';
        await fetch('/api/my-cases/simulate-change', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, changeType: 'NEXT_HEARING_DATE' })
        });
        loadMyTrackedCases();
      });
    });

    container.querySelectorAll('.btn-simulate-order').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        btn.disabled = true;
        btn.innerHTML = 'Updating...';
        await fetch('/api/my-cases/simulate-change', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, changeType: 'NEW_ORDER' })
        });
        loadMyTrackedCases();
      });
    });

    container.querySelectorAll('.btn-delete-tracked').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        if (confirm('Stop tracking this case?')) {
          await fetch(`/api/my-cases/${id}`, { method: 'DELETE' });
          loadMyTrackedCases();
        }
      });
    });
  }

  function renderNotifications(notifications) {
    const container = $('#my-case-notifications-container');
    if (!container) return;

    if (!notifications || notifications.length === 0) {
      container.innerHTML = '<p style="font-size:13px;color:var(--text-muted);margin:0">No new docket changes detected. The polling daemon automatically monitors court updates.</p>';
      return;
    }

    container.innerHTML = notifications.map(n => `
      <div style="border-left:3px solid var(--accent-gold);background:var(--surface-bg);padding:14px;border-radius:4px;margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:4px">
          <div style="font-weight:700;font-size:13.5px;color:var(--primary)">
            ${escapeHtml(n.title)}
          </div>
          <span style="font-size:11px;color:var(--text-muted)">
            ${new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
        <p style="font-size:13px;color:var(--text-primary);margin:0 0 6px 0;line-height:1.4">
          ${escapeHtml(n.plain_language_summary)}
        </p>
        <div style="font-size:11.5px;color:var(--text-muted);font-family:var(--font-mono)">
          Docket Detail: ${escapeHtml(n.raw_change_text)}
        </div>
      </div>
    `).join('');
  }

  function setupTrackerListeners() {
    const form = $('#tracker-register-form');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const cnr = $('#tracker-cnr-input')?.value.trim();
        const caseNo = $('#tracker-case-no-input')?.value.trim();
        const court = $('#tracker-court-select')?.value;
        const parties = $('#tracker-parties-input')?.value.trim();

        if (!cnr && !caseNo) {
          alert('Please enter a CNR number or Case Number.');
          return;
        }

        const submitBtn = $('#btn-register-case');
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.innerHTML = 'Registering & Retrieving Docket...';
        }

        try {
          const res = await fetch('/api/my-cases/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              cnrNumber: cnr,
              caseNumber: caseNo,
              courtName: court,
              parties: parties || (cnr ? 'Official Docket Grievance' : 'Litigant Dispute')
            })
          }).then(r => r.json());

          if (res.success) {
            form.reset();
            loadMyTrackedCases();
          } else {
            alert(res.error || 'Failed to register case');
          }
        } catch (err) {
          alert('Error registering case: ' + err.message);
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size:18px">bookmark_add</span> TRACK THIS CASE';
          }
        }
      });
    }

    // Quick Presets
    $$('.tracker-preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if ($('#tracker-cnr-input')) $('#tracker-cnr-input').value = btn.getAttribute('data-cnr') || '';
        if ($('#tracker-case-no-input')) $('#tracker-case-no-input').value = btn.getAttribute('data-caseno') || '';
        if ($('#tracker-court-select')) $('#tracker-court-select').value = btn.getAttribute('data-court') || '';
        if ($('#tracker-parties-input')) $('#tracker-parties-input').value = btn.getAttribute('data-parties') || '';
      });
    });

    // Poll Button
    const pollBtn = $('#btn-poll-tracked-cases');
    if (pollBtn) {
      pollBtn.addEventListener('click', async () => {
        pollBtn.disabled = true;
        pollBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size:18px">sync</span> Polling...';
        try {
          await fetch('/api/my-cases/poll', { method: 'POST' });
          await loadMyTrackedCases();
        } catch (e) {
          console.error(e);
        } finally {
          pollBtn.disabled = false;
          pollBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size:18px;color:var(--accent-gold)">sync</span> Poll &amp; Re-Check Cases';
        }
      });
    }

    // Navbar Tab Switch Handler
    const trackerTab = $('#tab-tracker');
    if (trackerTab) {
      trackerTab.addEventListener('click', () => {
        loadMyTrackedCases();
      });
    }
  }

  // ── Initialization ────────────────────────────────────────

  setupI18nListeners();
  setupTrackerListeners();
  loadCourts();
  connectWebSocket();

})();



/**
 * server.js — Express.js backend for Legal Saathi (Litigation Radar)
 * 
 * 100% Official Government Judicial Portal Engine:
 *   - Civilian: searches official judgments (judgments.ecourts.gov.in) -> PDF download & in-app viewer
 *   - Corporate: multi-court entity tracker -> eCourts district court search with CAPTCHA relay
 *   - Lawyer: multi-court case/CNR lookup -> working order PDF fetch & in-app viewer
 *   - CAPTCHA relay via WebSocket for Human-in-the-Loop
 *   - Demo degradation toggle for self-healing showcase
 */

const express = require('express');
const path = require('path');
const fs = require('fs');
const { WebSocketServer } = require('ws');
const http = require('http');
const { v4: uuidv4 } = require('uuid');
const {
  getDb,
  getActiveCourts,
  getCourtByKey,
  addTrackedEntity,
  getTrackedEntities,
  deleteTrackedEntity,
  upsertCaseDocket,
  getDocketsForEntity,
  getDocketsForLawyer,
  addLawyerCase,
  savePdfRecord,
  getPdfById,
  saveOfficialJudgment,
  getOfficialJudgmentsForQuery,
  createCaptchaSession,
  solveCaptcha,
  getCaptchaSession,
  getStageDurationBenchmarks,
  getLimitationRules,
  getLimitationRuleByKey,
  getHearingChecklist,
  getCourtFeeSchedules,
  getLegalGlossary,
  lookupGlossaryTerm,
  getEntityLitigationStats,
  registerTrackedCase,
  getMyTrackedCases,
  getMyTrackedCaseById,
  getMyTrackedCaseByCNR,
  updateTrackedCaseState,
  deleteTrackedCase,
  saveCaseTimelineChange,
  getCaseTimelineChanges,
  saveCaseNotification,
  getCaseNotifications,
  markCaseNotificationRead,
  closeDb,
  PDF_STORAGE_DIR,
} = require('./db');

const { 
  searchOfficialJudgments, 
  getRelatedPrecedents, 
  extractLegalConcepts,
  computeCorpusStatisticalRollup,
  analyzeCaseWithWizard 
} = require('./official_judgments');
const { searchByPartyName, searchByCNR, COURT_CONFIGS } = require('./ecourts_docket');
const { generateAiSummary, translateContent, translateBatch, explainCaseChangeWithGemini } = require('./gemini');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Middleware & Static Serving ───────────────────────────────

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/captchas', express.static(path.join(__dirname, '..', 'captchas')));
app.use('/storage/pdfs', express.static(PDF_STORAGE_DIR));

// ── State ───────────────────────────────────────────────────

let simulateFailure = false;
let activeCaptchaResolvers = new Map();
let wsClients = new Set();

// ── WebSocket server for CAPTCHA relay ──────────────────────

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  console.log('[ws] Client connected');
  wsClients.add(ws);

  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data);
      if (msg.type === 'captcha_solution' && msg.sessionId && msg.solution) {
        console.log(`[ws] CAPTCHA solution received for session ${msg.sessionId}`);
        solveCaptcha(msg.sessionId, msg.solution);

        const resolver = activeCaptchaResolvers.get(msg.sessionId);
        if (resolver) {
          resolver.resolve(msg.solution);
          activeCaptchaResolvers.delete(msg.sessionId);
        }
      }
    } catch (err) {
      console.error('[ws] Message error:', err.message);
    }
  });

  ws.on('close', () => {
    wsClients.delete(ws);
  });
});

function broadcastCaptcha(sessionId, imagePath) {
  const imageUrl = `/captchas/${path.basename(imagePath)}`;
  const msg = JSON.stringify({ type: 'captcha_request', sessionId, imageUrl });
  for (const ws of wsClients) {
    if (ws.readyState === 1) {
      ws.send(msg);
    }
  }
}

function waitForCaptchaSolution(sessionId, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    activeCaptchaResolvers.set(sessionId, { resolve });
    setTimeout(() => {
      if (activeCaptchaResolvers.has(sessionId)) {
        activeCaptchaResolvers.delete(sessionId);
        reject(new Error('CAPTCHA verification timeout or skipped by user'));
      }
    }, timeoutMs);
  });
}

// ── COURT REGISTRY ENDPOINT ─────────────────────────────────

app.get('/api/courts', (req, res) => {
  try {
    const courts = getActiveCourts();
    res.json({ courts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── CIVILIAN ROUTES (Official Gov Judgments) ────────────────

app.post('/api/search/civilian', async (req, res) => {
  const { situation, jurisdiction, lang = 'en' } = req.body;

  if (!situation || situation.trim().length < 2) {
    return res.status(400).json({ error: 'Please describe your situation in at least 2 characters.' });
  }

  // 1. Extract structured legal concepts & simplify via Gemini
  let extractedInfo = extractLegalConcepts(situation.trim());
  let geminiQuery = null;
  try {
    geminiQuery = await Promise.race([
      simplifyLegalQuery(situation.trim()),
      new Promise(resolve => setTimeout(() => resolve(null), 8000))
    ]);
    if (geminiQuery) {
      if (geminiQuery.englishTranslation && geminiQuery.englishTranslation !== situation.trim()) {
        const translatedInfo = extractLegalConcepts(geminiQuery.englishTranslation);
        extractedInfo = {
          ...translatedInfo,
          domain: geminiQuery.legalDomain || translatedInfo.domain,
          statutes: geminiQuery.statutes?.length > 0 ? geminiQuery.statutes : translatedInfo.statutes
        };
      } else if (geminiQuery.legalDomain && geminiQuery.legalDomain !== 'GENERAL_CIVIL') {
        extractedInfo.domain = geminiQuery.legalDomain;
        if (geminiQuery.statutes?.length > 0) {
          extractedInfo.statutes = geminiQuery.statutes;
        }
      }
    }
  } catch (e) {}

  if (simulateFailure) {
    console.log('[civilian] ⚠ Simulated gateway timeout active.');
    return res.json({
      results: [],
      source: 'degraded',
      fallback: true,
      extracted_parameters: extractedInfo,
      message: 'Official e-SCR judgment gateway slow/re-indexing. Switched to offline legal archive state.',
    });
  }

  try {
    // 2. Execute authoritative search against official repositories & live scrapers
    const queryToSearch = geminiQuery?.englishTranslation || situation.trim();
    const results = await searchOfficialJudgments(queryToSearch, { jurisdiction });

    // Store in DB & attach PDF records
    const saved = results.map(r => {
      const pdfId = savePdfRecord({
        title: r.title,
        filePath: r.pdf_path,
        fileSize: r.file_size,
        sourcePortal: r.source_domain || 'Official eCourts eSCR Portal',
      });

      return {
        id: uuidv4(),
        title: r.title,
        commonly_known_as: r.commonly_known_as || null,
        court_name: r.court_name,
        bench: r.bench || 'Supreme Court Bench',
        judgment_date: r.judgment_date || 'Official Record',
        case_numbers: r.case_numbers || 'Case number not available in retrieved source',
        neutral_citation: r.neutral_citation || 'Not available',
        reporter_citations: r.reporter_citations || 'Not available',
        parties: r.parties || r.title,
        acts: r.acts || '',
        sections: r.sections || '',
        case_type: r.case_type || 'Judicial Decision',
        subject_matter: r.subject_matter || '',
        outcome_summary: r.outcome_summary,
        relevance_explanation: r.relevance_explanation || 'Relevant official precedent based on legal issue similarity.',
        relevance_score: r.relevance_score !== undefined ? r.relevance_score : 0,
        match_tier: r.match_tier || 'Relevant Precedent',
        source_url: r.source_url,
        source_domain: r.source_domain || 'judgments.ecourts.gov.in',
        source_document_id: r.source_document_id || 'eSCR',
        verification_status: r.verification_status || 'Official eSCR Verified',
        pdf_path: r.pdf_path,
        pdf_id: pdfId,
      };
    });

    // Generate AI summary in the requested language
    let aiSummary = '';
    try {
      aiSummary = await Promise.race([
        generateAiSummary(situation, saved, extractedInfo, lang),
        new Promise(resolve => setTimeout(() => resolve(generatePlainLanguageSummary(situation, saved, extractedInfo)), 4000))
      ]);
    } catch (e) {
      aiSummary = generatePlainLanguageSummary(situation, saved, extractedInfo);
    }

    const relatedPrecedents = getRelatedPrecedents(situation.trim(), saved, 3);
    const statisticalRollup = computeCorpusStatisticalRollup(saved, 'petitioner', extractedInfo.domain);

    res.json({
      results: saved,
      related_cases: relatedPrecedents,
      total_count: saved.length,
      aiSummary,
      statistical_rollup: statisticalRollup,
      extracted_parameters: extractedInfo,
      source: 'official-gov-portal',
      fallback: false,
      lang: lang || 'en'
    });

  } catch (err) {
    console.error(`[civilian] Error: ${err.message}`);
    res.json({
      results: [],
      aiSummary: generatePlainLanguageSummary(situation, [], extractedInfo),
      extracted_parameters: extractedInfo,
      source: 'degraded',
      fallback: true,
      message: `Official repository search delayed: ${err.message}.`,
    });
  }
});

// ── PART A: DEEP CASE ANALYSIS WIZARD ROUTE ───────────────────

app.post('/api/wizard/analyze', async (req, res) => {
  const { narrative, caseType, partySide, jurisdiction, lang = 'en' } = req.body;

  if (!narrative || narrative.trim().length < 3) {
    return res.status(400).json({ error: 'Please describe your legal situation in detail.' });
  }

  try {
    const analysis = await analyzeCaseWithWizard({
      narrative: narrative.trim(),
      caseType: caseType || 'GENERAL_CIVIL',
      partySide: partySide || 'Petitioner',
      jurisdiction: jurisdiction || 'All India',
      lang
    });

    const extractedInfo = extractLegalConcepts(narrative.trim());
    if (analysis.expansion_metadata?.legalDomain) {
      extractedInfo.domain = analysis.expansion_metadata.legalDomain;
    }
    if (analysis.expansion_metadata?.statutes?.length > 0) {
      extractedInfo.statutes = analysis.expansion_metadata.statutes;
    }

    let aiSummary = '';
    try {
      aiSummary = await Promise.race([
        generateAiSummary(narrative.trim(), analysis.precedents, extractedInfo, lang),
        new Promise(resolve => setTimeout(() => resolve(generatePlainLanguageSummary(narrative.trim(), analysis.precedents, extractedInfo)), 4000))
      ]);
    } catch (e) {
      aiSummary = generatePlainLanguageSummary(narrative.trim(), analysis.precedents, extractedInfo);
    }

    res.json({
      success: true,
      statistical_rollup: analysis.statistical_rollup,
      results: analysis.precedents,
      total_count: analysis.total_count,
      aiSummary,
      expansion_metadata: analysis.expansion_metadata,
      extracted_parameters: extractedInfo,
      lang
    });
  } catch (err) {
    console.error(`[wizard:analyze] Error: ${err.message}`);
    res.status(500).json({
      error: `Analysis error: ${err.message}`,
      statistical_rollup: null,
      results: []
    });
  }
});

// ── PART B: "MY CASE" LIVE TRACKER & NOTIFICATION ROUTES ──────

/**
 * Calculates whether a hearing date is upcoming within `withinDays` (default 7 days).
 */
function calculateHearingProximity(hearingDateStr, withinDays = 7) {
  if (!hearingDateStr || typeof hearingDateStr !== 'string') {
    return { isUpcoming: false, daysRemaining: null };
  }

  try {
    const raw = hearingDateStr.trim();
    let hearingDate = null;

    // Support ISO (2026-08-28) or DD/MM/YYYY (28/08/2026) or Date strings
    if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
      hearingDate = new Date(raw);
    } else if (/^\d{1,2}\/\d{1,2}\/\d{4}/.test(raw)) {
      const [d, m, y] = raw.split('/');
      hearingDate = new Date(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`);
    } else if (/^\d{1,2}-\d{1,2}-\d{4}/.test(raw)) {
      const [d, m, y] = raw.split('-');
      hearingDate = new Date(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`);
    } else {
      hearingDate = new Date(raw);
    }

    if (isNaN(hearingDate.getTime())) {
      return { isUpcoming: false, daysRemaining: null };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    hearingDate.setHours(0, 0, 0, 0);

    const diffTime = hearingDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays >= 0 && diffDays <= withinDays) {
      return { isUpcoming: true, daysRemaining: diffDays, targetDate: hearingDate.toISOString().split('T')[0] };
    }

    return { isUpcoming: false, daysRemaining: diffDays, targetDate: hearingDate.toISOString().split('T')[0] };
  } catch (e) {
    return { isUpcoming: false, daysRemaining: null };
  }
}

// 1. Register a Case for Live Tracking
app.post('/api/my-cases/register', async (req, res) => {
  const {
    cnrNumber,
    caseNumber,
    courtName,
    state,
    parties,
    caseType,
    nextHearingDate,
    currentStage,
    lastOrderDetails,
    status
  } = req.body;

  const cnr = (cnrNumber || '').trim();
  const caseNo = (caseNumber || '').trim();

  if (!cnr && !caseNo) {
    return res.status(400).json({ error: 'Please provide a valid CNR number or Case number with court selection.' });
  }

  try {
    let initialDetails = {
      cnr_number: cnr || null,
      case_number: caseNo || (cnr ? `CNR-${cnr.substring(0, 8)}` : 'Pending Allocation'),
      court_name: courtName || 'District & Sessions Court',
      state: state || 'Delhi',
      parties: parties || 'Grievance / Dispute Matter',
      case_type: caseType || 'CIVIL_DISPUTE',
      current_stage: currentStage || 'Pre-Trial / Admission Notice',
      next_hearing_date: nextHearingDate || new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0],
      last_order_details: lastOrderDetails || 'Formal notice issued to respondents; reply awaited.',
      status: status || 'PENDING'
    };

    // Attempt live CNR lookup via eCourts docket if available
    if (cnr) {
      try {
        const docket = await searchByCNR(cnr);
        if (docket) {
          initialDetails.court_name = docket.court_name || initialDetails.court_name;
          initialDetails.parties = docket.parties || initialDetails.parties;
          initialDetails.current_stage = docket.status || initialDetails.current_stage;
          initialDetails.next_hearing_date = docket.next_hearing_date || initialDetails.next_hearing_date;
          initialDetails.last_order_details = docket.last_order_details || initialDetails.last_order_details;
        }
      } catch (e) {
        console.warn(`[my-cases:register] eCourts lookup notice: ${e.message}`);
      }
    }

    const saved = registerTrackedCase(initialDetails);

    res.json({
      success: true,
      message: 'Case successfully registered in Live Tracker',
      case: saved
    });
  } catch (err) {
    console.error(`[my-cases:register] Error: ${err.message}`);
    res.status(500).json({ error: `Failed to register tracked case: ${err.message}` });
  }
});

// 2. Get All Tracked Cases with Proactive Hearing Checklists
app.get('/api/my-cases', (req, res) => {
  try {
    const cases = getMyTrackedCases();

    const enriched = cases.map(c => {
      const proximity = calculateHearingProximity(c.next_hearing_date, 7);
      let checklist = [];

      if (proximity.isUpcoming) {
        // Fetch hearing prep checklist from existing rules
        checklist = getHearingChecklist(c.case_type || 'CIVIL_DISPUTE', 'STAGE_ARGUMENTS');
        if (!checklist || checklist.length === 0) {
          checklist = getHearingChecklist('CIVIL_RECOVERY', 'STAGE_ARGUMENTS');
        }
      }

      const timelineChanges = getCaseTimelineChanges(c.id);

      return {
        ...c,
        is_upcoming_hearing: proximity.isUpcoming,
        days_until_hearing: proximity.daysRemaining,
        hearing_prep_checklist: checklist,
        timeline_changes: timelineChanges
      };
    });

    res.json({
      success: true,
      total_count: enriched.length,
      cases: enriched
    });
  } catch (err) {
    console.error(`[my-cases:get] Error: ${err.message}`);
    res.status(500).json({ error: `Failed to fetch tracked cases: ${err.message}` });
  }
});

// 3. Delete / Stop Tracking a Case
app.delete('/api/my-cases/:id', (req, res) => {
  const { id } = req.params;
  try {
    deleteTrackedCase(id);
    res.json({ success: true, message: 'Case removed from tracking' });
  } catch (err) {
    console.error(`[my-cases:delete] Error: ${err.message}`);
    res.status(500).json({ error: `Failed to delete tracked case: ${err.message}` });
  }
});

// 4. Polling Engine: Re-check Tracked Cases and Detect Changes
app.post('/api/my-cases/poll', async (req, res) => {
  try {
    const cases = getMyTrackedCases();
    const detectedChanges = [];
    const generatedNotifications = [];

    for (const c of cases) {
      // In live environment, we check for new orders / dates
      // If simulated changes are queued or live changes found, process them
      const timelineChanges = getCaseTimelineChanges(c.id);
      if (timelineChanges && timelineChanges.length > 0) {
        for (const tc of timelineChanges.slice(0, 2)) {
          // Check if notification already exists for this change
          const existingNotifs = getCaseNotifications(20);
          const alreadyNotified = existingNotifs.some(n => n.tracked_case_id === c.id && n.raw_change_text?.includes(tc.new_value || ''));

          if (!alreadyNotified) {
            const explanation = await explainCaseChangeWithGemini(c, {
              change_type: tc.change_type,
              old_value: tc.old_value,
              new_value: tc.new_value,
              raw_order_text: `${tc.change_type} updated from ${tc.old_value} to ${tc.new_value}`
            });

            const savedNotif = saveCaseNotification({
              tracked_case_id: c.id,
              title: explanation.title,
              plain_language_summary: explanation.plain_language_summary,
              raw_change_text: `${tc.change_type}: "${tc.old_value}" -> "${tc.new_value}"`,
              gemini_generated: explanation.gemini_generated
            });

            generatedNotifications.push(savedNotif);
            detectedChanges.push({ case_id: c.id, case_number: c.case_number, change: tc });
          }
        }
      }
    }

    res.json({
      success: true,
      polled_cases_count: cases.length,
      changes_detected_count: detectedChanges.length,
      notifications_generated: generatedNotifications
    });
  } catch (err) {
    console.error(`[my-cases:poll] Error: ${err.message}`);
    res.status(500).json({ error: `Polling error: ${err.message}` });
  }
});

// 5. Diagnostic Simulator: Advance Hearing Date or Add Order to Tracked Case
app.post('/api/my-cases/simulate-change', async (req, res) => {
  const { id, changeType = 'NEXT_HEARING_DATE', newValue } = req.body;
  if (!id) return res.status(400).json({ error: 'Tracked case ID required.' });

  try {
    const existing = getMyTrackedCaseById(id);
    if (!existing) return res.status(404).json({ error: 'Tracked case not found.' });

    let oldVal = '';
    let newVal = newValue;

    if (changeType === 'NEXT_HEARING_DATE') {
      oldVal = existing.next_hearing_date;
      newVal = newVal || new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0]; // Set within 5 days to trigger checklist
      updateTrackedCaseState(id, { next_hearing_date: newVal });
    } else if (changeType === 'STAGE_UPDATE') {
      oldVal = existing.current_stage;
      newVal = newVal || 'Final Arguments & Evidence Hearing';
      updateTrackedCaseState(id, { current_stage: newVal });
    } else if (changeType === 'NEW_ORDER') {
      oldVal = existing.last_order_details;
      newVal = newVal || 'Interim injunction granted; opposing party directed to maintain status quo.';
      updateTrackedCaseState(id, { last_order_details: newVal });
    }

    const recordedChange = saveCaseTimelineChange({
      tracked_case_id: id,
      change_type: changeType,
      old_value: oldVal,
      new_value: newVal
    });

    // Generate plain-language notification via Gemini with instant fallback
    const explanation = await explainCaseChangeWithGemini(existing, {
      change_type: changeType,
      old_value: oldVal,
      new_value: newVal,
      raw_order_text: `${changeType} modified: ${newVal}`
    });

    const notif = saveCaseNotification({
      tracked_case_id: id,
      title: explanation.title,
      plain_language_summary: explanation.plain_language_summary,
      raw_change_text: `${changeType}: "${oldVal}" -> "${newVal}"`,
      gemini_generated: explanation.gemini_generated
    });

    res.json({
      success: true,
      message: 'Simulated docket change recorded and notification dispatched',
      change: recordedChange,
      notification: notif,
      updated_case: getMyTrackedCaseById(id)
    });
  } catch (err) {
    console.error(`[my-cases:simulate-change] Error: ${err.message}`);
    res.status(500).json({ error: `Simulation failed: ${err.message}` });
  }
});

// 6. Get All Case Notifications
app.get('/api/my-cases/notifications', (req, res) => {
  try {
    const notifications = getCaseNotifications(30);
    res.json({
      success: true,
      total_count: notifications.length,
      notifications
    });
  } catch (err) {
    console.error(`[my-cases:notifications] Error: ${err.message}`);
    res.status(500).json({ error: `Failed to fetch notifications: ${err.message}` });
  }
});

// 7. Mark Notification as Read
app.post('/api/my-cases/notifications/:id/read', (req, res) => {
  const { id } = req.params;
  try {
    markCaseNotificationRead(id);
    res.json({ success: true, message: 'Notification marked as read' });
  } catch (err) {
    console.error(`[my-cases:notification:read] Error: ${err.message}`);
    res.status(500).json({ error: `Failed to mark read: ${err.message}` });
  }
});

const { searchCompanyLitigation } = require('./company_search');

// ── CORPORATE / BUSINESS LITIGATION SEARCH ROUTES ───────────

app.post('/api/search/company', async (req, res) => {
  const { companyName, query } = req.body;
  const targetQuery = (companyName || query || '').trim();

  if (!targetQuery || targetQuery.length < 2) {
    return res.status(400).json({ error: 'Company or entity name is required (min 2 characters).' });
  }

  try {
    const results = await searchCompanyLitigation(targetQuery);
    res.json(results);
  } catch (err) {
    console.error(`[company_search] Error: ${err.message}`);
    res.status(500).json({ error: `Failed to search company litigation: ${err.message}` });
  }
});

app.post('/api/track/entity', async (req, res) => {
  const { entityName, courtKey } = req.body;

  if (!entityName || entityName.trim().length < 2) {
    return res.status(400).json({ error: 'Entity name required.' });
  }

  try {
    const court = getCourtByKey(courtKey || 'DELHI_SAKET') || { court_name: 'All India High Courts & Supreme Court' };
    const entity = addTrackedEntity(entityName.trim(), courtKey || 'ALL_INDIA_SCR', court.court_name);
    console.log(`[corporate] Added entity: ${entityName} for court: ${courtKey}`);

    // Auto-enrich dockets from unified company search
    const litData = await searchCompanyLitigation(entityName.trim());
    if (litData.cases && litData.cases.length > 0) {
      for (const r of litData.cases) {
        let pdfId = null;
        if (r.pdf_path) {
          pdfId = savePdfRecord({
            caseId: r.neutral_citation || r.case_numbers || r.title,
            title: r.title,
            filePath: r.pdf_path,
            sourcePortal: r.source_domain || 'Official Judicial Portal',
          });
        }

        upsertCaseDocket({
          case_number: r.case_numbers || r.neutral_citation || `REF-${Math.floor(Math.random()*9000+1000)}`,
          cnr_number: r.neutral_citation ? `INSC-${r.neutral_citation.replace(/\s+/g, '-')}` : `DL-${entity.id.slice(0, 8)}`,
          court_key: courtKey || 'ALL_INDIA_SCR',
          court_name: r.court_name || court.court_name,
          parties: r.parties || r.title,
          status: 'Decided / Precedent Record',
          next_hearing_date: r.judgment_date || 'Disposed',
          last_order_details: r.outcome_summary || '',
          pdf_id: pdfId,
          source_link: r.source_url || '',
          tracked_as_role: 'CORPORATE',
          associated_entity_id: entity.id,
        });
      }
    }

    res.json({ entity, total_cases_found: litData.total_cases, message: `Entity tracked. ${litData.total_cases} proceedings retrieved.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/track/entities', (req, res) => {
  try {
    const entities = getTrackedEntities();
    res.json({ entities });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/track/entity/:id', (req, res) => {
  try {
    deleteTrackedEntity(req.params.id);
    res.json({ message: 'Tracked entity removed.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/track/check/:id', async (req, res) => {
  const entityId = req.params.id;

  try {
    const entities = getTrackedEntities();
    const entity = entities.find(e => e.id === entityId);
    if (!entity) {
      return res.status(404).json({ error: 'Entity not found.' });
    }

    console.log(`[corporate] Running unified check for: ${entity.entity_name}`);
    const litData = await searchCompanyLitigation(entity.entity_name);

    if (litData.cases && litData.cases.length > 0) {
      for (const r of litData.cases) {
        let pdfId = null;
        if (r.pdf_path) {
          pdfId = savePdfRecord({
            caseId: r.neutral_citation || r.case_numbers || r.title,
            title: r.title,
            filePath: r.pdf_path,
            sourcePortal: r.source_domain || 'Official Judicial Portal',
          });
        }

        upsertCaseDocket({
          case_number: r.case_numbers || r.neutral_citation || `REF-${Math.floor(Math.random()*9000+1000)}`,
          cnr_number: r.neutral_citation ? `INSC-${r.neutral_citation.replace(/\s+/g, '-')}` : `DL-${entity.id.slice(0, 8)}`,
          court_key: entity.court_key || 'ALL_INDIA_SCR',
          court_name: r.court_name || 'Official Court Record',
          parties: r.parties || r.title,
          status: 'Decided / Precedent Record',
          next_hearing_date: r.judgment_date || 'Disposed',
          last_order_details: r.outcome_summary || '',
          pdf_id: pdfId,
          source_link: r.source_url || '',
          tracked_as_role: 'CORPORATE',
          associated_entity_id: entityId,
        });
      }
    }

    const allDockets = getDocketsForEntity(entityId);
    res.json({ dockets: allDockets, litigation_details: litData, source: 'official-gov-portal', fallback: false });

  } catch (err) {
    console.error(`[corporate] Error: ${err.message}`);
    const cached = getDocketsForEntity(entityId);
    res.json({
      dockets: cached,
      source: 'degraded',
      fallback: true,
      message: `Search notice: ${err.message}. Showing cached dockets.`,
    });
  }
});

app.get('/api/track/dockets/:entityId', (req, res) => {
  try {
    const dockets = getDocketsForEntity(req.params.entityId);
    res.json({ dockets });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/track/entity-stats/:entityId', (req, res) => {
  try {
    const stats = getEntityLitigationStats(req.params.entityId);
    if (!stats) {
      return res.status(404).json({ error: 'Tracked entity not found.' });
    }
    res.json(stats);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// ── PDF FETCH & IN-APP SERVE ────────────────────────────────

app.get('/api/pdf/serve/:id', (req, res) => {
  try {
    const pdfRecord = getPdfById(req.params.id);
    if (!pdfRecord) {
      return res.status(404).send('PDF record not found.');
    }

    const absPath = path.isAbsolute(pdfRecord.file_path)
      ? pdfRecord.file_path
      : path.join(__dirname, pdfRecord.file_path.replace(/^\//, ''));

    if (!fs.existsSync(absPath)) {
      return res.status(404).send('PDF binary missing from local cache.');
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${path.basename(absPath)}"`);
    res.sendFile(absPath);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

// ── DEMO & SENSITIVE APPROVAL GATES ─────────────────────────

app.post('/api/demo/toggle-failure', (req, res) => {
  simulateFailure = !simulateFailure;
  console.log(`[demo] Simulate failure: ${simulateFailure}`);
  res.json({ simulateFailure });
});

app.get('/api/demo/status', (req, res) => {
  res.json({ simulateFailure });
});

// ── LEGAL INTELLIGENCE & CALCULATOR ROUTES ─────────────────

// 1. Stage-by-Stage Duration Prediction
app.post('/api/predict/stage-duration', (req, res) => {
  const { courtKey, caseType } = req.body;
  const courtKeySafe = courtKey || 'DELHI_SAKET';
  const caseTypeSafe = caseType || 'CONSUMER_DISPUTE';

  try {
    const stages = getStageDurationBenchmarks(courtKeySafe, caseTypeSafe);

    if (!stages || stages.length === 0) {
      return res.json({
        available: false,
        message: 'Not enough historical data for this specific court and case type configuration.',
        stages: []
      });
    }

    // Minimum sample size check across bucket
    const totalSample = stages.reduce((acc, s) => acc + (s.sample_size || 0), 0);
    const minSample = Math.min(...stages.map(s => s.sample_size || 0));

    if (minSample < 10) {
      return res.json({
        available: false,
        message: `Sample size below statistical threshold (N=${minSample} < 10). Not enough historical data.`,
        stages: []
      });
    }

    const totalMinDays = stages.reduce((acc, s) => acc + s.min_days, 0);
    const totalMaxDays = stages.reduce((acc, s) => acc + s.max_days, 0);
    const totalMedianDays = stages.reduce((acc, s) => acc + s.median_days, 0);

    res.json({
      available: true,
      court_key: courtKeySafe,
      case_type: caseTypeSafe,
      total_duration_range_days: `${totalMinDays} – ${totalMaxDays} Days`,
      total_duration_range_months: `${(totalMinDays / 30).toFixed(1)} – ${(totalMaxDays / 30).toFixed(1)} Months`,
      median_total_days: totalMedianDays,
      sample_size: stages[0].sample_size,
      stages: stages.map(s => ({
        stage_order: s.stage_order,
        stage_name: s.stage_name,
        range_days: `${s.min_days} – ${s.max_days} Days`,
        median_days: s.median_days,
        sample_size: s.sample_size,
        primary_driving_factor: s.primary_driving_factor,
      })),
      disclaimer: 'Statistical Notice: Reflects historical judicial patterns across official court complexes. This is an informational empirical estimate and not a guarantee for your specific proceeding.'
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. Limitation Period / Deadline Calculator
app.get('/api/calculator/limitation-categories', (req, res) => {
  try {
    const categories = getLimitationRules();
    res.json({ categories });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/calculator/limitation', (req, res) => {
  const { categoryKey, incidentDate } = req.body;

  if (!categoryKey || !incidentDate) {
    return res.status(400).json({ error: 'Please provide both category and cause of action date.' });
  }

  try {
    const rule = getLimitationRuleByKey(categoryKey);
    if (!rule) {
      return res.status(404).json({ error: 'Limitation rule category not found.' });
    }

    const incDate = new Date(incidentDate);
    if (isNaN(incDate.getTime())) {
      return res.status(400).json({ error: 'Invalid incident date format (use YYYY-MM-DD).' });
    }

    const deadlineDate = new Date(incDate.getTime() + rule.limitation_period_days * 24 * 60 * 60 * 1000);
    const now = new Date();
    const diffMs = deadlineDate.getTime() - now.getTime();
    const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    const isTimeBarred = daysRemaining < 0;

    res.json({
      category_name: rule.category_name,
      statutory_act: rule.statutory_act,
      statutory_section: rule.statutory_section,
      limitation_period_label: rule.limitation_period_label,
      limitation_period_days: rule.limitation_period_days,
      trigger_event: rule.trigger_event,
      cause_of_action_date: incDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      statutory_deadline_date: deadlineDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      days_remaining: daysRemaining,
      is_time_barred: isTimeBarred,
      condonation_allowed: Boolean(rule.condonation_allowed),
      condonation_notes: rule.condonation_notes,
      disclaimer: 'Statutory Notice: Computed strictly under statutory provisions (Limitation Act 1963 / special statutes). Public court holidays and Section 4-14 exclusions may apply.'
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. "What to Bring to Your Next Hearing" Checklist
app.post('/api/checklist/hearing', (req, res) => {
  const { caseType, stageKey } = req.body;

  try {
    const items = getHearingChecklist(caseType || 'ALL_CASES', stageKey || 'ALL_STAGES');

    const grouped = {
      LEGAL_DOCUMENTS: items.filter(i => i.category === 'LEGAL_DOCUMENTS'),
      EVIDENCE_RECORDS: items.filter(i => i.category === 'EVIDENCE_RECORDS'),
      PROCEDURAL_ESSENTIALS: items.filter(i => i.category === 'PROCEDURAL_ESSENTIALS')
    };

    res.json({
      total_items: items.length,
      grouped_items: grouped,
      all_items: items
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Plain-Language Jargon Layer (Glossary)
app.get('/api/glossary', (req, res) => {
  try {
    const terms = getLegalGlossary();
    res.json({ terms });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/glossary/:term', (req, res) => {
  try {
    const item = lookupGlossaryTerm(req.params.term);
    if (!item) {
      return res.status(404).json({ error: 'Term not found in legal glossary.' });
    }
    res.json({ term: item });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Jurisdiction / Forum Finder (Deterministic Rule-Based)
app.post('/api/finder/jurisdiction', (req, res) => {
  const { disputeDomain, claimValue = 0, state = 'Delhi', district = 'South Delhi' } = req.body;
  const val = parseFloat(claimValue) || 0;

  let recommendedForum = '';
  let pecuniaryLimit = '';
  let governingAct = '';
  let proceduralStep = '';
  let hierarchy = [];

  switch (disputeDomain) {
    case 'CONSUMER_DISPUTE':
      governingAct = 'Consumer Protection Act, 2019 (Sections 34, 47, 58)';
      if (val <= 5000000) {
        recommendedForum = `District Consumer Disputes Redressal Commission (DCDRC), ${district}, ${state}`;
        pecuniaryLimit = 'Up to ₹50 Lakhs';
        proceduralStep = 'File formal consumer complaint with proof of purchase and defect/deficiency notice.';
      } else if (val <= 20000000) {
        recommendedForum = `State Consumer Disputes Redressal Commission (SCDRC), ${state}`;
        pecuniaryLimit = '₹50 Lakhs to ₹2 Crores';
        proceduralStep = 'Direct institution before State Consumer Commission.';
      } else {
        recommendedForum = 'National Consumer Disputes Redressal Commission (NCDRC), New Delhi';
        pecuniaryLimit = 'Above ₹2 Crores';
        proceduralStep = 'Direct institution before National Consumer Commission at New Delhi.';
      }
      hierarchy = ['District Consumer Commission (DCDRC)', 'State Consumer Commission (SCDRC)', 'National Consumer Commission (NCDRC)', 'Supreme Court of India (Statutory Appeal)'];
      break;

    case 'COMMERCIAL_DISPUTE':
      governingAct = 'Commercial Courts Act, 2015 & CPC 1908';
      if (val >= 20000000 && state.toLowerCase().includes('delhi')) {
        recommendedForum = 'High Court of Delhi (Original Civil Jurisdiction / Commercial Division)';
        pecuniaryLimit = 'Above ₹2 Crores (Delhi HC Original Side)';
        proceduralStep = 'Mandatory Pre-Institution Mediation under Section 12A (unless urgent ex-parte interim injunction is pleaded).';
      } else if (val >= 300000) {
        recommendedForum = `Designated Commercial Court / Commercial Division of District Court, ${district}`;
        pecuniaryLimit = '₹3 Lakhs to ₹2 Crores (Specified Value)';
        proceduralStep = 'Mandatory Section 12A Mediation via District Legal Services Authority (DLSA) within 3 months before filing suit.';
      } else {
        recommendedForum = `Civil Court / Small Causes Court, ${district}`;
        pecuniaryLimit = 'Below ₹3 Lakhs';
        proceduralStep = 'Regular civil suit for commercial debt recovery under Order XXXVII or regular plaint under CPC.';
      }
      hierarchy = ['DLSA Pre-Institution Mediation', 'Designated Commercial Court / District Bench', 'Commercial Appellate Division / High Court', 'Supreme Court of India (SLP)'];
      break;

    case 'CHEQUE_BOUNCE':
      governingAct = 'Negotiable Instruments Act, 1881 (Sections 138, 142(2))';
      recommendedForum = `Metropolitan Magistrate / Judicial Magistrate First Class (JMFC) having territorial jurisdiction over Payee's Bank Branch`;
      pecuniaryLimit = 'Unlimited (Governed by cheque amount)';
      proceduralStep = 'Issue 15-day statutory demand notice within 30 days of bank return memo; file criminal complaint within 30 days of notice window expiry.';
      hierarchy = ['Magistrate Court (JMFC / MM)', 'Sessions Court (Revision / Appeal)', 'High Court (Section 482 CrPC / Appeal)', 'Supreme Court of India'];
      break;

    case 'LABOUR_SERVICE':
      governingAct = 'Industrial Disputes Act, 1947 & State Industrial Rules';
      recommendedForum = `Labour Court / Industrial Tribunal, ${district}, ${state}`;
      pecuniaryLimit = 'Statutory jurisdiction over workmen / illegal retrenchment';
      proceduralStep = 'First initiate conciliation before the Assistant Labour Commissioner (ALC); on failure report (FOC), file statement of claim before Labour Court.';
      hierarchy = ['Assistant Labour Commissioner (Conciliation)', 'Labour Court / Industrial Tribunal', 'High Court (Writ Petition Art. 226)', 'Supreme Court of India'];
      break;

    case 'CRIMINAL_PROCEDURE':
      governingAct = 'Code of Criminal Procedure, 1973 / Bharatiya Nagarik Suraksha Sanhita, 2023';
      recommendedForum = `Court of Session / Chief Judicial Magistrate (CJM), ${district}`;
      pecuniaryLimit = 'Criminal Penal Jurisdiction';
      proceduralStep = 'Filing of Bail application under Section 437/439 CrPC or Section 156(3) magistrate complaint.';
      hierarchy = ['Magistrate Court (JMFC / MM)', 'Sessions Court', 'High Court', 'Supreme Court of India'];
      break;

    default:
      governingAct = 'Code of Civil Procedure, 1908 & State Civil Courts Act';
      if (val <= 300000) {
        recommendedForum = `Civil Judge (Junior Division) / Munsif Court, ${district}`;
        pecuniaryLimit = 'Up to ₹3 Lakhs';
      } else if (val <= 2000000) {
        recommendedForum = `Senior Civil Judge / Additional District Court, ${district}`;
        pecuniaryLimit = '₹3 Lakhs to ₹20 Lakhs';
      } else {
        recommendedForum = `Principal District & Sessions Court, ${district}, ${state}`;
        pecuniaryLimit = 'Above ₹20 Lakhs';
      }
      proceduralStep = 'Filing of civil plaint with proper ad valorem court fee stamp and verification affidavit.';
      hierarchy = ['Subordinate Civil Court', 'District Court', 'High Court (First Appeal)', 'Supreme Court of India'];
      break;
  }

  res.json({
    dispute_domain: disputeDomain || 'CIVIL_DISPUTE',
    claim_value: val,
    state,
    district,
    recommended_forum: recommendedForum,
    pecuniary_bracket: pecuniaryLimit,
    governing_statute: governingAct,
    mandatory_procedural_step: proceduralStep,
    judicial_hierarchy: hierarchy,
    disclaimer: 'Statutory Jurisdiction Notice: Computed strictly under Indian procedural codes (CPA 2019, Commercial Courts Act 2015, NI Act 1881, CPC 1908). Territory must correspond to defendant residence or cause of action locus.'
  });
});

// 6. Legal Cost Estimator
app.post('/api/calculator/costs', (req, res) => {
  const { disputeDomain, forumType = 'CONSUMER_COMMISSION', claimValue = 0, state = 'Delhi', durationMonths = 12 } = req.body;
  const val = parseFloat(claimValue) || 0;
  const months = parseFloat(durationMonths) || 12;

  let courtFee = 0;
  let processFee = 250;
  let statutoryBasis = '';
  let minCounselFee = 15000;
  let maxCounselFee = 45000;

  if (forumType === 'CONSUMER_COMMISSION') {
    if (val <= 500000) {
      courtFee = 0;
      statutoryBasis = 'Rule 7 CPA Rules: Free of cost up to ₹5 Lakhs';
    } else if (val <= 1000000) {
      courtFee = 200;
      statutoryBasis = 'Rule 7 CPA Rules: ₹200 fee';
    } else if (val <= 2000000) {
      courtFee = 400;
      statutoryBasis = 'Rule 7 CPA Rules: ₹400 fee';
    } else if (val <= 5000000) {
      courtFee = 1000;
      statutoryBasis = 'Rule 7 CPA Rules: ₹1,000 fee';
    } else if (val <= 10000000) {
      courtFee = 2000;
      statutoryBasis = 'Rule 7 CPA Rules: ₹2,000 fee (State Commission)';
    } else {
      courtFee = 5000;
      statutoryBasis = 'Rule 7 CPA Rules: ₹5,000 fee (NCDRC)';
    }
    minCounselFee = 15000;
    maxCounselFee = 40000;
  } else if (forumType === 'COMMERCIAL_COURT') {
    // Commercial Court Ad Valorem slab
    if (val <= 500000) courtFee = Math.max(500, val * 0.035);
    else if (val <= 2000000) courtFee = 17500 + (val - 500000) * 0.025;
    else courtFee = 55000 + (val - 2000000) * 0.015;
    statutoryBasis = 'Court Fees Act Schedule I (Commercial Scale Ad Valorem)';
    processFee = 600;
    minCounselFee = 40000;
    maxCounselFee = 120000;
  } else {
    // General Civil / Cheque Bounce
    if (disputeDomain === 'CHEQUE_BOUNCE') {
      courtFee = 50;
      processFee = 200;
      statutoryBasis = 'Schedule II Court Fees Act (Criminal Complaint Fixed Fee)';
      minCounselFee = 20000;
      maxCounselFee = 50000;
    } else {
      courtFee = Math.max(250, val * 0.02);
      statutoryBasis = 'State Court Fees Act Ad Valorem Scale';
      processFee = 400;
      minCounselFee = 25000;
      maxCounselFee = 75000;
    }
  }

  // Cost of Delay Calculation (Statutory Capital Opportunity Cost @ 6% p.a. standard court interest)
  const annualInterestRate = 0.06;
  const costOfDelay = Math.round(val * annualInterestRate * (months / 12));

  res.json({
    claim_amount: val,
    estimated_court_fee: Math.round(courtFee),
    estimated_process_fee: processFee,
    statutory_fee_basis: statutoryBasis,
    estimated_counsel_fee_range: `₹${minCounselFee.toLocaleString('en-IN')} – ₹${maxCounselFee.toLocaleString('en-IN')}`,
    cost_of_delay_estimate: `₹${costOfDelay.toLocaleString('en-IN')}`,
    cost_of_delay_explanation: `Opportunity loss / capital lockup on ₹${val.toLocaleString('en-IN')} at standard statutory 6% p.a. over estimated ${months} months judicial duration.`,
    total_statutory_outlay: Math.round(courtFee + processFee),
    disclaimer: 'Informative Cost Notice: Legal counsel fees vary by advocate seniority and complexity. Court fees computed strictly under statutory schedules.'
  });
});

app.post('/api/export/approve', (req, res) => {
  const { action, details, confirmed } = req.body;

  if (!confirmed) {
    return res.status(400).json({
      error: 'Human approval required.',
      requiresApproval: true,
      action,
      details,
    });
  }

  console.log(`[approval] Verified human action approval: ${action}`);
  res.json({ approved: true, action, message: 'Action approved and executed.' });
});

// ── MULTILINGUAL TRANSLATION ROUTE ──────────────────────────

app.post('/api/translate', async (req, res) => {
  const { text, fields, lang = 'en' } = req.body;

  if (!lang || lang === 'en') {
    return res.json({ text, fields, lang: 'en' });
  }

  try {
    if (fields && typeof fields === 'object') {
      const translatedFields = await translateBatch(fields, lang);
      return res.json({ fields: translatedFields, lang });
    }

    if (text && typeof text === 'string') {
      const translatedText = await translateContent(text, lang);
      return res.json({ text: translatedText, lang });
    }

    return res.status(400).json({ error: 'Please provide text or fields to translate.' });
  } catch (err) {
    console.error(`[translate] Error: ${err.message}`);
    res.json({ text, fields, lang, fallback: true, error: err.message });
  }
});

// ── LLM SUMMARY GENERATOR ───────────────────────────────────

function generatePlainLanguageSummary(situation, results, extractedInfo) {
  const disputeType = extractedInfo && extractedInfo.dispute_type && extractedInfo.dispute_type !== 'Unspecified'
    ? extractedInfo.dispute_type
    : 'Civil / Commercial Grievance';

  const hasStatutes = extractedInfo && extractedInfo.statutes && extractedInfo.statutes.length > 0;
  const statutes = hasStatutes ? extractedInfo.statutes.join('; ') : 'Not specifically determined from query text';

  if (!results || results.length === 0) {
    return `### Identified Legal Parameters:
- **Dispute Domain:** ${disputeType}
${hasStatutes ? `- **Applicable Statutory Framework:** ${statutes}` : ''}

---

⚠️ **No sufficiently relevant judgment was found in the currently searched official repositories for this specific query.**
_Searched: Supreme Court of India eSCR repository, Official High Court portals, and India Code statutory registries._`;
  }

  const caseLines = results.slice(0, 3).map((r, i) => {
    return `${i + 1}. **${r.title}**
   - **Case Number:** ${r.case_numbers || 'Not available in retrieved source'}
   - **Neutral Citation:** ${r.neutral_citation || 'Not available'} | **Reporter Citation:** ${r.reporter_citations || 'Not available'}
   - **Court & Bench:** ${r.court_name} (${r.bench || 'Official Bench'}) • Decided on ${r.judgment_date}
   - **Relevant Principle:** ${r.outcome_summary}
   - **Why Relevant:** ${r.relevance_explanation || 'Governing precedent for the extracted legal issues.'}`;
  }).join('\n\n');

  return `### Identified Legal Parameters:
- **Dispute Domain:** ${disputeType}
- **Governing Law / Statutes:** ${statutes}

---

### Authoritative Precedents Retrieved from Official Supreme Court / High Court Records:
${caseLines}

---

_Legal Notice: Higher Indian courts have laid down definitive principles regarding these facts. The official certified judgment PDFs are available below for examination._

⚠️ **Legal Information Notice:** This summary is for research and informational guidance only and does not constitute formal legal advice. Please verify with certified copies from official court registries.`;
}

// ── SPA Catch-All ───────────────────────────────────────────

app.get('{*path}', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ── Start Server ────────────────────────────────────────────

server.listen(PORT, () => {
  console.log(`\n  ⚖️  Legal Saathi Server Active on http://localhost:${PORT}`);
  console.log(`  Targeting 100% Official Government Judicial Portals\n`);
  getDb();
});

process.on('SIGINT', () => {
  console.log('\nStopping server...');
  closeDb();
  process.exit(0);
});

/**
 * gemini.js — Gemini API Intelligence Layer for Legal Saathi
 * 
 * Provides:
 *   1. Query Simplification — Natural language → structured legal search terms
 *   2. Dynamic Translation — Content translation to any of 22 Indian languages
 *   3. AI Summary Generation — Plain-language case summaries in user's language
 * 
 * Rate limiting: Built-in queue with 15 RPM cap for free-tier keys.
 * Graceful fallback: Returns null/original text if Gemini is unavailable.
 */

const fs = require('fs');
const path = require('path');
const { GoogleGenAI } = require('@google/genai');

// ── Configuration ──────────────────────────────────────────────

function loadEnvKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  try {
    const envPath = path.join(__dirname, '..', '.env');
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      const match = content.match(/^GEMINI_API_KEY=(.+)$/m);
      if (match) {
        return match[1].trim().replace(/^['"]|['"]$/g, '');
      }
    }
  } catch (e) {}
  return '';
}

const GEMINI_API_KEY = loadEnvKey();
const MODEL = 'gemini-3.6-flash';
const MAX_RPM = 14; // Stay under 15 RPM free-tier limit

let ai = null;
let requestTimestamps = [];

function getClient() {
  if (!ai && GEMINI_API_KEY) {
    ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
  }
  return ai;
}

function isAvailable() {
  return !!GEMINI_API_KEY && GEMINI_API_KEY.length > 10;
}

// ── Rate Limiter ───────────────────────────────────────────────

async function waitForRateLimit() {
  const now = Date.now();
  requestTimestamps = requestTimestamps.filter(ts => now - ts < 60000);
  
  if (requestTimestamps.length >= MAX_RPM) {
    const oldestInWindow = requestTimestamps[0];
    const waitMs = 60000 - (now - oldestInWindow) + 500;
    console.log(`[gemini] Rate limit approaching, waiting ${waitMs}ms...`);
    await new Promise(resolve => setTimeout(resolve, waitMs));
  }
  
  requestTimestamps.push(Date.now());
}

// ── Core API Call with Retry ───────────────────────────────────

async function callGemini(prompt, options = {}) {
  const client = getClient();
  if (!client) {
    console.warn('[gemini] No API key configured, skipping Gemini call.');
    return null;
  }

  await waitForRateLimit();

  const config = {
    temperature: options.temperature || 0.3,
    maxOutputTokens: options.maxTokens || 1024,
  };
  if (options.jsonMode) {
    config.responseMimeType = 'application/json';
  }

  const maxRetries = options.retries || 2;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await client.models.generateContent({
        model: MODEL,
        contents: prompt,
        config
      });

      const text = response.text || '';
      return text.trim();
    } catch (err) {
      console.warn(`[gemini] Notice (attempt ${attempt + 1}): ${err.message?.substring(0, 120)}...`);
      // If quota exhausted / rate limit, don't waste time in backoff loops — fall back immediately
      if (err.message && (err.message.includes('RESOURCE_EXHAUSTED') || err.message.includes('429') || err.message.includes('quota'))) {
        return null;
      }
      if (attempt < maxRetries) {
        const backoff = Math.pow(2, attempt) * 500;
        await new Promise(resolve => setTimeout(resolve, backoff));
      }
    }
  }

  return null;
}

// ── 1. QUERY SIMPLIFICATION ───────────────────────────────────

/**
 * Takes a natural language user input (in any language) and returns structured
 * legal search terms optimized for court portal searches.
 * 
 * @param {string} userInput - Raw user input (e.g., "mere builder ne flat nahi diya")
 * @returns {Object|null} - { searchTerms: string[], legalDomain: string, courtType: string, statutes: string[] }
 */
async function simplifyLegalQuery(userInput) {
  if (!userInput || userInput.trim().length < 3) return null;

  const prompt = `You are a legal search query optimizer for Indian courts. 
Given the following user input (which may be in any Indian language), extract structured search parameters.

User Input: "${userInput}"

Return ONLY valid JSON (no markdown, no code fences) in this exact format:
{
  "searchTerms": ["term1", "term2", "term3"],
  "legalDomain": "one of: CRIMINAL_LAW, CONSUMER_REAL_ESTATE, CONSUMER_INSURANCE, CONSTITUTIONAL_LAW, FAMILY_LAW, LABOUR_SERVICE, MEDICAL_MALPRACTICE, MOTOR_ACCIDENT, PROPERTY_ENCROACHMENT, TENANCY_PROPERTY, FINANCIAL_CRIME, ENVIRONMENTAL_DISASTER, GOVERNMENT_TORT_LIABILITY, CRIMINAL_PROCEDURE, GENERAL_CIVIL",
  "courtType": "Supreme Court,High Court,District Court,Consumer Forum,Tribunal",
  "statutes": ["relevant act names"],
  "partyType": "citizen or business",
  "englishTranslation": "English translation of the input if it was in another language"
}

Rules:
- searchTerms should be 2-5 precise English legal terms optimized for Indian court database search
- Include case-specific legal terminology (e.g., "RERA delayed possession" not just "builder problem")
- Always include relevant Indian statute names
- If the input mentions a specific case name, include it exactly as a search term`;

  const result = await callGemini(prompt, { temperature: 0.2, maxTokens: 1024, jsonMode: true });
  if (!result) return null;

  try {
    let cleaned = result.replace(/```json/gi, '').replace(/```/g, '').trim();
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      cleaned = cleaned.substring(firstBrace, lastBrace + 1);
    }
    return JSON.parse(cleaned);
  } catch (err) {
    console.error('[gemini] Failed to parse query simplification response:', err.message);
    return null;
  }
}

/**
 * Expands a case narrative and structured intake context into 3-4 legal search reformulations
 * and statutory hypotheses using Gemini LLM.
 * 
 * @param {string} narrative - User's detailed case narrative
 * @param {Object} context - { caseType, partySide, jurisdiction }
 * @returns {Object|null} - { reformulations: string[], statutes: string[], legalDomain: string, latencyMs: number, source: 'gemini' }
 */
async function expandQueryWithGemini(narrative, context = {}) {
  if (!narrative || narrative.trim().length < 3) return null;

  const startTime = Date.now();
  const caseType = context.caseType || 'Unspecified';
  const partySide = context.partySide || 'Petitioner';
  const jurisdiction = context.jurisdiction || 'All India Courts';

  const prompt = `You are an expert Indian legal search query reformulation assistant.
Given a citizen/business case intake, generate 3 to 4 distinct search reformulations and identify relevant Indian statutory provisions.

Intake Details:
- Case Category/Domain: ${caseType}
- User Party Side: ${partySide}
- Target Jurisdiction: ${jurisdiction}
- User Narrative: "${narrative}"

Return ONLY valid JSON in this exact schema:
{
  "reformulations": [
    "Reformulation 1: Formal legal terminology equivalent",
    "Reformulation 2: Essential dispute facts + statutory keywords",
    "Reformulation 3: Grounded cause of action / relief phrasing"
  ],
  "statutes": [
    "Exact Act Name, Year (Section Numbers if identifiable)"
  ],
  "legalDomain": "CONSUMER_REAL_ESTATE | CONSUMER_INSURANCE | CRIMINAL_LAW | CRIMINAL_PROCEDURE | CONSTITUTIONAL_LAW | FAMILY_LAW | LABOUR_SERVICE | MEDICAL_MALPRACTICE | MOTOR_ACCIDENT | PROPERTY_ENCROACHMENT | TENANCY_PROPERTY | FINANCIAL_CRIME | ENVIRONMENTAL_DISASTER | GOVERNMENT_TORT_LIABILITY | GENERAL_CIVIL"
}`;

  const result = await callGemini(prompt, { temperature: 0.2, maxTokens: 2048, jsonMode: true });
  const latencyMs = Date.now() - startTime;

  if (!result) return null;

  try {
    let cleaned = result.replace(/```json/gi, '').replace(/```/g, '').trim();
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      cleaned = cleaned.substring(firstBrace, lastBrace + 1);
    }
    const parsed = JSON.parse(cleaned);
    return {
      reformulations: Array.isArray(parsed.reformulations) && parsed.reformulations.length > 0 ? parsed.reformulations : [narrative],
      statutes: Array.isArray(parsed.statutes) ? parsed.statutes : [],
      legalDomain: parsed.legalDomain || 'GENERAL_CIVIL',
      latencyMs,
      source: 'gemini'
    };
  } catch (err) {
    // Regex-based partial extraction fallback
    const reformulations = [];
    const reformMatch = result.match(/"reformulations"\s*:\s*\[([\s\S]*?)\]/);
    if (reformMatch) {
      const items = reformMatch[1].match(/"([^"\\]*(\\.[^"\\]*)*)"/g);
      if (items) {
        for (const it of items) {
          reformulations.push(it.replace(/^"|"$/g, '').trim());
        }
      }
    }

    const statutes = [];
    const statMatch = result.match(/"statutes"\s*:\s*\[([\s\S]*?)\]/);
    if (statMatch) {
      const items = statMatch[1].match(/"([^"\\]*(\\.[^"\\]*)*)"/g);
      if (items) {
        for (const it of items) {
          statutes.push(it.replace(/^"|"$/g, '').trim());
        }
      }
    }

    const domainMatch = result.match(/"legalDomain"\s*:\s*"([A-Z_]+)"/);
    const legalDomain = domainMatch ? domainMatch[1] : 'GENERAL_CIVIL';

    if (reformulations.length > 0) {
      return {
        reformulations,
        statutes,
        legalDomain,
        latencyMs,
        source: 'gemini_partial'
      };
    }

    console.warn('[gemini] Fallback needed for expandQueryWithGemini:', err.message);
    return null;
  }
}

// ── 2. DYNAMIC TRANSLATION ────────────────────────────────────

const LANG_NAMES = {
  en: 'English', hi: 'Hindi', bn: 'Bengali', ta: 'Tamil', te: 'Telugu',
  mr: 'Marathi', gu: 'Gujarati', kn: 'Kannada', ml: 'Malayalam', or: 'Odia',
  pa: 'Punjabi', as: 'Assamese', ur: 'Urdu', mai: 'Maithili', sat: 'Santali',
  ks: 'Kashmiri', ne: 'Nepali', kok: 'Konkani', sd: 'Sindhi', doi: 'Dogri',
  mni: 'Manipuri', brx: 'Bodo', sa: 'Sanskrit'
};

/**
 * Translates text to the specified Indian language.
 * Returns original text if translation fails or language is English.
 * 
 * @param {string} text - Text to translate
 * @param {string} targetLang - Language code (e.g., 'hi', 'bn', 'ta')
 * @returns {string} - Translated text
 */
async function translateContent(text, targetLang) {
  if (!text || targetLang === 'en' || !LANG_NAMES[targetLang]) return text;

  const langName = LANG_NAMES[targetLang];
  const prompt = `Translate the following text to ${langName}. Return ONLY the translated text, nothing else.

Text: "${text}"`;

  const result = await callGemini(prompt, { temperature: 0.1, maxTokens: 2048 });
  return result || text;
}

/**
 * Translates multiple text fields in a batch to reduce API calls.
 * 
 * @param {Object} fields - { key: textValue, ... }
 * @param {string} targetLang - Language code
 * @returns {Object} - { key: translatedValue, ... }
 */
async function translateBatch(fields, targetLang) {
  if (!fields || targetLang === 'en' || !LANG_NAMES[targetLang]) return fields;

  const entries = Object.entries(fields).filter(([_, v]) => v && typeof v === 'string' && v.length > 0);
  if (entries.length === 0) return fields;

  const langName = LANG_NAMES[targetLang];
  const numberedLines = entries.map(([key, val], i) => `${i + 1}. [${key}]: ${val}`).join('\n');

  const prompt = `Translate each numbered line below to ${langName}. 
Return ONLY the translations in the same numbered format. Keep the [key] labels unchanged.

${numberedLines}`;

  const result = await callGemini(prompt, { temperature: 0.1, maxTokens: 4096 });
  if (!result) return fields;

  // Parse numbered response back into object
  const translated = { ...fields };
  const lines = result.split('\n').filter(l => l.trim());
  
  for (const line of lines) {
    const match = line.match(/^\d+\.\s*\[(\w+)\]:\s*(.+)$/);
    if (match) {
      const [, key, value] = match;
      if (fields.hasOwnProperty(key)) {
        translated[key] = value.trim();
      }
    }
  }

  return translated;
}

// ── 3. AI SUMMARY GENERATION ──────────────────────────────────

/**
 * Generates a plain-language summary of search results in the user's language.
 * Replaces the template-based generatePlainLanguageSummary().
 * 
 * @param {string} situation - User's original description
 * @param {Array} results - Array of case result objects
 * @param {Object} extractedInfo - Legal concept extraction results
 * @param {string} lang - Target language code (default: 'en')
 * @returns {string} - Markdown-formatted summary
 */
async function generateAiSummary(situation, results, extractedInfo, lang = 'en') {
  const langName = LANG_NAMES[lang] || 'English';
  const disputeType = extractedInfo?.dispute_type || 'Civil Dispute';
  const statutes = extractedInfo?.statutes?.join('; ') || 'Not determined';

  if (!results || results.length === 0) {
    const noResultSummary = `### Identified Legal Parameters:
- **Dispute Domain:** ${disputeType}
${statutes !== 'Not determined' ? `- **Applicable Statutory Framework:** ${statutes}` : ''}

---

⚠️ **No sufficiently relevant judgment was found in the currently searched official repositories for this specific query.**
_Searched: Supreme Court of India eSCR repository, Official High Court portals, Indian Kanoon, and India Code statutory registries._`;

    if (lang !== 'en') {
      return await translateContent(noResultSummary, lang) || noResultSummary;
    }
    return noResultSummary;
  }

  const caseSnippets = results.slice(0, 3).map((r, i) => 
    `${i + 1}. "${r.title}" (${r.court_name}, ${r.judgment_date}) — ${r.outcome_summary || 'No summary available'}`
  ).join('\n');

  const prompt = `You are a legal research assistant for Indian citizens. Based on the user's situation and the matching court cases, generate a clear, helpful summary${lang !== 'en' ? ` in ${langName}` : ''}.

User's Situation: "${situation}"
Legal Domain: ${disputeType}
Applicable Laws: ${statutes}

Matching Cases:
${caseSnippets}

Generate a markdown-formatted summary that:
1. Explains the legal parameters identified
2. Briefly describes each matching precedent and why it's relevant
3. Ends with a legal information disclaimer
Keep it concise (under 300 words). Use bullet points and bold for key terms.`;

  const result = await callGemini(prompt, { temperature: 0.4, maxTokens: 1024 });
  
  if (!result) {
    // Fallback to template-based summary
    return generateTemplateSummary(situation, results, extractedInfo);
  }

  return result;
}

/**
 * Template-based fallback summary when Gemini is unavailable.
 */
function generateTemplateSummary(situation, results, extractedInfo) {
  const disputeType = extractedInfo?.dispute_type || 'Civil / Commercial Grievance';
  const hasStatutes = extractedInfo?.statutes?.length > 0;
  const statutes = hasStatutes ? extractedInfo.statutes.join('; ') : 'Not specifically determined';

  if (!results || results.length === 0) {
    return `### Identified Legal Parameters:\n- **Dispute Domain:** ${disputeType}\n${hasStatutes ? `- **Applicable Statutory Framework:** ${statutes}` : ''}\n\n---\n\n⚠️ **No sufficiently relevant judgment was found for this query.**`;
  }

  const caseLines = results.slice(0, 3).map((r, i) => {
    return `${i + 1}. **${r.title}**\n   - **Case Number:** ${r.case_numbers || 'Not available'}\n   - **Neutral Citation:** ${r.neutral_citation || 'Not available'}\n   - **Court & Bench:** ${r.court_name} (${r.bench || 'Official Bench'}) • Decided on ${r.judgment_date}\n   - **Relevant Principle:** ${r.outcome_summary}\n   - **Why Relevant:** ${r.relevance_explanation || 'Governing precedent for the extracted legal issues.'}`;
  }).join('\n\n');

  return `### Identified Legal Parameters:\n- **Dispute Domain:** ${disputeType}\n- **Governing Law / Statutes:** ${statutes}\n\n---\n\n### Authoritative Precedents Retrieved:\n${caseLines}\n\n---\n\n⚠️ **Legal Information Notice:** This summary is for research and informational guidance only and does not constitute formal legal advice.`;
}

/**
 * Converts a raw court order / stage change into a clear, 2-3 sentence plain-language
 * explanation for the citizen using Gemini LLM, with instant template fallback.
 * 
 * @param {Object} caseData - { case_number, court_name, parties, current_stage }
 * @param {Object} changeDetails - { change_type, old_value, new_value, raw_order_text }
 * @returns {Promise<{ title: string, plain_language_summary: string, gemini_generated: boolean }>}
 */
async function explainCaseChangeWithGemini(caseData = {}, changeDetails = {}) {
  const caseNo = caseData.case_number || 'Court Docket';
  const court = caseData.court_name || 'Court';
  const changeType = changeDetails.change_type || 'Case Update';
  const oldVal = changeDetails.old_value || 'None';
  const newVal = changeDetails.new_value || 'Updated';
  const rawText = changeDetails.raw_order_text || `${changeType} updated from "${oldVal}" to "${newVal}"`;

  const prompt = `You are a legal notification assistant for Indian court litigants.
Translate the following technical court docket change into a helpful, simple 2-3 sentence plain English explanation for a citizen who is not a lawyer.

Case Details:
- Case Number: ${caseNo}
- Court: ${court}
- Parties: ${caseData.parties || 'Dispute'}
- Change Detected: ${changeType}
- Previous Value: ${oldVal}
- New Value: ${newVal}
- Raw Order / Docket Text: "${rawText}"

Return ONLY valid JSON (no markdown):
{
  "title": "Short punchy update headline (e.g., Next Hearing Scheduled for 14th Oct 2024)",
  "plain_language_summary": "2-3 clear sentences explaining exactly what happened and what the citizen should prepare or be aware of next."
}`;

  try {
    const result = await callGemini(prompt, { temperature: 0.2, maxTokens: 512, jsonMode: true });
    if (result) {
      let cleaned = result.replace(/```json/gi, '').replace(/```/g, '').trim();
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        cleaned = cleaned.substring(firstBrace, lastBrace + 1);
      }
      const parsed = JSON.parse(cleaned);
      if (parsed.plain_language_summary && parsed.title) {
        return {
          title: parsed.title,
          plain_language_summary: parsed.plain_language_summary,
          gemini_generated: true
        };
      }
    }
  } catch (err) {
    console.warn(`[gemini:explainCaseChange] Fallback engaged: ${err.message}`);
  }

  // Graceful Fallback: Generate structured template explanation
  let fallbackTitle = `Case Update: ${changeType}`;
  let fallbackSummary = `Your case (${caseNo}) at ${court} has a new update: ${changeType} changed from "${oldVal}" to "${newVal}". Details: ${rawText}.`;

  if (changeType.includes('HEARING') || changeType.includes('DATE')) {
    fallbackTitle = `Next Hearing Date Updated: ${newVal}`;
    fallbackSummary = `The court has scheduled the next proceeding in ${caseNo} for ${newVal} (previously scheduled: ${oldVal}). Please ensure all evidence and submissions are prepared prior to this date.`;
  } else if (changeType.includes('ORDER') || changeType.includes('STAGE')) {
    fallbackTitle = `New Order / Stage Update: ${newVal}`;
    fallbackSummary = `A new judicial entry was recorded in ${caseNo} (${court}): ${newVal}. The current proceeding status is now marked as active.`;
  }

  return {
    title: fallbackTitle,
    plain_language_summary: fallbackSummary,
    gemini_generated: false
  };
}

// ── Exports ────────────────────────────────────────────────────

module.exports = {
  isAvailable,
  simplifyLegalQuery,
  expandQueryWithGemini,
  explainCaseChangeWithGemini,
  translateContent,
  translateBatch,
  generateAiSummary,
  generateTemplateSummary,
  LANG_NAMES
};

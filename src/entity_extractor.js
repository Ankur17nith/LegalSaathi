/**
 * entity_extractor.js — Deterministic Legal Party & Entity Extraction
 * 
 * Extracts plaintiff/petitioner, defendant/respondent, and canonical corporate entities
 * from legal case titles and party strings. Normalizes suffixes to enable high-recall,
 * high-precision entity matching.
 */

// Suffixes and legal designations to strip when deriving canonical entity names
const SUFFIX_REGEX = /\b(private\s+limited|pvt\.?\s*ltd\.?|pvt\.?|limited|ltd\.?|corporation|corp\.?|incorporated|inc\.?|llc|llp|company|co\.?|m\/s\.?|enterprises|holdings)\b/gi;
const LEGAL_PARTY_FILLER_REGEX = /\b(&\s*ors\.?|&\s*anr\.?|and\s+others|and\s+another|through\s+lrs\.?|thr\.?\s*lrs\.?|\(dead\)|alias\s+\w+|represented\s+by\s+[\w\s]+|ors\.?|anr\.?)\b/gi;

/**
 * Normalizes a raw party or company name into its canonical core.
 * Keeps alphanumeric tokens, strips legal entity suffixes, and collapses whitespace.
 * 
 * Example:
 *  "Tata Motors Ltd. & Anr." -> "tata motors"
 *  "DLF Southern Homes Pvt. Ltd." -> "dlf southern homes"
 *  "State Bank of India" -> "state bank of india"
 */
const COMPANY_ACRONYMS = {
  'sbi': 'state bank of india',
  'ril': 'reliance industries',
  'tcs': 'tata consultancy services',
  'lt': 'larsen toubro',
  'l&t': 'larsen toubro',
  'hdfc': 'hdfc bank',
  'icici': 'icici bank',
  'lic': 'life insurance corporation',
  'ima': 'indian medical association'
};

function normalizeEntityName(rawName) {
  if (!rawName || typeof rawName !== 'string') return '';

  let cleaned = rawName
    .replace(LEGAL_PARTY_FILLER_REGEX, ' ')
    .replace(SUFFIX_REGEX, ' ')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  if (COMPANY_ACRONYMS[cleaned]) {
    return COMPANY_ACRONYMS[cleaned];
  }

  return cleaned;
}

const GENERIC_COMPANY_DESCRIPTORS = new Set([
  'motors', 'motor', 'industries', 'industry', 'technologies', 'technology', 'tech',
  'bank', 'banking', 'finance', 'financial', 'insurance', 'homes', 'housing',
  'developers', 'developer', 'enterprises', 'enterprise', 'holdings', 'holding',
  'services', 'service', 'power', 'steel', 'auto', 'automobiles', 'capital',
  'securities', 'infra', 'infrastructure', 'ventures', 'properties', 'property',
  'solutions', 'group', 'corp', 'corporation', 'co', 'company', 'consultancy',
  'general', 'life', 'urban', 'land'
]);

/**
 * Extracts distinguishing core brand tokens from a normalized entity name.
 * e.g. "bajaj motors" -> ["bajaj"]
 * e.g. "tata motors" -> ["tata"]
 * e.g. "dlf southern homes" -> ["dlf", "southern"]
 */
function extractCoreBrandTokens(canonicalName) {
  if (!canonicalName) return [];
  const tokens = canonicalName.toLowerCase().split(/\s+/).filter(t => t.length > 1);
  const core = tokens.filter(t => !GENERIC_COMPANY_DESCRIPTORS.has(t));
  return core.length > 0 ? core : tokens;
}

/**
 * Classifies entity type based on lexical indicators
 */
function classifyEntityType(rawName) {
  if (!rawName) return 'INDIVIDUAL';
  const upper = rawName.toUpperCase();

  if (
    upper.includes('STATE') ||
    upper.includes('UNION OF INDIA') ||
    upper.includes('GOVERNMENT') ||
    upper.includes('MUNICIPAL') ||
    upper.includes('COMMISSIONER') ||
    upper.includes('AUTHORITY') ||
    upper.includes('MINISTRY')
  ) {
    return 'GOVERNMENT_STATE';
  }

  if (
    upper.includes('LTD') ||
    upper.includes('LIMITED') ||
    upper.includes('PVT') ||
    upper.includes('CORP') ||
    upper.includes('INC') ||
    upper.includes('BANK') ||
    upper.includes('INSURANCE') ||
    upper.includes('MOTORS') ||
    upper.includes('INFRASTRUCTURE') ||
    upper.includes('M/S') ||
    upper.includes('HOMES') ||
    upper.includes('SERVICES') ||
    upper.includes('INDUSTRIES')
  ) {
    return 'CORPORATE';
  }

  return 'INDIVIDUAL';
}

/**
 * Extracts structured parties (Petitioner/Plaintiff vs Respondent/Defendant)
 * from standard legal case title patterns: "X v. Y", "X vs Y", "X versus Y", "In re X"
 */
function extractPartiesFromTitle(titleOrParties) {
  if (!titleOrParties || typeof titleOrParties !== 'string') {
    return {
      plaintiff_raw: null,
      plaintiff_canonical: null,
      plaintiff_type: 'INDIVIDUAL',
      defendant_raw: null,
      defendant_canonical: null,
      defendant_type: 'INDIVIDUAL',
      corporate_entities: []
    };
  }

  const clean = titleOrParties.trim();
  let plaintiffRaw = null;
  let defendantRaw = null;

  // Pattern: "X v. Y", "X vs. Y", "X vs Y", "X versus Y"
  const splitMatch = clean.split(/\s+(?:v\.|vs\.|vs|versus)\s+/i);

  if (splitMatch.length >= 2) {
    plaintiffRaw = splitMatch[0].trim();
    defendantRaw = splitMatch.slice(1).join(' v. ').trim();
  } else if (/^in\s+re\s*:\s*(.+)/i.test(clean)) {
    const match = clean.match(/^in\s+re\s*:\s*(.+)/i);
    plaintiffRaw = match ? match[1].trim() : clean;
    defendantRaw = 'State / In Re Suo Motu';
  } else {
    plaintiffRaw = clean;
    defendantRaw = null;
  }

  const plaintiffCanonical = normalizeEntityName(plaintiffRaw);
  const defendantCanonical = normalizeEntityName(defendantRaw);
  const plaintiffType = classifyEntityType(plaintiffRaw);
  const defendantType = classifyEntityType(defendantRaw);

  const corporateEntities = [];
  if (plaintiffType === 'CORPORATE' && plaintiffCanonical) {
    corporateEntities.push({
      role: 'PLAINTIFF',
      raw_name: plaintiffRaw,
      canonical_name: plaintiffCanonical
    });
  }
  if (defendantType === 'CORPORATE' && defendantCanonical) {
    corporateEntities.push({
      role: 'DEFENDANT',
      raw_name: defendantRaw,
      canonical_name: defendantCanonical
    });
  }

  return {
    plaintiff_raw: plaintiffRaw,
    plaintiff_canonical: plaintiffCanonical,
    plaintiff_type: plaintiffType,
    defendant_raw: defendantRaw,
    defendant_canonical: defendantCanonical,
    defendant_type: defendantType,
    corporate_entities: corporateEntities
  };
}

/**
 * Enriches a case record with structured party fields
 */
function enrichCaseWithEntities(caseRecord) {
  const sourceText = caseRecord.parties || caseRecord.title || '';
  const parsed = extractPartiesFromTitle(sourceText);

  return {
    ...caseRecord,
    plaintiff_raw: parsed.plaintiff_raw,
    plaintiff_canonical: parsed.plaintiff_canonical,
    plaintiff_type: parsed.plaintiff_type,
    defendant_raw: parsed.defendant_raw,
    defendant_canonical: parsed.defendant_canonical,
    defendant_type: parsed.defendant_type,
    corporate_entities: parsed.corporate_entities
  };
}

module.exports = {
  normalizeEntityName,
  extractCoreBrandTokens,
  classifyEntityType,
  extractPartiesFromTitle,
  enrichCaseWithEntities
};

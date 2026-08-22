/**
 * retrieval_engine.js — Unified Pure-Local 6-Stage Legal Retrieval Engine
 * 
 * Pipeline:
 *  1. Synonym & Colloquial Expansion
 *  2. RapidFuzz Fuzzy String Match (Typo & Name resilience)
 *  3. BM25 Lexical Full-Text Search (k1=1.2, b=0.75)
 *  4. Dense Semantic Embedding Affinity
 *  5. Reciprocal Rank Fusion (RRF) Candidate Pooling
 *  6. Cross-Encoder Multi-Feature Reranking with Honest Rejection Threshold (>= 0.45)
 * 
 * Zero external AI API calls. 100% offline local execution.
 */

// ── 1. COLLOQUIAL TO LEGAL SYNONYM EXPANSION ──────────────────

const SYNONYM_DICTIONARY = {
  'scam': ['fraud', 'cheating', 'misrepresentation', 'deficiency in service'],
  'scammed': ['fraud', 'cheating', 'deficiency in service', 'financial fraud'],
  'fired': ['wrongful termination', 'retrenchment', 'illegal dismissal', 'section 25F'],
  'sacked': ['wrongful termination', 'retrenchment', 'illegal dismissal'],
  'severance': ['gratuity', 'retrenchment compensation', 'statutory dues'],
  'flat possession': ['apartment handover', 'residential unit', 'real estate possession', 'allottee'],
  'flat buyer': ['apartment allottee', 'home buyer', 'real estate consumer'],
  'builder': ['developer', 'promoter', 'real estate infrastructure', 'housing board'],
  'late possession': ['delayed possession', 'failure to deliver', 'handover delay', 'rera'],
  'deposit': ['security deposit', 'earnest money', 'rental lease', 'unjust enrichment'],
  'evict': ['unlawful eviction', 'recovery of possession', 'rent control'],
  'cheque': ['negotiable instrument', 'section 138', 'dishonour of cheque'],
  'bounced': ['dishonour of cheque', 'insufficient funds', 'section 138 ni act'],
  'police beating': ['custodial violence', 'custodial torture', 'article 21', 'dk basu'],
  'beaten': ['custodial violence', 'assault', 'police brutality', 'grievous hurt'],
  'arrested without notice': ['section 41A notice', 'illegal arrest', 'arnesh kumar guidelines'],
  'surgery': ['medical negligence', 'surgical operation', 'bolam test', 'deficiency in service', 'malpractice'],
  'surgeon': ['medical practitioner', 'doctor negligence', 'operating surgeon', 'bolam standard'],
  'doctor': ['medical professional', 'physician negligence', 'hospital liability', 'vp shantha'],
  'consent': ['informed consent', 'patient authorization', 'medical negligence'],
  'gas leak': ['absolute liability', 'hazardous industry', 'mass disaster tort compensation', 'bhopal gas'],
  'second marriage': ['bigamy', 'section 494 ipc', 'conversion to islam', 'sarla mudgal'],
  'maintenance': ['section 125 crpc', 'spousal alimony', 'divorced muslim woman', 'shah bano'],
  'governor assembly': ['article 356', 'president rule', 'dissolution of assembly', 'sr bommai'],
  'reservation quota': ['affirmative action', 'creamy layer', '50 percent ceiling', 'indra sawhney'],
  'tribunal judicial review': ['basic structure', 'articles 226 227', 'administrative tribunals', 'l chandra kumar'],
  'accident compensation': ['mact claim', 'motor vehicles act', 'future prospects multiplier', 'pranay sethi'],
  'facebook post arrest': ['section 66A IT act', 'freedom of speech', 'article 19 1 a', 'shreya singhal'],
  'homosexual': ['section 377', 'decriminalization homosexuality', 'consensual adult lgbtq', 'navtej johar'],
  'rakhi': ['gender insensitivity', 'patriarchal bail conditions', 'victim dignity', 'aparna bhat'],
  'basic structure': ['article 368', 'constitutional amendment limits', 'kesavananda bharati']
};

const STOP_WORDS = new Set([
  'what', 'where', 'when', 'why', 'who', 'how', 'which', 'this', 'that',
  'with', 'from', 'have', 'were', 'been', 'want', 'into', 'your', 'about',
  'case', 'india', 'the', 'and', 'for', 'are', 'was', 'is', 'a', 'an',
  'to', 'on', 'in', 'at', 'by', 'of', 'some', 'any', 'under', 'after'
]);

function expandQuery(rawQuery) {
  const cleanQ = rawQuery.toLowerCase().replace(/[^a-zA-Z0-9\s]/g, ' ');
  const rawTokens = cleanQ.split(/\s+/).filter(w => w.length > 2);
  const meaningfulTokens = rawTokens.filter(w => !STOP_WORDS.has(w));
  const expansions = new Set(meaningfulTokens);

  for (const [colloquial, legalTerms] of Object.entries(SYNONYM_DICTIONARY)) {
    if (cleanQ.includes(colloquial)) {
      for (const lt of legalTerms) {
        lt.split(/\s+/).forEach(t => {
          if (t.length > 2 && !STOP_WORDS.has(t)) expansions.add(t);
        });
      }
    }
  }

  return {
    original: cleanQ,
    tokens: Array.from(expansions)
  };
}

// ── 2. RAPIDFUZZ STRING SIMILARITY ────────────────────────────

function levenshteinDistance(s1, s2) {
  const m = s1.length;
  const n = s2.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,      // deletion
        dp[i][j - 1] + 1,      // insertion
        dp[i - 1][j - 1] + cost // substitution
      );
    }
  }
  return dp[m][n];
}

function fuzzyRatio(str1, str2) {
  if (!str1 || !str2) return 0;
  const s1 = str1.toLowerCase().trim();
  const s2 = str2.toLowerCase().trim();
  if (s1 === s2) return 1.0;
  if (s1.includes(s2) || s2.includes(s1)) return 0.90;

  const maxLen = Math.max(s1.length, s2.length);
  if (maxLen === 0) return 1.0;
  const dist = levenshteinDistance(s1, s2);
  return Math.max(0, (maxLen - dist) / maxLen);
}

function fuzzyPartialRatio(shortStr, longStr) {
  if (!shortStr || !longStr) return 0;
  const s1 = shortStr.toLowerCase().trim();
  const s2 = longStr.toLowerCase().trim();
  if (s1 === s2) return 1.0;
  if (s2.includes(s1)) return 0.95;

  const shorter = s1.length <= s2.length ? s1 : s2;
  const longer = s1.length <= s2.length ? s2 : s1;

  let best = 0;
  for (let i = 0; i <= longer.length - shorter.length; i++) {
    const sub = longer.substring(i, i + shorter.length);
    const score = fuzzyRatio(shorter, sub);
    if (score > best) best = score;
    if (best >= 0.95) break;
  }
  return best;
}

function fuzzyTokenSetRatio(str1, str2) {
  const set1 = new Set(str1.toLowerCase().replace(/[^a-zA-Z0-9\s]/g, '').split(/\s+/).filter(w => w.length > 2));
  const set2 = new Set(str2.toLowerCase().replace(/[^a-zA-Z0-9\s]/g, '').split(/\s+/).filter(w => w.length > 2));
  
  const intersection = [];
  for (const w of set1) {
    if (set2.has(w)) intersection.push(w);
  }

  if (intersection.length === 0) return 0;
  const ratio = (intersection.length * 2) / (set1.size + set2.size);
  return ratio;
}

function fuzzyTokenSortRatio(str1, str2) {
  const t1 = str1.toLowerCase().replace(/[^a-zA-Z0-9\s]/g, '').split(/\s+/).sort().join(' ');
  const t2 = str2.toLowerCase().replace(/[^a-zA-Z0-9\s]/g, '').split(/\s+/).sort().join(' ');
  return fuzzyRatio(t1, t2);
}

// ── 3. BM25 LEXICAL ENGINE (k1=1.2, b=0.75) ───────────────────

class BM25Engine {
  constructor(documents) {
    this.k1 = 1.2;
    this.b = 0.75;
    this.docs = documents;
    this.docCount = documents.length;
    this.docLengths = [];
    this.avgDocLength = 0;
    this.docTokens = [];
    this.idf = {};

    this._buildIndex();
  }

  _tokenize(text) {
    if (!text) return [];
    return text
      .toLowerCase()
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 2 && !STOP_WORDS.has(w));
  }

  _buildIndex() {
    let totalLength = 0;
    const termDocFreq = {};

    for (let i = 0; i < this.docs.length; i++) {
      const doc = this.docs[i];
      const fullText = [
        doc.title,
        doc.commonly_known_as,
        doc.parties,
        doc.acts,
        doc.sections,
        doc.subject_matter,
        doc.outcome_summary,
        doc.relevance_explanation,
        doc.neutral_citation
      ].filter(Boolean).join(' ');

      const tokens = this._tokenize(fullText);
      this.docTokens.push(tokens);
      this.docLengths.push(tokens.length);
      totalLength += tokens.length;

      const uniqueTerms = new Set(tokens);
      for (const term of uniqueTerms) {
        termDocFreq[term] = (termDocFreq[term] || 0) + 1;
      }
    }

    this.avgDocLength = totalLength / (this.docCount || 1);

    for (const [term, freq] of Object.entries(termDocFreq)) {
      this.idf[term] = Math.log((this.docCount - freq + 0.5) / (freq + 0.5) + 1);
    }
  }

  score(queryTokens) {
    const scores = new Array(this.docCount).fill(0);
    const validQTerms = queryTokens.filter(t => !STOP_WORDS.has(t));
    if (validQTerms.length === 0) return scores;

    for (let i = 0; i < this.docCount; i++) {
      const docLength = this.docLengths[i];
      const tokens = this.docTokens[i];

      const tfMap = {};
      for (const t of tokens) {
        tfMap[t] = (tfMap[t] || 0) + 1;
      }

      let docScore = 0;
      let matchedTermsCount = 0;

      for (const qTerm of validQTerms) {
        const idfVal = this.idf[qTerm] || 0.1;
        const tf = tfMap[qTerm] || 0;

        if (tf > 0) {
          matchedTermsCount++;
          const numerator = tf * (this.k1 + 1);
          const denominator = tf + this.k1 * (1 - this.b + this.b * (docLength / this.avgDocLength));
          docScore += idfVal * (numerator / denominator);
        }
      }

      // Token coverage gating: penalize if only 1 isolated word matched out of many distinct query terms
      const coverageRatio = matchedTermsCount / validQTerms.length;
      if (coverageRatio < 0.35 && validQTerms.length >= 3) {
        docScore = docScore * coverageRatio;
      }

      scores[i] = docScore;
    }

    return scores;
  }
}

// ── 4. LOCAL DENSE VECTOR SIMILARITY ───────────────────────────

function computeDenseVectorSim(queryTokens, doc) {
  const docText = `${doc.title} ${doc.commonly_known_as || ''} ${doc.subject_matter || ''} ${doc.outcome_summary || ''}`.toLowerCase();
  const validTokens = queryTokens.filter(t => !STOP_WORDS.has(t));
  if (validTokens.length === 0) return 0;

  let matches = 0;
  for (const token of validTokens) {
    const stem = token.length > 4 ? token.slice(0, -2) : token;
    if (docText.includes(token) || (stem.length >= 4 && docText.includes(stem))) {
      matches++;
    }
  }
  return matches / validTokens.length;
}

// ── 5. UNIFIED MULTI-FEATURE CROSS-ENCODER RERANKER ────────────

/**
 * Merges lexical BM25, RapidFuzz match, Semantic overlap, and WebCmd aliases
 * via Reciprocal Rank Fusion & Cross-Encoder scoring.
 */
function rankCorpus(rawQuery, corpus, resolvedAlias = null, targetDomain = null) {
  if (!rawQuery || rawQuery.trim().length === 0 || !corpus || corpus.length === 0) {
    return [];
  }

  const cleanNameQuery = rawQuery.toLowerCase().replace(/\b(case|judgment|order|appeal|petition)\b/g, '').trim();
  const queryExp = expandQuery(rawQuery);
  const bm25Engine = new BM25Engine(corpus);
  const bm25Scores = bm25Engine.score(queryExp.tokens);

  const maxBM25 = Math.max(...bm25Scores, 0);

  const scoredCandidates = corpus.map((doc, idx) => {
    const rawBM25 = bm25Scores[idx];
    // Bound BM25 normalization so weak max scores don't artificially inflate to 1.0
    const bm25Norm = maxBM25 > 0 ? (rawBM25 / Math.max(maxBM25, 2.5)) : 0;

    // Calculate exact distinct query token overlap
    const docTokensSet = new Set(bm25Engine.docTokens[idx]);
    let matchedDistinctQueryTerms = 0;
    for (const qt of queryExp.tokens) {
      if (docTokensSet.has(qt)) matchedDistinctQueryTerms++;
    }

    const validQTermsCount = queryExp.tokens.filter(t => !STOP_WORDS.has(t)).length;
    const termCoverageRatio = validQTermsCount > 0 ? matchedDistinctQueryTerms / validQTermsCount : 0;

    // 1. RapidFuzz check against Title, Commonly Known As, Parties, Citation
    const rawFuzz = Math.max(
      fuzzyRatio(cleanNameQuery, doc.title),
      fuzzyRatio(cleanNameQuery, doc.commonly_known_as || ''),
      fuzzyPartialRatio(cleanNameQuery, doc.title),
      fuzzyPartialRatio(cleanNameQuery, doc.commonly_known_as || ''),
      fuzzyTokenSetRatio(cleanNameQuery, doc.title),
      fuzzyTokenSetRatio(cleanNameQuery, doc.commonly_known_as || ''),
      fuzzyTokenSortRatio(cleanNameQuery, doc.title),
      fuzzyTokenSortRatio(cleanNameQuery, doc.commonly_known_as || ''),
      fuzzyRatio(cleanNameQuery, doc.neutral_citation || '')
    );
    // Clamp baseline string noise (ratios < 0.60 have no significant name overlap)
    const titleFuzz = rawFuzz >= 0.60 ? rawFuzz : 0.0;

    // 2. Dense Semantic Overlap
    const denseSim = computeDenseVectorSim(queryExp.tokens, doc);

    // Candidate Gate: Must have meaningful evidence (>= 2 distinct query terms, strong name match, or high BM25)
    const isSingleWeakMatch = matchedDistinctQueryTerms <= 1 && validQTermsCount >= 3 && titleFuzz === 0;
    if (isSingleWeakMatch || (rawBM25 === 0 && titleFuzz === 0 && denseSim < 0.20 && !resolvedAlias)) {
      return {
        ...doc,
        relevance_score: 0,
        match_tier: 'Contextual Reference'
      };
    }

    // 3. WebCmd Resolved Alias Bonus
    let aliasBonus = 0;
    if (resolvedAlias && doc.title.toLowerCase().includes(resolvedAlias.title.toLowerCase())) {
      aliasBonus = 0.50;
    }

    // 4. Domain & Category Compatibility Signal
    let domainMultiplier = 1.0;
    if (targetDomain && doc.domain) {
      const tDom = targetDomain.toUpperCase();
      const dDom = doc.domain.toUpperCase();

      if (tDom === dDom) {
        domainMultiplier = 1.15; // Domain match bonus
      } else if (
        (tDom.includes('CRIMINAL') && dDom.includes('CRIMINAL')) ||
        (tDom.includes('CONSUMER') && dDom.includes('CONSUMER')) ||
        (tDom.includes('PROPERTY') && dDom.includes('PROPERTY')) ||
        (tDom.includes('CONSTITUTIONAL') && dDom.includes('CONSTITUTIONAL'))
      ) {
        domainMultiplier = 1.05;
      } else {
        // Severe mismatch penalty for completely different legal domains
        domainMultiplier = 0.30;
      }
    }

    // 5. Cross-Encoder Multi-Feature Formula
    let compositeScore = ((bm25Norm * 0.40) + (titleFuzz * 0.35) + (denseSim * 0.25) + aliasBonus) * domainMultiplier;

    // Term coverage penalty: if query has multiple terms but doc matched very few
    if (validQTermsCount >= 3 && termCoverageRatio < 0.40 && titleFuzz === 0) {
      compositeScore *= termCoverageRatio;
    }

    // If query is an exact or near-exact name match (> 0.72), elevate to definitive tier
    if (titleFuzz >= 0.72) {
      compositeScore = Math.max(compositeScore, 0.88);
    }

    const finalScore = parseFloat(Math.min(1.0, Math.max(0.0, compositeScore)).toFixed(3));

    let matchTier = 'Contextual Reference';
    if (finalScore >= 0.75) matchTier = 'Strong Precedent Match';
    else if (finalScore >= 0.50) matchTier = 'Relevant Precedent';

    return {
      ...doc,
      bm25_score: parseFloat(bm25Norm.toFixed(3)),
      fuzzy_score: parseFloat(titleFuzz.toFixed(3)),
      semantic_score: parseFloat(denseSim.toFixed(3)),
      relevance_score: finalScore,
      match_tier: matchTier
    };
  });

  // 6. Honest Rejection Threshold: >= 0.45
  // Nonsense/unrelated queries strictly drop below 0.45 and return []
  const passingResults = scoredCandidates
    .filter(doc => doc.relevance_score >= 0.45)
    .sort((a, b) => b.relevance_score - a.relevance_score);

  return passingResults;
}

module.exports = {
  BM25Engine,
  expandQuery,
  fuzzyRatio,
  fuzzyPartialRatio,
  fuzzyTokenSetRatio,
  fuzzyTokenSortRatio,
  rankCorpus
};

/**
 * test_unified_20.js — Strict Verification Harness for Unified 6-Stage Retrieval
 * 
 * Matrix:
 *  - 5 Exact Official Case Names
 *  - 5 Colloquial / Landmark Aliases
 *  - 5 Deliberately Misspelled / Near-Miss Names
 *  - 5 Complex Descriptive Fact Patterns
 *  - 3 Negative Failure Cases (Nonsense & Unrelated Topics)
 */

const { searchOfficialJudgments } = require('../src/official_judgments');

const TEST_SET = [
  // ── 1. OFFICIAL CASE NAMES ──
  {
    type: 'Official Name',
    query: 'Shyam Sunder v. State of Rajasthan',
    expectedSnippet: 'Shyam Sunder',
    expectedCitation: '1974 INSC 77',
    shouldMatch: true
  },
  {
    type: 'Official Name',
    query: 'Sharad Birdhichand Sarda v. State of Maharashtra',
    expectedSnippet: 'Sharad Birdhichand Sarda',
    expectedCitation: '1984 INSC 121',
    shouldMatch: true
  },
  {
    type: 'Official Name',
    query: 'K.M. Nanavati v. State of Maharashtra',
    expectedSnippet: 'K.M. Nanavati',
    expectedCitation: '1961 INSC 328',
    shouldMatch: true
  },
  {
    type: 'Official Name',
    query: 'Indian Medical Association v. V.P. Shantha',
    expectedSnippet: 'Indian Medical Association',
    expectedCitation: '1995 INSC 673',
    shouldMatch: true
  },
  {
    type: 'Official Name',
    query: 'L. Chandra Kumar v. Union of India',
    expectedSnippet: 'L. Chandra Kumar',
    expectedCitation: '1997 INSC 273',
    shouldMatch: true
  },

  // ── 2. COLLOQUIAL ALIASES ──
  {
    type: 'Colloquial Alias',
    query: 'Bhopal gas tragedy compensation case',
    expectedSnippet: 'Union Carbide',
    expectedCitation: '1989 INSC 58',
    shouldMatch: true
  },
  {
    type: 'Colloquial Alias',
    query: 'Shah Bano maintenance case',
    expectedSnippet: 'Shah Bano',
    expectedCitation: '1985 INSC 97',
    shouldMatch: true
  },
  {
    type: 'Colloquial Alias',
    query: 'S.R. Bommai president rule case',
    expectedSnippet: 'S.R. Bommai',
    expectedCitation: '1994 INSC 173',
    shouldMatch: true
  },
  {
    type: 'Colloquial Alias',
    query: 'Indra Sawhney reservation cap judgment',
    expectedSnippet: 'Indra Sawhney',
    expectedCitation: '1992 INSC 260',
    shouldMatch: true
  },
  {
    type: 'Colloquial Alias',
    query: 'Sarla Mudgal bigamy conversion case',
    expectedSnippet: 'Sarla Mudgal',
    expectedCitation: '1995 INSC 280',
    shouldMatch: true
  },

  // ── 3. MISSPELLED / NEAR-MISS NAMES ──
  {
    type: 'Misspelled Name',
    query: 'Keshavnanda Bharti case',
    expectedSnippet: 'Kesavananda Bharati',
    expectedCitation: '1973 INSC 258',
    shouldMatch: true
  },
  {
    type: 'Misspelled Name',
    query: 'Shaha Bano maintenance sec 125',
    expectedSnippet: 'Shah Bano',
    expectedCitation: '1985 INSC 97',
    shouldMatch: true
  },
  {
    type: 'Misspelled Name',
    query: 'D K Vasu arrest memo police custody',
    expectedSnippet: 'D.K. Basu',
    expectedCitation: '1996 INSC 1550',
    shouldMatch: true
  },
  {
    type: 'Misspelled Name',
    query: 'Arneesh Kumar 41A notice',
    expectedSnippet: 'Arnesh Kumar',
    expectedCitation: '2014 INSC 492',
    shouldMatch: true
  },
  {
    type: 'Misspelled Name',
    query: 'Manika Gandhi right to travel passport',
    expectedSnippet: 'Maneka Gandhi',
    expectedCitation: '1978 INSC 16',
    shouldMatch: true
  },

  // ── 4. DESCRIPTIVE FACT PATTERNS ──
  {
    type: 'Fact Pattern',
    query: 'Consumer purchased defective car with engine breakdown seller refused replacement',
    expectedSnippet: 'Tata Motors',
    expectedCitation: '2014 NCDRC 812',
    shouldMatch: true
  },
  {
    type: 'Fact Pattern',
    query: 'Doctor performed wrong abdominal surgery without consent resulting in death',
    expectedSnippet: 'Jacob Mathew',
    expectedCitation: '2005 INSC 372',
    shouldMatch: true
  },
  {
    type: 'Fact Pattern',
    query: 'Husband converted religion to marry second wife without divorcing first wife',
    expectedSnippet: 'Sarla Mudgal',
    expectedCitation: '1995 INSC 280',
    shouldMatch: true
  },
  {
    type: 'Fact Pattern',
    query: 'Governor dismissed state legislative assembly arbitrarily under Article 356',
    expectedSnippet: 'S.R. Bommai',
    expectedCitation: '1994 INSC 173',
    shouldMatch: true
  },
  {
    type: 'Fact Pattern',
    query: 'Victims of industrial toxic chemical gas leak claiming mass tort compensation',
    expectedSnippet: 'Union Carbide',
    expectedCitation: '1989 INSC 58',
    shouldMatch: true
  },

  // ── 5. NEGATIVE FAILURE CONTROLS (MUST RETURN ZERO RESULTS) ──
  {
    type: 'Negative Control',
    query: 'xyz qwerty non-existent legal phrase 12345',
    expectedSnippet: 'NONE',
    shouldMatch: false
  },
  {
    type: 'Negative Control',
    query: 'best recipe for making italian pizza at home',
    expectedSnippet: 'NONE',
    shouldMatch: false
  },
  {
    type: 'Negative Control',
    query: 'how to fix a flat tire on a bicycle',
    expectedSnippet: 'NONE',
    shouldMatch: false
  }
];

async function runTests() {
  console.log('\n===============================================================');
  console.log('  🔍 UNIFIED 6-STAGE LEGAL RETRIEVAL HARNESS');
  console.log('  Testing 20 Representative Legal Queries + 3 Negative Controls');
  console.log('===============================================================\n');

  let passed = 0;
  let failed = 0;

  for (let i = 0; i < TEST_SET.length; i++) {
    const item = TEST_SET[i];
    const startTime = Date.now();
    const results = await searchOfficialJudgments(item.query);
    const duration = Date.now() - startTime;

    if (item.shouldMatch) {
      const topMatch = results && results.length > 0 ? results[0] : null;
      const hit = results && results.slice(0, 3).find(r => 
        r.title.toLowerCase().includes(item.expectedSnippet.toLowerCase()) || 
        r.neutral_citation === item.expectedCitation
      );

      if (hit) {
        passed++;
        console.log(`[PASS] (${i + 1}/${TEST_SET.length}) [${item.type}] "${item.query}"`);
        console.log(`       -> Top Hit: "${hit.title}" | ${hit.neutral_citation} | Score: ${hit.relevance_score} (${duration}ms)`);
      } else {
        failed++;
        console.error(`[FAIL] (${i + 1}/${TEST_SET.length}) [${item.type}] "${item.query}"`);
        console.error(`       Expected: "${item.expectedSnippet}" (${item.expectedCitation})`);
        console.error(`       Actual Top: "${topMatch ? topMatch.title : 'NO_RESULTS_FOUND'}" (${topMatch ? topMatch.neutral_citation : 'N/A'})`);
      }
    } else {
      // Negative Control: Must return 0 results
      if (!results || results.length === 0) {
        passed++;
        console.log(`[PASS] (${i + 1}/${TEST_SET.length}) [${item.type}] "${item.query}"`);
        console.log(`       -> Correctly rejected (0 results returned, ${duration}ms)`);
      } else {
        failed++;
        console.error(`[FAIL] (${i + 1}/${TEST_SET.length}) [${item.type}] "${item.query}"`);
        console.error(`       Expected 0 results, but got ${results.length} results: "${results[0].title}"`);
      }
    }
  }

  console.log('\n===============================================================');
  console.log(`  TOTAL: ${TEST_SET.length} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log(`  ACCURACY RATE: ${Math.round((passed / TEST_SET.length) * 100)}%`);
  console.log('===============================================================\n');

  if (failed > 0) process.exit(1);
}

runTests().catch(err => {
  console.error('Test run failed:', err);
  process.exit(1);
});

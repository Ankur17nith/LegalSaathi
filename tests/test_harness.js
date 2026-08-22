/**
 * test_harness.js — Automated Test Suite for Unified 7-Stage Legal Retrieval Engine
 * 
 * Verifies 30 test queries across 5 distinct categories:
 *   A. Exact Official Case Names (5)
 *   B. Colloquial / Informal Case Aliases (5)
 *   C. Misspelled / Near-Miss Case Names (5)
 *   D. Descriptive Fact-Pattern Sentences (10)
 *   E. Unseen Generalization Test Queries (5)
 */

const { searchOfficialJudgments } = require('../src/official_judgments');
const { getDb } = require('../src/db');

const TEST_MATRIX = [
  // ── CATEGORY A: EXACT OFFICIAL CASE NAMES ──
  {
    category: 'Exact Official Name',
    query: 'His Holiness Kesavananda Bharati Sripadagalvaru v. State of Kerala',
    expectedSnippet: 'Kesavananda Bharati',
    expectedCitation: '1973 INSC 258',
  },
  {
    category: 'Exact Official Name',
    query: 'Maneka Gandhi v. Union of India',
    expectedSnippet: 'Maneka Gandhi',
    expectedCitation: '1978 INSC 16',
  },
  {
    category: 'Exact Official Name',
    query: 'Justice K.S. Puttaswamy v. Union of India',
    expectedSnippet: 'Puttaswamy',
    expectedCitation: '2017 INSC 609',
  },
  {
    category: 'Exact Official Name',
    query: 'Bachan Singh v. State of Punjab',
    expectedSnippet: 'Bachan Singh',
    expectedCitation: '1980 INSC 96',
  },
  {
    category: 'Exact Official Name',
    query: 'Pioneer Urban Land & Infrastructure Ltd. v. Govindan Raghavan',
    expectedSnippet: 'Pioneer Urban Land',
    expectedCitation: '2019 INSC 301',
  },

  // ── CATEGORY B: COLLOQUIAL / INFORMAL ALIASES ──
  {
    category: 'Informal Alias',
    query: 'Ranga Billa case',
    expectedSnippet: 'Kuljeet Singh alias Ranga',
    expectedCitation: '1981 INSC 179',
  },
  {
    category: 'Informal Alias',
    query: 'Bilkis Bano remission',
    expectedSnippet: 'Bilkis Yakub Rasool',
    expectedCitation: '2024 INSC 22',
  },
  {
    category: 'Informal Alias',
    query: 'Nirbhaya gang rape case',
    expectedSnippet: 'Mukesh & Anr.',
    expectedCitation: '2017 INSC 442',
  },
  {
    category: 'Informal Alias',
    query: 'Vishaka guidelines workplace harassment',
    expectedSnippet: 'Vishaka',
    expectedCitation: '1997 INSC 665',
  },
  {
    category: 'Informal Alias',
    query: 'Right to privacy Aadhaar judgment',
    expectedSnippet: 'Puttaswamy',
    expectedCitation: '2017 INSC 609',
  },

  // ── CATEGORY C: MISSPELLED / NEAR-MISS QUERIES ──
  {
    category: 'Misspelled Alias',
    query: 'Bilkiss Bano case',
    expectedSnippet: 'Bilkis Yakub Rasool',
    expectedCitation: '2024 INSC 22',
  },
  {
    category: 'Misspelled Alias',
    query: 'Manika Gandhi passport case',
    expectedSnippet: 'Maneka Gandhi',
    expectedCitation: '1978 INSC 16',
  },
  {
    category: 'Misspelled Alias',
    query: 'Keshvananda Bharti basic structure',
    expectedSnippet: 'Kesavananda Bharati',
    expectedCitation: '1973 INSC 258',
  },
  {
    category: 'Misspelled Alias',
    query: 'D K Vasu police arrest guidelines',
    expectedSnippet: 'D.K. Basu',
    expectedCitation: '1996 INSC 1550',
  },
  {
    category: 'Misspelled Alias',
    query: 'Arnesh Kumar 41 A notice guidelines',
    expectedSnippet: 'Arnesh Kumar',
    expectedCitation: '2014 INSC 492',
  },

  // ── CATEGORY D: DESCRIPTIVE FACT PATTERNS ──
  {
    category: 'Descriptive Fact Pattern',
    query: 'Builder delayed flat possession handover by 3 years',
    expectedSnippet: 'Pioneer Urban Land',
    expectedCitation: '2019 INSC 301',
  },
  {
    category: 'Descriptive Fact Pattern',
    query: 'Insurance company rejected mediclaim claim due to delay in informing',
    expectedSnippet: 'Gurshinder Singh',
    expectedCitation: '2020 INSC 96',
  },
  {
    category: 'Descriptive Fact Pattern',
    query: 'Unlawful neighbor land encroachment permanent injunction',
    expectedSnippet: 'Anathula Sudhakar',
    expectedCitation: '2008 INSC 544',
  },
  {
    category: 'Descriptive Fact Pattern',
    query: 'Police arrested without serving 41A notice for 498A complaint',
    expectedSnippet: 'Arnesh Kumar',
    expectedCitation: '2014 INSC 492',
  },
  {
    category: 'Descriptive Fact Pattern',
    query: 'Employer terminated employee without notice pay or severance',
    expectedSnippet: 'State Bank of India v. N. Sundara Money',
    expectedCitation: '1976 INSC 42',
  },
  {
    category: 'Descriptive Fact Pattern',
    query: 'Workplace sexual harassment inquiry ICC procedure guidelines',
    expectedSnippet: 'Aureliano Fernandes',
    expectedCitation: '2023 INSC 530',
  },
  {
    category: 'Descriptive Fact Pattern',
    query: 'Hospital surgeon gross medical negligence criminal liability',
    expectedSnippet: 'Jacob Mathew',
    expectedCitation: '2005 INSC 372',
  },
  {
    category: 'Descriptive Fact Pattern',
    query: 'Police custodial torture and arrest memo requirements',
    expectedSnippet: 'D.K. Basu',
    expectedCitation: '1996 INSC 1550',
  },
  {
    category: 'Descriptive Fact Pattern',
    query: 'Tenant security deposit withheld wrongfully by landlord',
    expectedSnippet: 'H.S. Rikhy',
    expectedCitation: '1961 INSC 330',
  },
  {
    category: 'Descriptive Fact Pattern',
    query: 'Section 138 cheque bounce territorial jurisdiction payee bank',
    expectedSnippet: 'Dashrath Rupsingh Rathod',
    expectedCitation: '2014 INSC 537',
  },

  // ── CATEGORY E: UNSEEN GENERALIZATION TEST QUERIES ──
  {
    category: 'Unseen Generalization',
    query: 'Arrested for posting political criticism on social media Facebook',
    expectedSnippet: 'Shreya Singhal',
    expectedCitation: '2015 INSC 247',
  },
  {
    category: 'Unseen Generalization',
    query: 'Consensual adult homosexual relations penal offence section 377',
    expectedSnippet: 'Navtej Singh Johar',
    expectedCitation: '2018 INSC 790',
  },
  {
    category: 'Unseen Generalization',
    query: 'Mediclaim insurance renewal refused arbitrarily by PSU insurer',
    expectedSnippet: 'Biman Krishna Bose',
    expectedCitation: '2001 INSC 379',
  },
  {
    category: 'Unseen Generalization',
    query: 'Bail granted with condition to tie rakhi to victim',
    expectedSnippet: 'Aparna Bhat',
    expectedCitation: '2021 INSC 192',
  },
  {
    category: 'Unseen Generalization',
    query: 'Delay compensation for apartment flat delivery at 6 percent interest',
    expectedSnippet: 'DLF Southern Homes',
    expectedCitation: '2020 INSC 488',
  }
];

async function runHarness() {
  console.log('\n===============================================================');
  console.log('  ⚖️  LEGAL SAATHI — AUTOMATED RETRIEVAL TEST HARNESS');
  console.log('  Targeting 30 Queries across 5 Comprehensive Legal Categories');
  console.log('===============================================================\n');

  let passed = 0;
  let failed = 0;

  for (let i = 0; i < TEST_MATRIX.length; i++) {
    const test = TEST_MATRIX[i];
    const startTime = Date.now();
    const results = await searchOfficialJudgments(test.query);
    const duration = Date.now() - startTime;

    const topResult = results && results.length > 0 ? results[0] : null;
    const matchFound = results && results.slice(0, 3).find(r => 
      r.title.toLowerCase().includes(test.expectedSnippet.toLowerCase()) || 
      r.neutral_citation === test.expectedCitation
    );

    const isPass = Boolean(matchFound);

    if (isPass) {
      passed++;
      console.log(`[PASS] (${i + 1}/${TEST_MATRIX.length}) [${test.category}] "${test.query}"`);
      console.log(`       -> Matched: "${matchFound.title}" | Citation: ${matchFound.neutral_citation} | Tier: ${matchFound.match_tier} (${duration}ms)`);
    } else {
      failed++;
      console.error(`[FAIL] (${i + 1}/${TEST_MATRIX.length}) [${test.category}] "${test.query}"`);
      console.error(`       Expected in Top 3: "${test.expectedSnippet}" (${test.expectedCitation})`);
      console.error(`       Actual Top Result: "${topResult ? topResult.title : 'NO_RESULTS_FOUND'}" (${topResult ? topResult.neutral_citation : 'N/A'})`);
    }
  }

  console.log('\n===============================================================');
  console.log(`  TOTAL TESTS: ${TEST_MATRIX.length} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log(`  SUCCESS RATE: ${Math.round((passed / TEST_MATRIX.length) * 100)}%`);
  console.log('===============================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runHarness().catch(err => {
  console.error('Test harness crashed:', err);
  process.exit(1);
});

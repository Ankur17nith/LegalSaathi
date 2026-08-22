/**
 * test_company_15.js — Strict Verification Harness for Business/Company Lawsuit Search
 * 
 * Matrix:
 *  - 8 Major Landmark Litigants (Indexed Corpus)
 *  - 4 Suffix & Suffix Normalization Variations
 *  - 3 Live WebCmd Enriched Companies
 *  - 2 Negative Controls (Genuinely Unlitigated / Fictional Entities)
 */

const { searchCompanyLitigation } = require('../src/company_search');

const COMPANY_TEST_SET = [
  // ── 1. MAJOR WELL-KNOWN LITIGANTS (CORPUS) ──
  {
    type: 'Well-Known Litigant',
    company: 'Tata Motors',
    expectedSnippet: 'Tata Motors',
    expectedRole: 'Plaintiff / Petitioner',
    shouldMatch: true
  },
  {
    type: 'Well-Known Litigant',
    company: 'Pioneer Urban Land',
    expectedSnippet: 'Pioneer Urban Land',
    expectedRole: 'Plaintiff / Petitioner',
    shouldMatch: true
  },
  {
    type: 'Well-Known Litigant',
    company: 'DLF',
    expectedSnippet: 'DLF Southern Homes',
    expectedRole: 'Defendant / Respondent',
    shouldMatch: true
  },
  {
    type: 'Well-Known Litigant',
    company: 'Union Carbide',
    expectedSnippet: 'Union Carbide Corporation',
    expectedRole: 'Plaintiff / Petitioner',
    shouldMatch: true
  },
  {
    type: 'Well-Known Litigant',
    company: 'State Bank of India',
    expectedSnippet: 'State Bank of India',
    expectedRole: 'Plaintiff / Petitioner',
    shouldMatch: true
  },
  {
    type: 'Well-Known Litigant',
    company: 'Shriram General Insurance',
    expectedSnippet: 'Shriram General Insurance',
    expectedRole: 'Defendant / Respondent',
    shouldMatch: true
  },
  {
    type: 'Well-Known Litigant',
    company: 'United India Insurance',
    expectedSnippet: 'United India Insurance',
    expectedRole: 'Defendant / Respondent',
    shouldMatch: true
  },
  {
    type: 'Well-Known Litigant',
    company: 'National Insurance',
    expectedSnippet: 'National Insurance',
    expectedRole: 'Plaintiff / Petitioner',
    shouldMatch: true
  },

  // ── 2. SUFFIX & SPELLING VARIATIONS ──
  {
    type: 'Suffix Variation',
    company: 'Tata Motors Limited',
    expectedSnippet: 'Tata Motors',
    expectedRole: 'Plaintiff / Petitioner',
    shouldMatch: true
  },
  {
    type: 'Suffix Variation',
    company: 'DLF Homes Pvt Ltd',
    expectedSnippet: 'DLF Southern Homes',
    expectedRole: 'Defendant / Respondent',
    shouldMatch: true
  },
  {
    type: 'Suffix Variation',
    company: 'SBI',
    expectedSnippet: 'State Bank of India',
    expectedRole: 'Plaintiff / Petitioner',
    shouldMatch: true
  },
  {
    type: 'Suffix Variation',
    company: 'United India Insurance Co Pvt Ltd',
    expectedSnippet: 'United India Insurance',
    expectedRole: 'Defendant / Respondent',
    shouldMatch: true
  },

  // ── 3. WEBCMD LIVE ENRICHMENT ──
  {
    type: 'Live WebCmd Search',
    company: 'Reliance Industries',
    expectedSnippet: 'Reliance Industries',
    expectedRole: 'Plaintiff / Petitioner',
    shouldMatch: true
  },
  {
    type: 'Live WebCmd Search',
    company: 'Infosys',
    expectedSnippet: 'Infosys Technologies',
    expectedRole: 'Defendant / Respondent',
    shouldMatch: true
  },
  {
    type: 'Live WebCmd Search',
    company: 'HDFC Bank',
    expectedSnippet: 'HDFC Bank',
    expectedRole: 'Plaintiff / Petitioner',
    shouldMatch: true
  },

  // ── 4. NEGATIVE CONTROLS (MUST RETURN ZERO RESULTS) ──
  {
    type: 'Negative Control',
    company: 'Zxcvbnm Nonexistent Bakery Pvt Ltd',
    expectedSnippet: 'NONE',
    shouldMatch: false
  },
  {
    type: 'Negative Control',
    company: 'Random Fictional Software 98765 LLC',
    expectedSnippet: 'NONE',
    shouldMatch: false
  }
];

async function runTests() {
  console.log('\n===============================================================');
  console.log('  🏢 COMPANY LITIGATION & LAWSUIT SEARCH TEST HARNESS');
  console.log('  Testing 15 Company Searches + 2 Negative Controls');
  console.log('===============================================================\n');

  let passed = 0;
  let failed = 0;

  for (let i = 0; i < COMPANY_TEST_SET.length; i++) {
    const item = COMPANY_TEST_SET[i];
    const startTime = Date.now();
    const result = await searchCompanyLitigation(item.company);
    const duration = Date.now() - startTime;

    if (item.shouldMatch) {
      const topMatch = result && result.cases && result.cases.length > 0 ? result.cases[0] : null;
      const hit = result && result.cases && result.cases.find(r => 
        r.title.toLowerCase().includes(item.expectedSnippet.toLowerCase()) ||
        (r.parties && r.parties.toLowerCase().includes(item.expectedSnippet.toLowerCase()))
      );

      if (hit) {
        passed++;
        console.log(`[PASS] (${i + 1}/${COMPANY_TEST_SET.length}) [${item.type}] "${item.company}"`);
        console.log(`       -> Top Hit: "${hit.title}" | Role: ${hit.company_role} | Source: ${hit.source_type} (${duration}ms)`);
      } else {
        failed++;
        console.error(`[FAIL] (${i + 1}/${COMPANY_TEST_SET.length}) [${item.type}] "${item.company}"`);
        console.error(`       Expected: "${item.expectedSnippet}"`);
        console.error(`       Actual Top: "${topMatch ? topMatch.title : 'NO_RESULTS_FOUND'}"`);
      }
    } else {
      // Negative Control: Must return 0 results
      if (!result || result.total_cases === 0 || !result.cases || result.cases.length === 0) {
        passed++;
        console.log(`[PASS] (${i + 1}/${COMPANY_TEST_SET.length}) [${item.type}] "${item.company}"`);
        console.log(`       -> Correctly rejected (0 results returned, ${duration}ms)`);
      } else {
        failed++;
        console.error(`[FAIL] (${i + 1}/${COMPANY_TEST_SET.length}) [${item.type}] "${item.company}"`);
        console.error(`       Expected 0 results, but got ${result.total_cases} results: "${result.cases[0].title}"`);
      }
    }
  }

  console.log('\n===============================================================');
  console.log(`  TOTAL: ${COMPANY_TEST_SET.length} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log(`  ACCURACY RATE: ${Math.round((passed / COMPANY_TEST_SET.length) * 100)}%`);
  console.log('===============================================================\n');

  if (failed > 0) process.exit(1);
}

runTests().catch(err => {
  console.error('Test run failed:', err);
  process.exit(1);
});

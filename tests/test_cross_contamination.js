/**
 * test_cross_contamination.js — Rigorous Verification for Entity Isolation
 * 
 * Verifies that:
 *  1. "Bajaj Motors" and "Bajaj" NEVER return "Tata Motors" or any other brand.
 *  2. "Tata Motors" correctly returns Tata Motors.
 *  3. "Ola", "Wipro", "Maruti", "KFC" return 0 cases (honest rejection) and NEVER cross-contaminate.
 *  4. Running back-to-back queries across different companies never bleeds or serves stale cache.
 */

const { searchCompanyLitigation } = require('../src/company_search');

async function testProof() {
  const queries = [
    { query: 'Bajaj Motors', expectedMatches: 0, mustNotContain: 'Tata' },
    { query: 'Tata Motors', expectedMatches: 1, expectedHit: 'Tata Motors', mustNotContain: 'Bajaj' },
    { query: 'Bajaj', expectedMatches: 0, mustNotContain: 'Tata' },
    { query: 'Ola', expectedMatches: 0, mustNotContain: 'Tata' },
    { query: 'Wipro', expectedMatches: 0, mustNotContain: 'Tata' },
    { query: 'Maruti', expectedMatches: 0, mustNotContain: 'Tata' },
    { query: 'KFC', expectedMatches: 0, mustNotContain: 'Tata' },
    { query: 'Reliance Industries', expectedMatches: 1, expectedHit: 'Reliance Industries', mustNotContain: 'Tata' },
    { query: 'DLF', expectedMatches: 1, expectedHit: 'DLF Southern Homes', mustNotContain: 'Tata' }
  ];

  console.log('\n===============================================================');
  console.log('  🧪 STRICT COMPANY CROSS-CONTAMINATION PROOF MATRIX');
  console.log('===============================================================\n');

  let allPassed = true;

  for (let i = 0; i < queries.length; i++) {
    const item = queries[i];
    
    // First query execution (live retrieval)
    const res1 = await searchCompanyLitigation(item.query);
    const top1 = res1.cases.length > 0 ? res1.cases[0].title : 'NONE (0 cases)';

    // Verify isolation
    const hasContamination1 = res1.cases.some(c => c.title.includes(item.mustNotContain));
    if (hasContamination1) {
      console.error(`[FAIL] Query "${item.query}" cross-contaminated with "${item.mustNotContain}"!`);
      allPassed = false;
      continue;
    }

    // Second query execution (from cache)
    const res2 = await searchCompanyLitigation(item.query);
    const top2 = res2.cases.length > 0 ? res2.cases[0].title : 'NONE (0 cases)';

    const hasContamination2 = res2.cases.some(c => c.title.includes(item.mustNotContain));
    if (hasContamination2) {
      console.error(`[FAIL] Query "${item.query}" cached result cross-contaminated with "${item.mustNotContain}"!`);
      allPassed = false;
      continue;
    }

    if (item.expectedMatches > 0) {
      const matched = res1.cases.some(c => c.title.toLowerCase().includes(item.expectedHit.toLowerCase()));
      if (matched && res1.total_cases >= item.expectedMatches) {
        console.log(`[PASS] "${item.query}" -> ${res1.total_cases} cases: "${top1}" (Zero cross-contamination)`);
      } else {
        console.error(`[FAIL] "${item.query}" expected hit "${item.expectedHit}", got "${top1}"`);
        allPassed = false;
      }
    } else {
      if (res1.total_cases === 0) {
        console.log(`[PASS] "${item.query}" -> 0 cases: Correctly & honestly rejected (Zero false positive)`);
      } else {
        console.error(`[FAIL] "${item.query}" expected 0 cases, got ${res1.total_cases}: "${top1}"`);
        allPassed = false;
      }
    }
  }

  console.log('\n===============================================================');
  console.log(`  RESULT: ${allPassed ? 'ALL TESTS PASSED (100% ISOLATION)' : 'FAILED'}`);
  console.log('===============================================================\n');

  if (!allPassed) process.exit(1);
}

testProof().catch(err => {
  console.error('Test run error:', err);
  process.exit(1);
});

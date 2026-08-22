/**
 * test_recommendations.js — Verification for Related / Recommended Precedents Engine
 */

const { searchOfficialJudgments, getRelatedPrecedents } = require('../src/official_judgments');
const { searchCompanyLitigation } = require('../src/company_search');

async function testRecommendations() {
  console.log('\n===============================================================');
  console.log('  💡 RELATED / RECOMMENDED PRECEDENTS ENGINE TEST');
  console.log('===============================================================\n');

  let allPassed = true;

  // 1. Citizen Query: Real Estate Delayed Possession
  console.log('--- TEST 1: Citizen Real Estate Search ---');
  const q1 = 'builder delayed flat possession by 3 years homebuyer compensation';
  const res1 = await searchOfficialJudgments(q1);
  const rel1 = getRelatedPrecedents(q1, res1, 3);
  console.log(`Query: "${q1}"`);
  console.log(`Primary Hit (${res1.length}): "${res1[0]?.title}"`);
  console.log(`Related Precedents (${rel1.length}):`);
  rel1.forEach((r, i) => console.log(`   [${i+1}] "${r.title}" | Reason: ${r.similarity_reason}`));
  if (res1.length > 0 && rel1.length > 0 && rel1.every(r => r.title !== res1[0].title)) {
    console.log('[PASS] Test 1: Genuine adjacent precedents returned without duplicating primary results.');
  } else {
    console.error('[FAIL] Test 1 failed.');
    allPassed = false;
  }

  // 2. Citizen Query: Police Arrest & Custodial Safeguards
  console.log('\n--- TEST 2: Citizen Arrest & Custodial Safeguards Search ---');
  const q2 = 'police arrested without warrant or notice custodial violence';
  const res2 = await searchOfficialJudgments(q2);
  const rel2 = getRelatedPrecedents(q2, res2, 3);
  console.log(`Query: "${q2}"`);
  console.log(`Primary Hit (${res2.length}): "${res2[0]?.title}"`);
  console.log(`Related Precedents (${rel2.length}):`);
  rel2.forEach((r, i) => console.log(`   [${i+1}] "${r.title}" | Reason: ${r.similarity_reason}`));
  if (res2.length > 0 && rel2.length > 0 && rel2.every(r => r.title !== res2[0].title)) {
    console.log('[PASS] Test 2: Custodial safeguards adjacent precedents returned.');
  } else {
    console.error('[FAIL] Test 2 failed.');
    allPassed = false;
  }

  // 3. Business Search: Tata Motors
  console.log('\n--- TEST 3: Business Lawsuit Search (Tata Motors) ---');
  const q3 = 'Tata Motors';
  const res3 = await searchCompanyLitigation(q3);
  console.log(`Company: "${q3}"`);
  console.log(`Company Lawsuits (${res3.total_cases}): "${res3.cases[0]?.title}"`);
  console.log(`Similar Industry Disputes (${res3.related_disputes?.length || 0}):`);
  res3.related_disputes?.forEach((r, i) => console.log(`   [${i+1}] "${r.title}" | Context: ${r.similarity_reason}`));
  if (res3.total_cases > 0 && res3.related_disputes?.length > 0 && res3.related_disputes.every(r => !r.title.includes('Tata'))) {
    console.log('[PASS] Test 3: Similar corporate disputes returned from other entities without cross-contamination.');
  } else {
    console.error('[FAIL] Test 3 failed.');
    allPassed = false;
  }

  // 4. Negative Control: Non-existent query
  console.log('\n--- TEST 4: Negative Control (No random padding) ---');
  const q4 = 'xyz non-existent query 98765 random';
  const res4 = await searchOfficialJudgments(q4);
  const rel4 = getRelatedPrecedents(q4, res4, 3);
  console.log(`Negative Query: "${q4}" -> Primary: ${res4.length}, Related: ${rel4.length}`);
  if (res4.length === 0 && rel4.length === 0) {
    console.log('[PASS] Test 4: Strict honesty verified — zero random padding on ungrounded queries.');
  } else {
    console.error('[FAIL] Test 4 failed.');
    allPassed = false;
  }

  console.log('\n===============================================================');
  console.log(`  RESULT: ${allPassed ? 'ALL RECOMMENDATION TESTS PASSED' : 'FAILED'}`);
  console.log('===============================================================\n');

  if (!allPassed) process.exit(1);
}

testRecommendations().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});

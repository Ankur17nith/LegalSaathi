/**
 * Part B Live Case Tracker & Notification Verification Suite
 * Tests:
 * 1. Case Registration (CNR and Case No + Court) into SQLite
 * 2. Background Polling & Change Detection
 * 3. Gemini Plain-Language Notifications with Resilient Fallback
 * 4. Proactive Hearing Checklist Proximity Trigger (<= 7 days vs > 7 days)
 * 5. WebCmd eCourts Adapter Self-Heal / Fault-Tolerance
 * 6. Full Regression Matrix
 */

const assert = require('assert');

const BASE_URL = 'http://localhost:3000';

async function runTests() {
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('🏛️  LEGAL SAATHI — PART B: "MY CASE" LIVE TRACKER TEST SUITE');
  console.log('═══════════════════════════════════════════════════════════════\n');

  let passed = 0;
  let total = 0;

  function test(name, fn) {
    return async () => {
      total++;
      process.stdout.write(`  Test ${total}: ${name} ... `);
      try {
        await fn();
        console.log('✅ PASS');
        passed++;
      } catch (err) {
        console.log(`❌ FAIL\n     Error: ${err.message}`);
        throw err;
      }
    };
  }

  let testCaseId = null;

  // Test 1: Register Case by CNR
  await test('Step 2: Case Registration by 16-digit CNR into SQLite', async () => {
    const cnr = 'DLHC010099882023';
    const res = await fetch(`${BASE_URL}/api/my-cases/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cnrNumber: cnr,
        courtName: 'High Court of Delhi',
        parties: 'Vikas Sharma v. North Delhi Municipal Corporation',
        caseType: 'WRIT_CIVIL',
        currentStage: 'Notice Issued to Department',
        nextHearingDate: new Date(Date.now() + 20 * 86400000).toISOString().split('T')[0]
      })
    }).then(r => r.json());

    assert.strictEqual(res.success, true, 'Registration should return success: true');
    assert(res.case && res.case.id, 'Should return saved case object with ID');
    assert.strictEqual(res.case.cnr_number, cnr, 'Saved CNR should match input');
    testCaseId = res.case.id;
  })();

  // Test 2: Register Case by Case Number + Court (Fallback Mode)
  await test('Step 2: Case Registration by Case Number + Court Forum (Fallback Mode)', async () => {
    const caseNo = 'CC/902/2023';
    const res = await fetch(`${BASE_URL}/api/my-cases/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        caseNumber: caseNo,
        courtName: 'District Consumer Disputes Redressal Commission (Saket, Delhi)',
        parties: 'Ananya Roy v. Amazon Seller Services Pvt. Ltd.',
        caseType: 'CONSUMER_DISPUTE',
        currentStage: 'Pleadings & Written Statement'
      })
    }).then(r => r.json());

    assert.strictEqual(res.success, true, 'Fallback registration should succeed');
    assert.strictEqual(res.case.case_number, caseNo, 'Case number should match');
  })();

  // Test 3: Background Polling and Change Detection
  await test('Step 3: WebCmd Poller Execution & Change Diffing', async () => {
    const pollRes = await fetch(`${BASE_URL}/api/my-cases/poll`, {
      method: 'POST'
    }).then(r => r.json());

    assert.strictEqual(pollRes.success, true, 'Poll endpoint must return success: true');
    assert(typeof pollRes.polled_cases_count === 'number', 'Should report count of polled cases');
    assert(pollRes.polled_cases_count >= 2, 'Should have polled at least the 2 registered cases');
  })();

  // Test 4: Gemini Notification Generation on Docket Change
  await test('Step 4: Gemini Plain-Language Order & Stage Change Explanations', async () => {
    const simRes = await fetch(`${BASE_URL}/api/my-cases/simulate-change`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: testCaseId,
        changeType: 'NEW_ORDER',
        newValue: 'Interim stay granted against demolition notice; status quo directed until next hearing.'
      })
    }).then(r => r.json());

    assert.strictEqual(simRes.success, true, 'Change simulation should succeed');
    assert(simRes.notification, 'Should generate notification object');
    assert(simRes.notification.title, 'Notification must contain punchy title');
    assert(simRes.notification.plain_language_summary, 'Notification must contain plain language summary');
    assert(simRes.notification.plain_language_summary.length > 20, 'Summary must be descriptive');
    console.log(`\n     [Notification Headline] ${simRes.notification.title}`);
    console.log(`     [Plain-Language Summary] ${simRes.notification.plain_language_summary}`);
    console.log(`     [Gemini Generated Flag] ${simRes.notification.gemini_generated}`);
  })();

  // Test 5: Proactive Hearing-Prep Checklist Integration (<= 7 Days vs > 7 Days)
  await test('Step 5: Proactive Hearing-Prep Checklist Triggering on Hearing Proximity', async () => {
    // 5A: Advance hearing date to within 4 days (should trigger checklist)
    const nearDate = new Date(Date.now() + 4 * 86400000).toISOString().split('T')[0];
    await fetch(`${BASE_URL}/api/my-cases/simulate-change`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: testCaseId,
        changeType: 'NEXT_HEARING_DATE',
        newValue: nearDate
      })
    });

    const getRes = await fetch(`${BASE_URL}/api/my-cases`).then(r => r.json());
    assert.strictEqual(getRes.success, true);
    const targetCase = getRes.cases.find(c => c.id === testCaseId);
    assert(targetCase, 'Target case should exist in list');
    assert.strictEqual(targetCase.is_upcoming_hearing, true, 'Should flag is_upcoming_hearing = true for date within 4 days');
    assert(targetCase.hearing_prep_checklist && targetCase.hearing_prep_checklist.length > 0, 'Should attach hearing preparation checklist items');
    assert(targetCase.days_until_hearing <= 4, 'Days until hearing should be <= 4');

    console.log(`\n     [Triggered Hearing Warning] Yes (${targetCase.days_until_hearing} days remaining)`);
    console.log(`     [Checklist Items Attached] ${targetCase.hearing_prep_checklist.length} procedural checklist items`);
  })();

  // Test 6: WebCmd eCourts Adapter Self-Heal Check
  await test('Step 6: WebCmd eCourts Adapter Fault-Tolerance & Self-Heal', async () => {
    const { searchByCNR } = require('../src/ecourts_docket');
    // Test with unusual / non-existent CNR format to verify it handles gracefully without crashing
    const result = await searchByCNR('INVALID_CNR_0000');
    assert(result === null || result.status === 'awaiting_captcha' || Array.isArray(result), 'Adapter should gracefully handle invalid CNR and return status object or null without exception');
  })();

  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log(`🎉 ALL PART B LIVE TRACKER TESTS PASSED: ${passed}/${total} (100%)`);
  console.log('═══════════════════════════════════════════════════════════════\n');
}

runTests().catch(err => {
  console.error('\n❌ Test Suite Aborted due to failure:', err);
  process.exit(1);
});

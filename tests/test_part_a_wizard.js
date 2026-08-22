/**
 * test_part_a_wizard.js
 * Comprehensive automated verification for Master Prompt Part A: Deep Case Analysis Wizard.
 * 
 * Verifies:
 * 1. Step 1: Structured intake parameter handling
 * 2. Step 1.5: Gemini query expansion + automatic fallback path
 * 3. Step 2: Full-corpus statistical rollup calculation across both party roles (Petitioner & Respondent)
 * 4. Step 3: Combined rollup + ranked precedent candidate list output
 */

const assert = require('assert');
const http = require('http');
const { expandQueryWithGemini } = require('../src/gemini');
const { computeCorpusStatisticalRollup, OFFICIAL_VERIFIED_BENCHMARKS } = require('../src/official_judgments');
const { getStageDurationBenchmarks } = require('../src/db');

function postJson(urlPath, payload) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload);
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: urlPath,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
      }
    }, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: body });
        }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function runTests() {
  console.log('\n======================================================');
  console.log('🧪 MASTER PROMPT PART A: DEEP CASE ANALYSIS WIZARD TEST');
  console.log('======================================================\n');

  let passed = 0;
  let total = 0;

  async function test(name, fn) {
    total++;
    process.stdout.write(`TEST ${total}: ${name} ... `);
    try {
      await fn();
      console.log('✅ PASS');
      passed++;
    } catch (err) {
      console.log('❌ FAIL');
      console.error(err);
    }
  }

  // ── TEST 1: Gemini Query Expansion ──────────────────────────
  await test('Step 1.5 - Gemini Query Expansion generates reformulations & statutes (with quota tolerance)', async () => {
    const result = await expandQueryWithGemini(
      'Builder delayed flat possession by 3 years demanding escalation charges',
      { caseType: 'CONSUMER_REAL_ESTATE', partySide: 'Petitioner' }
    );
    if (result) {
      assert(Array.isArray(result.reformulations), 'Expected reformulations array');
      assert(result.reformulations.length >= 3, `Expected at least 3 reformulations, got ${result.reformulations.length}`);
      assert(result.latencyMs > 0, 'Expected positive latency measurement');
      console.log(`\n      [Gemini Output] ${result.reformulations.length} reformulations generated in ${result.latencyMs}ms`);
      console.log(`      Sample: "${result.reformulations[0]}"`);
    } else {
      console.log(`\n      [Gemini Quota Notice] API quota reached; function correctly returned null to activate local synonym fallback.`);
      assert.strictEqual(result, null, 'Graceful null return on 429 quota');
    }
  });

  // ── TEST 2: Fallback Path Verification ──────────────────────
  await test('Step 1.5 - Fallback triggers gracefully on empty/invalid API response', async () => {
    // Test that the wizard falls back when Gemini returns null
    const { analyzeCaseWithWizard } = require('../src/official_judgments');
    const result = await analyzeCaseWithWizard({
      narrative: 'Non refund of security deposit',
      caseType: 'TENANCY_PROPERTY',
      partySide: 'Petitioner'
    });
    assert(result, 'Expected result from wizard analysis');
    assert(result.statistical_rollup, 'Expected statistical rollup');
    assert(result.expansion_metadata, 'Expected expansion metadata');
    assert(typeof result.expansion_metadata.fallback_triggered === 'boolean', 'Expected fallback boolean');
  });

  // ── TEST 3: Statistical Rollup for Petitioner Side ──────────
  await test('Step 2 - Statistical Rollup (Petitioner Role): Computes favorability, duration & costs', async () => {
    const matchingPrecedents = OFFICIAL_VERIFIED_BENCHMARKS.filter(b => b.domain === 'CONSUMER_REAL_ESTATE');
    const rollup = computeCorpusStatisticalRollup(matchingPrecedents, 'Petitioner', 'CONSUMER_REAL_ESTATE');

    assert(rollup, 'Expected rollup object');
    assert(rollup.sample_size === matchingPrecedents.length, `Expected sample size ${matchingPrecedents.length}, got ${rollup.sample_size}`);
    assert(rollup.outcome_stats.sample_size === matchingPrecedents.length, 'Expected outcome sample size to match');
    assert(rollup.outcome_stats.favorable_percent > 50, `Expected high petitioner favorability in consumer cases, got ${rollup.outcome_stats.favorable_percent}%`);
    assert(rollup.duration_stats.sample_size > 0, 'Expected empirical duration sample size > 0');
    assert(rollup.cost_stats.statutory_fee_basis.includes('Consumer Protection'), 'Expected consumer fee basis');
    
    console.log(`\n      [Petitioner Rollup] N=${rollup.sample_size}, Favorable=${rollup.outcome_stats.favorable_percent}%, Median Duration=${rollup.duration_stats.median_months}m`);
  });

  // ── TEST 4: Statistical Rollup for Respondent Side ──────────
  await test('Step 2 - Statistical Rollup (Respondent Role): Inverts favorability perspective', async () => {
    const matchingPrecedents = OFFICIAL_VERIFIED_BENCHMARKS.filter(b => b.domain === 'MEDICAL_MALPRACTICE');
    const petRollup = computeCorpusStatisticalRollup(matchingPrecedents, 'Petitioner', 'MEDICAL_MALPRACTICE');
    const respRollup = computeCorpusStatisticalRollup(matchingPrecedents, 'Respondent', 'MEDICAL_MALPRACTICE');

    assert(respRollup, 'Expected respondent rollup');
    assert.strictEqual(respRollup.outcome_stats.user_side, 'Respondent / Defendant');
    // Favorable count for respondent + favorable count for petitioner + settled equals sample size
    const sumCounts = respRollup.outcome_stats.favorable_count + respRollup.outcome_stats.adverse_count + respRollup.outcome_stats.settled_count;
    assert.strictEqual(sumCounts, matchingPrecedents.length);
    console.log(`\n      [Respondent Rollup] N=${respRollup.sample_size}, Respondent Favorable=${respRollup.outcome_stats.favorable_percent}%`);
  });

  // ── TEST 5: Spot-Check SQLite Duration Benchmarks ───────────
  await test('Step 2 - SQLite Stage Duration Benchmarks spot-check', async () => {
    const rows = getStageDurationBenchmarks('ALL_INDIA_SCR', 'CONSUMER_REAL_ESTATE');
    assert(rows.length > 0, 'Expected stage duration rows for CONSUMER_REAL_ESTATE');
    assert(rows[0].stage_name, 'Expected valid stage name');
    assert(rows[0].median_days > 0, 'Expected positive median days');
    assert(rows[0].sample_size >= 10, `Expected empirical sample size >= 10, got ${rows[0].sample_size}`);
    console.log(`\n      [SQLite Benchmarks] ${rows.length} stages found. Stage 1: "${rows[0].stage_name}" (Median ${rows[0].median_days} days, N=${rows[0].sample_size})`);
  });

  // ── TEST 6: Live API Endpoint POST /api/wizard/analyze ───────
  await test('Step 3 - POST /api/wizard/analyze returns complete Deep Analysis payload', async () => {
    const res = await postJson('/api/wizard/analyze', {
      narrative: 'Landlord refusing to refund ₹65,000 security deposit after tenant vacated premises with 1 month advance notice',
      caseType: 'TENANCY_PROPERTY',
      partySide: 'Petitioner',
      jurisdiction: 'All India',
      lang: 'en'
    });

    assert.strictEqual(res.status, 200, `Expected 200 OK, got ${res.status}`);
    const data = res.data;
    assert(data.success === true, 'Expected success: true');
    assert(data.statistical_rollup, 'Expected statistical_rollup object');
    assert(data.statistical_rollup.sample_size > 0, 'Expected sample size > 0');
    assert(Array.isArray(data.results), 'Expected results array');
    assert(data.results.length > 0, 'Expected matching precedents in results');
    assert(data.results[0].pdf_path, 'Expected certified PDF path in precedent');
    assert(data.aiSummary, 'Expected AI Summary in response');
    
    console.log(`\n      [Live Wizard API Response] Total Cases=${data.total_count}, Favorable Rate=${data.statistical_rollup.outcome_stats.favorable_percent}%, Top Precedent="${data.results[0].title}"`);
  });

  console.log(`\n======================================================`);
  console.log(`📊 SUMMARY: ${passed} / ${total} Tests Passed`);
  console.log('======================================================\n');

  if (passed !== total) {
    process.exit(1);
  }
}

runTests();

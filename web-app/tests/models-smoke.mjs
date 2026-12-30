// Exercise every model offered by the actual editor, with the shipped WASM,
// catalog defaults, real samples, CV/refit and prediction in a fresh worker.
// Model-only classification is deliberate: preprocessing bypassed the scheduler
// callback and hid its incorrect one-hot target metadata in older smoke tests.
//
// Independent scans also support regressors on one-hot targets. The
// single-target ones must refuse natively with
// the typed "could not fit … n4m error" diagnostic rather than fail silently.
// Models with a required parameter that has no manifest default cannot run on
// catalog defaults by design and are skipped (the inspector marks them).
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const url = process.env.SMOKE_URL || 'http://localhost:4345/'
const samples = (process.env.MODEL_SAMPLES || 'corn,meat,anopheles').split(',')
const sampleNames = { corn: 'Corn protein', beer: 'Beer extract', meat: 'Meat species', anopheles: 'Anopheles oocyst' }
const selectedNames = process.env.MODEL_NAMES?.split(',')
const keepPreprocessing = process.env.MODEL_PREPROCESSING === 'preset'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'],
})
const report = []
const EXPECTED_REFUSALS = {
  // The O2PLS defaults (two predictive components, one orthogonal) need at least four targets.
  corn: new Set(['O2PLS']),
  anopheles: new Set(['O2PLS', 'Calibration', 'Operator PLS Stack', 'Robust HPO', 'Robust PLS', 'GPR PLS', 'Componentwise Boosting']),
}

// Minutes per fit in WASM with the default grids: run only when MODEL_NAMES asks for them,
// with a larger MODEL_TIMEOUT_MS.
const SLOW = new Set(['POP PLS', 'AOM PLS Superblock'])

// On Anopheles a single fold can take seven minutes with 100 trees or five with ECR.
const ANOPHELES_MINUTES = new Map([['Random forest classifier (ml.js)', 120], ['ECR', 60]])

async function openSample(page, sample) {
  await page.goto(url, { waitUntil: 'load' })
  await page.locator('button').filter({ hasText: sampleNames[sample] }).first().click()
  await page.locator('[data-step="pipeline"]').click()
  // The last removable flow node is the model. Remove only preprocessing.
  const remove = page.getByRole('button', { name: 'Remove step', exact: true })
  if (!keepPreprocessing) {
    while (await remove.count() > 1) await remove.first().click()
  }
  await page.getByRole('button', { name: /PLS Regression|PLS LDA/ })
    .filter({ has: remove }).last().click()
}

try {
  for (const sample of samples) {
    // The full Anopheles spectra can take several minutes for a single search.
    assert(sampleNames[sample], `unknown sample ${sample}`)
    const discovery = await browser.newPage()
    await openSample(discovery, sample)
    await discovery.locator('#model-select').click()
    const offeredNames = await discovery.getByRole('option').allTextContents()
    assert(!offeredNames.includes('PLS Cox'), 'survival models need explicit time and event targets')
    if (sample === 'meat') {
      assert(!offeredNames.includes('AOM Chain Ridge PLS'))
      assert(!offeredNames.includes('AOM PLS'))
      assert(offeredNames.includes('PLS LDA'))
    }
    const names = selectedNames ? offeredNames.filter((name) => selectedNames.includes(name)) : offeredNames
    await discovery.close()
    assert(names.length > 0, 'the model picker must expose models')

    for (const name of names) {
      if (!selectedNames && SLOW.has(name)) {
        report.push({ sample, name, status: 'skipped', reason: 'slow with the default grid' })
        console.log(`• ${sample}: ${name} — skipped (slow with the default grid)`)
        continue
      }
      const minutes = sample === 'anopheles' ? (ANOPHELES_MINUTES.get(name) ?? 20) : 3
      const timeout = Number(process.env.MODEL_TIMEOUT_MS || minutes * 60_000)
      const page = await browser.newPage()
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
      page.on('requestfailed', (request) => errors.push(`${request.url()}: ${request.failure()?.errorText}`))
      const start = Date.now()
      try {
        await openSample(page, sample)
        await page.locator('#model-select').click()
        await page.getByRole('option', { name, exact: true }).click()
        if (await page.locator('[title^="Required"]').count()) {
          report.push({ sample, name, status: 'skipped', reason: 'required parameter without a default' })
          console.log(`• ${sample}: ${name} — skipped (needs a user-set required parameter)`)
          continue
        }
        await page.getByRole('button', { name: /Run pipeline/i }).click()
        // Stop on an error banner as well as success, avoiding a slow timeout
        // for a caught native exception that does not reach the JS console.
        await page.waitForFunction(() => window.__n4aLastRun || document.querySelector('[data-run-error]'), null, { timeout })
        if (EXPECTED_REFUSALS[sample]?.has(name)) {
          const body = await page.locator('body').innerText()
          const refusal = name === 'O2PLS' ? /O2PLS.*needs at least 4 targets/i : /n4m error/i
          assert(!await page.evaluate(() => window.__n4aLastRun) && refusal.test(body), `${name} must refuse natively on ${sample}`)
          report.push({ sample, name, status: 'refused', milliseconds: Date.now() - start })
          console.log(`✓ ${sample}: ${name} — refused natively (${body.match(refusal)?.[0]})`)
          continue
        }
        const error = page.locator('[data-run-error]')
        if (await error.count()) throw new Error(await error.innerText())
        const result = await page.evaluate(() => {
          const run = window.__n4aLastRun
          if (!run) return null
          return {
            type: run.model.dsl.model.type,
            steps: run.model.dsl.steps.length,
            cv: run.cv,
            refit: run.refit,
            folds: run.folds.length,
            classes: run.model.classes,
            lineage: run.lineage,
            diagnostics: run.diagnostics,
          }
        })
        assert(result, (await page.locator('body').innerText()).slice(-6000))
        if (!keepPreprocessing) assert.equal(result.steps, 0, 'exercise the model-only scheduler route')
        assert.equal(result.folds, 5)
        assert.equal(result.lineage.executed, true)
        assert(!result.lineage.schedulerFallback)
        assert.equal(result.diagnostics?.length || 0, 0)
        assert.equal(result.lineage.dataProvider.status, 'materialized')
        for (const score of [result.cv, result.refit]) {
          assert(score.predictions.length > 0)
          if (sample === 'meat') {
            assert.equal(score.predictions.length, 30)
            assert.equal(score.scoreContext.nObservations, 60)
          }
          assert(score.predictions.every((row) => Number.isFinite(row.predicted)))
          assert.equal(new Set(score.predictions.map((row) => row.sampleId)).size, score.predictions.length)
          assert(Object.values(score.metrics).every(Number.isFinite))
        }
        if (sample === 'meat' || sample === 'anopheles') {
          assert.equal(result.classes.length, sample === 'meat' ? 3 : 2)
          assert(result.cv.predictions.every((row) => row.predicted >= 0 && row.predicted < result.classes.length))
        }
        await page.getByText('CV Scores', { exact: false }).first().waitFor()
        await page.locator('[data-step="predict"]').click()
        await page.getByLabel('Spectra header row', { exact: true }).selectOption('yes')
        await page.locator('input[type=file]').last().setInputFiles(new URL(`../src/data/demo/${sample}/Xtest.csv`, import.meta.url).pathname)
        await page.locator('svg.recharts-surface:visible').first().waitFor({ timeout: 30000 })
        assert.deepEqual(errors, [])
        report.push({ sample, name, type: result.type, status: 'passed', cv: result.cv.metrics, milliseconds: Date.now() - start })
        console.log(`✓ ${sample}: ${name} — CV, refit and prediction`)
      } catch (error) {
        report.push({ sample, name, status: 'failed', error: error.message, consoleErrors: errors, milliseconds: Date.now() - start })
        console.error(`✗ ${sample}: ${name} — ${error.message}`)
        console.error((await page.locator('body').innerText()).slice(-1600))
        if (errors.length) console.error(`Browser errors: ${errors.join('; ')}`)
        process.exitCode = 1
      } finally {
        // Terminate an expensive worker via the same Cancel action as a user
        // before closing its page, including after a timeout.
        const cancel = page.getByRole('button', { name: 'Cancel', exact: true }).first()
        if (await cancel.isVisible()) await cancel.click()
        await page.close()
      }
      if (process.env.MODEL_REPORT) await writeFile(process.env.MODEL_REPORT, JSON.stringify({ url, report }, null, 2) + '\n')
    }
  }
} finally {
  await browser.close()
}
const count = (status) => report.filter((result) => result.status === status).length
console.log(`MODEL SMOKE: ${count('passed')}/${report.length} passed, ${count('refused')} refused natively as expected, ${count('skipped')} skipped (required parameter)`)

// First visit on every bundled demo. Do not select a model, upload predictions
// or edit the recommended settings before pressing Run.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const url = process.env.SMOKE_URL || 'http://localhost:4345/'
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] })

async function download(page, label) {
  await page.getByTestId('explain-history').getByText(label, { exact: true }).click()
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download explanation' }).click()
  return JSON.parse(await readFile(await (await file).path(), 'utf8'))
}

async function checkRegression(page) {
  assert.equal(await page.getByLabel('Explain grouping').inputValue(), 'bands')
  assert.equal(await page.getByLabel('Explain baseline').inputValue(), 'interpolate')
  await page.getByRole('button', { name: 'Run 3 analyses' }).click()
  await page.getByRole('button', { name: 'Run again' }).waitFor({ timeout: 180000 })
  // A partial success can still show Compare and Run again.
  assert.deepEqual(await page.locator('[data-explain-progress]').allInnerTexts(), [])
  const history = page.getByTestId('explain-history')
  await history.getByText('Model internals', { exact: true }).click()
  await page.getByTestId('explain-importance').waitFor()
  const shap = await download(page, 'Permutation SHAP')
  const gradient = await download(page, 'Local gradient')
  assert.equal(shap.kind, 'permutation_shap')
  assert.equal(gradient.kind, 'gradient')
  assert.deepEqual(gradient.groups, shap.groups)
  assert.deepEqual(gradient.rows, shap.rows)
  assert.equal(shap.rows.source, 'dataset_test_partition')
  assert.equal(shap.rows.count, 20)
  assert.equal(new Set(shap.rows.sample_indices).size, shap.rows.count)
  assert.ok(shap.groups.some(g => g.source === 'ranges'))
  assert.ok(shap.groups.some(g => g.source === 'remainder' && g.feature_end - g.feature_start > 1))
  let end = 0
  for (const group of shap.groups) {
    assert.equal(group.feature_start, end)
    assert.ok(group.feature_end > end)
    end = group.feature_end
  }
  assert.equal(end, shap.axis.values.length)
  for (const result of [shap, gradient]) {
    assert.equal(result.attributions.length, result.rows.count)
    for (const row of result.attributions) {
      assert.equal(row.length, result.groups.length)
      assert.ok(row.every(group => Number.isFinite(group[0])))
    }
  }
  for (const [i, row] of shap.attributions.entries()) {
    const total = shap.expected_value[i][0] + row.reduce((sum, group) => sum + group[0], 0)
    assert.ok(Math.abs(total - shap.prediction[i][0]) < 1e-8, 'SHAP must reconstruct each prediction')
  }
  console.log('✓ All three results available,', end, 'features in', shap.groups.length, 'groups')
}

try {
  for (const [sample, regression] of [
    ['Corn protein', true], ['Beer extract', true],
    ['Meat species', false], ['Anopheles oocyst', false],
  ]) {
    console.log('Checking', sample)
    const page = await browser.newPage({ acceptDownloads: true })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
    await page.goto(url)
    if (sample === 'Corn protein') {
      const file = page.waitForEvent('download')
      await page.getByRole('link', { name: 'Sample credits' }).click()
      const credits = await readFile(await (await file).path(), 'utf8')
      assert.equal(credits, await readFile(new URL('../src/data/demo/SOURCES.md', import.meta.url), 'utf8'))
    }
    await page.locator('button').filter({ hasText: sample }).first().click()
    await page.locator('[data-step="pipeline"]').click()
    await page.getByRole('button', { name: /Run pipeline/i }).click()
    await page.getByText('CV Scores', { exact: false }).first().waitFor({ timeout: 120000 })
    await page.locator('[data-step="explain"]').click()
    if (regression) {
      await checkRegression(page)
    } else {
      await page.getByTestId('explain-classification-refused').waitFor()
      assert.equal(await page.getByTestId('explain-setup').count(), 0)
      console.log('✓ Classifier explanation explicitly unavailable')
    }
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}

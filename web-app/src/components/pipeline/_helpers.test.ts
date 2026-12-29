import { describe, expect, it } from 'vitest'
import { normalizeImportedPipeline, pipelineWarnings, sanitizeAutonomousPipeline } from './_helpers'
import repositoryPipeline from '../../../tests/fixtures/pipeline-repository/repository-pls-snv.pipeline.json'
import type { PipelineDSL } from '@/engine/types'

describe('normalizeImportedPipeline', () => {
  const snv = { id: 's', type: 'n4m:preprocessing.scatter.snv', params: {} }
  const model = { id: 'm', type: 'n4m:models.pls.pls_regression', params: { n_components: 8 } }
  const pipeline = { name: 'My pipe', steps: [snv], model }

  it('keeps a preprocessing-only pipeline with no CV step', () => {
    const preview = { name: '', steps: [snv] }
    expect(normalizeImportedPipeline(preview)).toStrictEqual(preview)
  })

  it.each([
    [{ steps: 'bad' }, /steps/],
    [{ steps: [null] }, /steps\[0\]/],
    [{ steps: [{ ...snv, type: 'UnknownStep' }] }, /steps.*UnknownStep/],
    [{ model: snv }, /model.*snv/],
    [{ steps: [model] }, /steps.*pls/],
    [{ split: { ...snv, type: 'UnknownSplit' } }, /split.*UnknownSplit/],
    [{ containers: {} }, /containers/],
    [{ containers: [null] }, /containers\[0\]/],
    [{ containers: [{ id: 'c', container: 'merge', branches: [{ id: 'a', steps: [] }] }] }, /branches/],
    [{ containers: [{ id: 'c', container: 'generator', branches: [{ id: 'a', steps: [{ ...snv, type: 'Bad' }] }] }] }, /branches.*steps.*Bad/],
    [{ containers: [{ id: 'c', container: 'generator', mode: 'bad', branches: [{ id: 'a', steps: [] }] }] }, /mode/],
    [{ model: { ...model, params: [] } }, /model.params/],
    [{ model: { ...model, sweeps: { n_components: { type: 'or', choices: [1, null] } } } }, /sweeps.n_components.choices/],
    [{ model: { ...model, sweeps: { a: { type: 'range', from: 2 } } } }, /sweeps.a.to/],
    [{ model: { ...model, variants: [{ type: 'Unknown', label: 'bad', params: {} }] } }, /variants.*Unknown/],
    [{ finetune_params: [] }, /finetune_params/],
    [{ cv: { folds: 5, seed: 7, strategy: 'bad' } }, /cv.strategy/],
    [{ generation: { strategy: 'unknown' } }, /generation.strategy/],
    [{ branch: {} }, /branch/],
    [{ finetune: {} }, /finetune/],
    [{ model: { ...model, sweeps: { a: { type: 'range', from: 1, to: 9, count: 2 } } } }, /sweeps.a.count.*range/],
    [{ split: { id: 'ks', type: 'n4m:splitters.kennard_stone', params: {}, sweeps: { test_size: { type: 'or', choices: [0.5] } } } }, /split.sweeps/],
    [{ extra: true }, /extra/],
  ] as const)('names the unreadable part of %j', (patch, reason) => {
    expect(() => normalizeImportedPipeline({ ...pipeline, ...patch })).toThrow(reason)
  })

  it('keeps the repository pipeline, including its four folds', () => {
    expect(normalizeImportedPipeline(repositoryPipeline)).toStrictEqual(repositoryPipeline)
  })

  it('refuses a second model beside the repository recipe', () => {
    const reopened_recipe = { pipeline: [{ model: { class: 'sklearn.cross_decomposition.PLSRegression' } }], model }
    expect(() => normalizeImportedPipeline({ repository_handoff: { reopened_recipe } })).toThrow(/model/)
  })

  it('lowers a papers/repository best-pipeline handoff into an executable Web DSL', () => {
    const p = normalizeImportedPipeline({
      scenario: 'e2e-python-reopen-paper-repository-refit',
      refit: { force_best_refit: true, executed: true, status: 'passed' },
      repository_handoff: {
        descriptor: { id: 'paper_pls_nirs_refit', name: 'Paper PLS NIRS refit handoff' },
        reopened_recipe: {
          name: 'paper repository refit parity smoke',
          pipeline: [
            { class: 'nirs4all.operators.transforms.StandardNormalVariate', params: {} },
            {
              model: {
                class: 'sklearn.cross_decomposition.PLSRegression',
                params: { n_components: 5 },
              },
              name: 'PLS_repository_refit',
            },
          ],
        },
      },
    })
    expect(p).not.toBeNull()
    expect(p!.name).toBe('Paper PLS NIRS refit handoff')
    expect(p!.steps).toMatchObject([{ id: 'repo-n4m-preprocessing-scatter-snv-1', type: 'n4m:preprocessing.scatter.snv' }])
    expect(p!.model).toMatchObject({ id: 'repo-n4m-models-pls-pls-regression-2', type: 'n4m:models.pls.pls_regression', params: { n_components: 5 } })
    expect(p.cv).toEqual({ folds: 5, seed: 42 })
    expect(normalizeImportedPipeline(JSON.parse(JSON.stringify(p)))).toStrictEqual(p)
  })

  it('rejects unsupported repository handoff classes instead of silently dropping them', () => {
    expect(() =>
      normalizeImportedPipeline({
        refit: { force_best_refit: true },
        repository_handoff: {
          reopened_recipe: {
            pipeline: [{ class: 'nirs4all.operators.transforms.UnknownTransform', params: {} }, { model: { class: 'sklearn.cross_decomposition.PLSRegression' } }],
          },
        },
      }),
    ).toThrow(/pipeline.*UnknownTransform/)
  })
})

describe('pipelineWarnings (light validation pass)', () => {
  const base = (over: Partial<PipelineDSL>): PipelineDSL => ({ name: 't', steps: [], model: { id: 'm', type: 'n4m:models.pls.pls_regression', params: {} }, ...over })

  it('flags an empty branch in a structural container', () => {
    const w = pipelineWarnings(
      base({
        containers: [{ id: 'c1', container: 'branch', branches: [{ id: 'b1', steps: [{ id: 's1', type: 'n4m:preprocessing.scatter.snv', params: {} }] }, { id: 'b2', steps: [] }] }],
      }),
    )
    expect(w.some((m) => /empty branch/i.test(m))).toBe(true)
  })

  it('allows the plain pipeline as a generator alternative', () => {
    const w = pipelineWarnings(
      base({
        containers: [{ id: 'g1', container: 'generator', mode: 'or', branches: [{ id: 'b1', steps: [{ id: 's1', type: 'n4m:preprocessing.scatter.snv', params: {} }] }, { id: 'b2', steps: [] }] }],
      }),
    )
    expect(w).toEqual([])
  })

  it('flags duplicate consecutive preprocessing ops', () => {
    const w = pipelineWarnings(
      base({ steps: [{ id: 's1', type: 'n4m:preprocessing.scatter.snv', params: {} }, { id: 's2', type: 'n4m:preprocessing.scatter.snv', params: {} }] }),
    )
    expect(w.some((m) => /[Dd]uplicate consecutive/.test(m))).toBe(true)
  })

  it('is clean for a healthy pipeline', () => {
    expect(pipelineWarnings(base({ steps: [{ id: 's1', type: 'n4m:preprocessing.scatter.snv', params: {} }, { id: 's2', type: 'n4m:preprocessing.derivatives.savitzky_golay', params: {} }] }))).toEqual([])
  })

  it('names the parameters a saved step no longer has', () => {
    const snv = { id: 's1', type: 'n4m:preprocessing.scatter.snv', params: {} }
    const old = { type: snv.type, params: { eps: 1e-6 } }
    const warning = expect.stringMatching(/The run will be refused\. .*has no parameter eps\. Remove the step and add it again/)
    expect(pipelineWarnings(base({ steps: [{ ...snv, ...old }] }))).toEqual([warning])
    expect(pipelineWarnings(base({ steps: [{ ...snv, variants: [{ label: 'a', ...old }] }] }))).toEqual([warning])
  })

  it('names the method that replaces the former VSN', () => {
    const w = pipelineWarnings(base({ steps: [{ id: 's1', type: 'n4m:preprocessing.scatter.vsn', params: { eps: 1e-12 } }] }))
    expect(w).toEqual([expect.stringMatching(/another algorithm.*preprocessing\.scatter\.correlation_weighted_snv/)])
  })

  it('flags external preprocessing around an autonomous model', () => {
    const w = pipelineWarnings(base({ model: { id: 'm', type: 'n4m:aom_pop.aom_pls', params: {} }, steps: [{ id: 's1', type: 'n4m:preprocessing.scatter.snv', params: {} }] }))
    expect(w.some((m) => /screens preprocessing internally/i.test(m))).toBe(true)
  })
})

describe('sanitizeAutonomousPipeline', () => {
  it('strips external preprocessing and DAG containers for AOM/POP', () => {
    const p = sanitizeAutonomousPipeline({
      name: 'aom',
      steps: [{ id: 's1', type: 'n4m:preprocessing.scatter.snv', params: {} }],
      model: { id: 'm', type: 'n4m:aom_pop.aom_pls', params: { n_components: 4 } },
      split: { id: 'sp', type: 'RandomSplit', params: {} },
      cv: { folds: 5, seed: 42 },
      containers: [{ id: 'c1', container: 'branch', branches: [{ id: 'b1', steps: [] }, { id: 'b2', steps: [] }] }],
    })
    expect(p.steps).toEqual([])
    expect(p.containers).toBeUndefined()
    expect(p.split?.type).toBe('RandomSplit')
    expect(p.cv?.folds).toBe(5)
    expect(p.model?.type).toBe('n4m:aom_pop.aom_pls')
  })
})

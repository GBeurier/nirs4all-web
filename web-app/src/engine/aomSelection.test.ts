import { describe, expect, it } from 'vitest'
import { formatRanking, summarizeAomFit } from './aomSelection'

const matrix = (data: number[], rows: number, cols: number) => ({ data: Float64Array.from(data), rows, cols })

// Two chains (identity; SG d1 w11 p2 › detrend d1) on the raw and SNV branches.
const bank = {
  chain_names: ['identity', 'SG d1 w11 p2 › detrend d1'],
  operator_names: ['identity', 'SG d1 w11 p2', 'detrend d1'],
  branches: [0, 1],
}

describe('summarizeAomFit', () => {
  it('ranks calibration (branch, chain) rows by their best internal CV RMSE', () => {
    const result = {
      ...bank,
      // rows: raw·identity, raw·chain1, SNV·identity, SNV·chain1; cols: 1..2 components
      cv_scores: matrix([0.9, 0.8, 0.5, 0.45, 0.7, Infinity, 0.6, 0.3], 4, 2),
      selected_branch: 1, selected_chain_index: 1, selected_parameter_index: 1, selected_n_components: 2,
    }
    const aom = summarizeAomFit('aom_pop.calibration', result)!
    expect(aom.criterion).toBe('cv_rmse')
    expect(aom.selected).toBe('SNV › SG d1 w11 p2 › detrend d1')
    expect(aom.candidates).toBe(4)
    expect(aom.nComponents).toBe(2)
    expect(aom.ranking.map((c) => c.label)).toEqual([
      'SNV › SG d1 w11 p2 › detrend d1', 'raw › SG d1 w11 p2 › detrend d1', 'SNV › identity', 'raw › identity'])
    expect(aom.ranking[0].score).toBe(0.3)
    expect(formatRanking(aom, 2)).toBe('SNV › SG d1 w11 p2 › detrend d1 (0.3); raw › SG d1 w11 p2 › detrend d1 (0.45)')
  })

  it('ranks Fast calibration by the screening criterion, higher first, skipping failed chains', () => {
    const result = {
      ...bank,
      cv_scores: matrix([0.4, 0.35], 1, 2),
      screen_scores: matrix([0.2, 0.9, NaN, 0.5], 4, 1),
      selected_branch: 0, selected_chain_index: 1, selected_parameter_index: 0, selected_alpha: 0.012345,
    }
    const aom = summarizeAomFit('aom_pop.calibration', result)!
    expect(aom.criterion).toBe('screening')
    expect(aom.selected).toBe('raw › SG d1 w11 p2 › detrend d1')
    expect(aom.ranking.map((c) => c.score)).toEqual([0.9, 0.5, 0.2])
    expect(aom.alpha).toBe(0.012345)
  })

  it('ranks AOM-PLS operators and names POP-PLS per-component choices', () => {
    const operators = { operator_names: ['identity', 'SG d1 w7 p2'] }
    const aom = summarizeAomFit('aom_pop.aom_pls', {
      ...operators, operator_scores: matrix([0.8, 0.4], 2, 1), selected_operator_index: 1, selected_n_components: 3,
    })!
    expect(aom.selected).toBe('SG d1 w7 p2')
    expect(aom.ranking.map((c) => c.label)).toEqual(['SG d1 w7 p2', 'identity'])
    const pop = summarizeAomFit('aom_pop.pop_pls', { ...operators, selected_operator_indices: [1, 0], selected_n_components: 2 })!
    expect(pop.selected).toBe('c1: SG d1 w7 p2 · c2: identity')
    expect(pop.ranking).toEqual([])
    const da = summarizeAomFit('aom_pop.aom_pls_da', { ...operators, selected_operator_indices: [1, 1, 1], selected_n_components: 3 })!
    expect(da).toMatchObject({ selected: 'SG d1 w7 p2', candidates: 2, nComponents: 3 })
  })

  it('returns nothing for other methods or results without owner names', () => {
    expect(summarizeAomFit('models.pls.pls_regression', bank)).toBeUndefined()
    expect(summarizeAomFit('aom_pop.calibration', { selected_branch: 0, selected_chain_index: 1 })).toBeUndefined()
    expect(summarizeAomFit('aom_pop.calibration', null)).toBeUndefined()
  })
})

it('reads the candidate ID, alpha and RMSE columns from Core ridge choices', () => {
  const result = summarizeAomFit('aom_pop.aom_ridge_classifier', {
    selected_candidate_id: 3, selected_alpha: 1, candidate_scores: [[2, 0.1, 0.5], [3, 1, 0.3]],
  })
  expect(result).toMatchObject({ selected: 'Candidate 3', alpha: 1, candidates: 2 })
  expect(result?.ranking[0]).toEqual({ label: 'Candidate 3', score: 0.3 })
})

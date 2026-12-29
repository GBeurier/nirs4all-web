import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { countVariants } from '@/engine/core-recipe'
import type { MaterializedDataset, PipelineDSL } from '@/engine/types'
import { PipelineBuilder } from './PipelineBuilder'

it('counts the zipped parameters of a node once', async () => {
  const pipeline: PipelineDSL = {
    name: 'Zip', steps: [], generation: { strategy: 'zip' },
    model: { id: 'm', type: 'n4m:models.pls.pls_regression', params: {}, sweeps: {
      n_components: { type: 'or', choices: [1, 2] }, scale_x: { type: 'or', choices: [true, false] },
    } },
  }
  const render = (pipeline: PipelineDSL) => renderToStaticMarkup(createElement(PipelineBuilder, {
    pipeline, dataset: {} as MaterializedDataset, taskType: 'regression', running: false, progress: null,
    runLog: [], onChange: vi.fn(), onRun: vi.fn(), onCancel: vi.fn(),
  }))
  // Zipped parameters advance together: one badge of two choices on the node, as Core counts.
  expect(render(pipeline).match(/×\d+/g)).toEqual(['×2'])
  expect(render({ ...pipeline, generation: undefined }).match(/×\d+/g)).toEqual(['×4'])
  expect(await countVariants(pipeline)).toBe(2)
  expect(await countVariants({ ...pipeline, generation: undefined })).toBe(4)
})

import { describe, expect, it } from 'vitest'
import { classInfo } from '@/engine/orchestrate'
import { buildDataset, datasetInputName, encodeTarget, inferTaskType, isTestName, reencodeTarget, summarize, type RawFile } from './dataset'

const xTrain = '1000;1010;1020;1030\n0.10;0.12;0.15;0.14\n0.11;0.13;0.16;0.15\n0.09;0.11;0.14;0.13\n0.12;0.14;0.17;0.16'
const yTrain = 'protein\n11.2\n10.7\n14.1\n9.8'
const xTest = '1000;1010;1020;1030\n0.10;0.12;0.15;0.14\n0.11;0.13;0.16;0.15'
const yTest = 'protein\n11.0\n10.9'

describe('buildDataset', () => {
  it.each(['Mtrain.csv', 'M_train.csv', 'metadata.csv', 'M_features_train.csv', 'M_reference_train.csv'])('names and reads X when %s and targets precede spectra', (metadataName) => {
    const files: RawFile[] = [
      { name: metadataName, text: 'sample_id;batch\nS1;1\nS2;2\nS3;1\nS4;2' },
      { name: 'Ytrain.csv', text: yTrain },
      { name: 'Xtest.csv', text: xTest },
      { name: 'Xtrain.csv', text: xTrain },
      { name: 'Ytest.csv', text: yTest },
    ]
    const ds = buildDataset(files)
    expect(datasetInputName(files)).toBe('Xtrain.csv')
    expect(ds.nFeatures).toBe(4)
    expect(ds.axis).toEqual([1000, 1010, 1020, 1030])
    expect(Array.from(ds.X.slice(0, 4))).toEqual([0.10, 0.12, 0.15, 0.14])
    expect(Array.from(ds.y)).toEqual([11.2, 10.7, 14.1, 9.8, 11.0, 10.9])
    expect(ds.sampleIds.slice(0, 4)).toEqual(['S1', 'S2', 'S3', 'S4'])
    expect(ds.metadata).toEqual([{ name: 'batch', kind: 'numeric', values: [1, 2, 1, 2, null, null] }])
  })

  it.each(['Mango_spectra.csv', 'Mixture_spectra.csv'])('keeps %s as a feature file', (name) => {
    expect(datasetInputName([{ name }])).toBe(name)
    expect(buildDataset([{ name, text: xTrain }]).nFeatures).toBe(4)
  })

  it('assembles train/test from the X/y convention with a wavelength axis', () => {
    const files: RawFile[] = [
      { name: 'X_train.csv', text: xTrain },
      { name: 'y_train.csv', text: yTrain },
      { name: 'X_test.csv', text: xTest },
      { name: 'y_test.csv', text: yTest },
    ]
    const ds = buildDataset(files, 'fruit')
    expect(ds.nFeatures).toBe(4)
    expect(ds.nSamples).toBe(6)
    expect(ds.partitions.filter((p) => p === 'train').length).toBe(4)
    expect(ds.partitions.filter((p) => p === 'test').length).toBe(2)
    expect(ds.axis).toEqual([1000, 1010, 1020, 1030])
    expect(ds.axisUnit).toBe('nm')
    expect(ds.taskType).toBe('regression')
    expect(ds.X[0]).toBeCloseTo(0.1)
    expect(ds.y[0]).toBeCloseTo(11.2)
    const s = summarize(ds)
    expect(s.nTrain).toBe(4)
    expect(s.yStats?.max).toBeCloseTo(14.1)
  })

  it.each([['Xcal', 'Ycal', 'Xval', 'Yval'], ['Xval', 'Yval', 'Xcal', 'Ycal'], ['X_cal', 'Y_cal', 'X_val', 'Y_val']])('reads %s/%s as train and the val files as test, in any upload order', (x, y, xv, yv) => {
    const ds = buildDataset([
      { name: `${x}.csv`, text: x.includes('val') ? xTest : xTrain },
      { name: `${y}.csv`, text: y.includes('val') ? yTest : yTrain },
      { name: `${xv}.csv`, text: xv.includes('val') ? xTest : xTrain },
      { name: `${yv}.csv`, text: yv.includes('val') ? yTest : yTrain },
    ])
    expect(ds.partitions.filter((p) => p === 'train')).toHaveLength(4)
    expect(ds.partitions.filter((p) => p === 'test')).toHaveLength(2)
    expect(Array.from(ds.y)).toEqual([11.2, 10.7, 14.1, 9.8, 11.0, 10.9])
  })

  it('treats `val` as a partition token only', () => {
    for (const name of ['Xval', 'Yval', 'Mval', 'X_val', 'val_spectra', 'Xtest', 'validation', 'holdout']) expect(isTestName(name.toLowerCase())).toBe(true)
    for (const name of ['interval', 'xcal', 'mcal', 'x_train', 'evaluated', 'xvalue']) expect(isTestName(name)).toBe(false)
  })

  it('keeps NA and empty targets missing instead of a value or a class', () => {
    const ds = buildDataset([{ name: 'X_train.csv', text: xTrain }, { name: 'y_train.csv', text: 'protein\n11.2\nNA\n14.1\nnan' }])
    expect(ds.taskType).toBe('regression')
    expect(Array.from(ds.y).map(Number.isNaN)).toEqual([false, true, false, true])
    expect(inferTaskType([NaN, NaN, NaN], ['A', 'NA', 'B'])).toBe('binary')
    const { y, classes } = encodeTarget(Float64Array.from([NaN, NaN, NaN, 1, NaN]), ['A', '', 'B', '1', 'NA'], 'multiclass')
    expect(classes).toEqual(['A', '', 'B', '1', ''])
    expect(Array.from(y)).toEqual([1, NaN, 2, 0, NaN])
  })

  it('infers classification from few-valued integer / label targets', () => {
    expect(inferTaskType([0, 1, 0, 1, 1, 0], undefined)).toBe('binary')
    expect(inferTaskType([], ['A', 'B', 'C', 'A'])).toBe('multiclass')
    expect(inferTaskType([11.2, 10.7, 14.1, 9.8, 12.3], undefined)).toBe('regression')
  })
})

const missingTokens = ['NA', 'N/A', 'NaN', 'null', 'None', '-', '?', '#N/A', 'na', 'NULL']
const x5 = '1000;1010;1020\n0.10;0.12;0.15\n0.11;0.13;0.16\n0.09;0.11;0.14\n0.12;0.14;0.17\n0.13;0.15;0.18'

describe('missing values in the target', () => {
  it.each(missingTokens)('keeps a regression target with %j regression and NaN', (token) => {
    const ds = buildDataset([{ name: 'X.csv', text: x5 }, { name: 'y.csv', text: `y\n10\n${token}\n30\n40\n50` }])
    expect(ds.taskType).toBe('regression')
    expect(ds.classes).toBeUndefined()
    expect(Array.from(ds.y)).toEqual([10, NaN, 30, 40, 50])
    expect(summarize(ds).yStats).toMatchObject({ min: 10, max: 50, mean: 32.5 })
  })

  it('keeps a headerless regression target with a leading missing value regression', () => {
    const ds = buildDataset([{ name: 'X.csv', text: x5 }, { name: 'y.csv', text: 'NA\n11.5\n12.5\n13.5\n14.5' }])
    expect(ds.taskType).toBe('regression')
    expect(Array.from(ds.y)).toEqual([NaN, 11.5, 12.5, 13.5, 14.5])
  })

  it.each(missingTokens)('does not make %j a class of a multiclass target', (token) => {
    const ds = buildDataset([{ name: 'X.csv', text: x5 }, { name: 'y.csv', text: `A\n${token}\nB\nA\nC` }])
    expect(ds.taskType).toBe('multiclass')
    expect(ds.classes).toEqual(['A', '', 'B', 'A', 'C'])
    expect(Array.from(ds.y)).toEqual([0, NaN, 1, 0, 2])
    expect(summarize(ds).classes).toEqual([{ label: 'A', count: 2 }, { label: 'B', count: 1 }, { label: 'C', count: 1 }])
  })

  it('does not count a missing label toward the number of classes', () => {
    const ds = buildDataset([{ name: 'X.csv', text: x5 }, { name: 'y.csv', text: 'A\nNA\nB\nA\nB' }])
    expect(ds.taskType).toBe('binary')
    expect(Array.from(ds.y)).toEqual([0, NaN, 1, 0, 1])
  })

  it('keeps a missing integer class label missing instead of mapping it to a class', () => {
    const x = Array.from({ length: 12 }, (_, i) => `0.${i + 10};0.${i + 20};0.${i + 30}`).join('\n')
    const y = '1\n2\nNA\n1\n2\n1\n2\n1\n2\n2\n1\n1'
    const ds = buildDataset([{ name: 'X.csv', text: `1000;1010;1020\n${x}` }, { name: 'y.csv', text: y }])
    expect(ds.taskType).toBe('binary')
    expect(ds.classes).toEqual(['1', '2', '', '1', '2', '1', '2', '1', '2', '2', '1', '1'])
    expect(Array.from(ds.y)).toEqual([0, 1, NaN, 0, 1, 0, 1, 0, 1, 1, 0, 0])
    expect(classInfo(ds).classNames).toEqual(['1', '2'])
  })

  it('leaves a missing label out of the class vocabulary and index of the engine', () => {
    const ds = buildDataset([{ name: 'X.csv', text: x5 }, { name: 'y.csv', text: 'A\nNA\nB\nA\nC' }])
    const { classNames, classIdx } = classInfo(ds)
    expect(classNames).toEqual(['A', 'B', 'C'])
    expect(Array.from(classIdx)).toEqual([0, -1, 1, 0, 2])
  })

  it('keeps a missing label missing when the task type is overridden', () => {
    const ds = buildDataset([{ name: 'X.csv', text: x5 }, { name: 'y.csv', text: 'y\n10\nNA\n30\n40\n50' }])
    const enc = reencodeTarget(ds, 'multiclass')
    expect(enc.classes).toEqual(['10', '', '30', '40', '50'])
    expect(Array.from(enc.y)).toEqual([0, NaN, 1, 2, 3])
    expect(Array.from(reencodeTarget({ ...ds, taskType: 'multiclass', ...enc }, 'regression').y)).toEqual([10, NaN, 30, 40, 50])
  })

  it('treats a non-finite numeric label as missing', () => {
    const { y, classes } = encodeTarget(Float64Array.from([0, NaN, 1]), ['0', 'NaN', '1'], 'binary')
    expect(classes).toEqual(['0', '', '1'])
    expect(Array.from(y)).toEqual([0, NaN, 1])
  })

  it('ignores missing labels when inferring the task type', () => {
    expect(inferTaskType([10, NaN, 30, 40, 50], ['10', 'NA', '30', '40', '50'])).toBe('regression')
    expect(inferTaskType([NaN, NaN], ['NA', ''])).toBe('regression')
    expect(inferTaskType([], ['A', 'NA', 'B', 'None'])).toBe('binary')
  })
})

describe('blank lines in a single-column target', () => {
  it('keeps every target on its own spectrum around an interior blank line', () => {
    const ds = buildDataset([{ name: 'X.csv', text: x5 }, { name: 'y.csv', text: 'protein\n11.2\n\n14.1\n9.8\n12.0' }])
    expect(ds.taskType).toBe('regression')
    expect(Array.from(ds.y)).toEqual([11.2, NaN, 14.1, 9.8, 12.0])
  })

  it('keeps a leading blank value in a headerless target aligned', () => {
    const ds = buildDataset([{ name: 'X.csv', text: x5 }, { name: 'y.csv', text: '\n11.2\n14.1\n9.8\n12.0' }])
    expect(Array.from(ds.y)).toEqual([NaN, 11.2, 14.1, 9.8, 12.0])
  })

  it('keeps a blank value that is followed by more values and a final newline', () => {
    const ds = buildDataset([{ name: 'X.csv', text: x5 }, { name: 'y.csv', text: 'protein\n11.2\n14.1\n9.8\n\n12.0\n' }])
    expect(Array.from(ds.y)).toEqual([11.2, 14.1, 9.8, NaN, 12.0])
  })

  it('does not turn trailing newlines of the spectra and target files into samples', () => {
    const ds = buildDataset([{ name: 'X.csv', text: `${x5}\n\n` }, { name: 'y.csv', text: 'protein\n11.2\n10.7\n14.1\n9.8\n12.0\n\n\n' }])
    expect(ds.nSamples).toBe(5)
    expect(Array.from(ds.y)).toEqual([11.2, 10.7, 14.1, 9.8, 12.0])
  })
})

describe('missing values in the spectra', () => {
  it.each(missingTokens)('reads %j in a spectrum as NaN without shifting the sample', (token) => {
    const x = `1000;1010;1020\n0.10;${token};0.15\n${token};0.13;0.16\n0.09;0.11;0.14`
    const ds = buildDataset([{ name: 'X.csv', text: x }, { name: 'y.csv', text: 'y\n1.5\n2.5\n3.5' }])
    expect(ds.nSamples).toBe(3)
    expect(ds.axis).toEqual([1000, 1010, 1020])
    expect(Array.from(ds.X)).toEqual([0.10, NaN, 0.15, NaN, 0.13, 0.16, 0.09, 0.11, 0.14])
    expect(Array.from(ds.y)).toEqual([1.5, 2.5, 3.5])
  })

  it('reads an empty spectra cell as NaN', () => {
    const ds = buildDataset([{ name: 'X.csv', text: '1000;1010;1020\n0.10;;0.15\n0.11;0.13;0.16' }])
    expect(Array.from(ds.X)).toEqual([0.10, NaN, 0.15, 0.11, 0.13, 0.16])
  })

  it('does not take a headerless first spectrum that starts with a missing value for a header', () => {
    const ds = buildDataset([{ name: 'X.csv', text: 'NA;0.12;0.15\n0.11;0.13;0.16\n0.09;0.11;0.14' }])
    expect(ds.nSamples).toBe(3)
    expect(Array.from(ds.X.slice(0, 3))).toEqual([NaN, 0.12, 0.15])
  })
})

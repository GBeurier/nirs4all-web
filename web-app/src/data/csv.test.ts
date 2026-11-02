import { describe, expect, it } from 'vitest'
import { isMissingToken, parseCsv } from './csv'

const MISSING = ['', 'NA', 'N/A', 'NaN', 'null', 'None', '-', '?', '#N/A']

describe('isMissingToken', () => {
  it.each(MISSING)('recognises %j', (token) => {
    expect(isMissingToken(token)).toBe(true)
  })

  it.each(['na', 'n/a', 'nan', 'NULL', 'none', 'Na', '#n/a', '  NA  '])('matches %j case-insensitively', (token) => {
    expect(isMissingToken(token)).toBe(true)
  })

  it.each(['0', '1.5', '-1', 'A', 'Nap', 'nano', '--', '??'])('keeps %j as data', (token) => {
    expect(isMissingToken(token)).toBe(false)
  })
})

describe('parseCsv missing values', () => {
  it.each(MISSING.filter((t) => t !== ''))('reads %j in a spectra row as NaN', (token) => {
    const parsed = parseCsv(`1000;1010;1020\n0.1;${token};0.3\n0.4;0.5;0.6`)
    expect(parsed.hasHeader).toBe(false)
    expect(parsed.rows).toHaveLength(3)
    expect(parsed.rows[1]).toEqual([0.1, NaN, 0.3])
    expect(parsed.raw[1][1]).toBe(token)
  })

  it.each(MISSING)('does not take a first data row starting with %j for a header', (token) => {
    const parsed = parseCsv(`${token};0.2;0.3\n0.4;0.5;0.6`)
    expect(parsed.hasHeader).toBe(false)
    expect(parsed.rows).toEqual([[NaN, 0.2, 0.3], [0.4, 0.5, 0.6]])
  })

  it('still finds a text header above rows that start with a missing value', () => {
    const parsed = parseCsv('a;b;c\nNA;0.2;0.3\n0.4;0.5;0.6')
    expect(parsed.hasHeader).toBe(true)
    expect(parsed.header).toEqual(['a', 'b', 'c'])
    expect(parsed.rows).toEqual([[NaN, 0.2, 0.3], [0.4, 0.5, 0.6]])
  })

  it('finds a header above a single-column file whose first value is missing', () => {
    expect(parseCsv('y\nNA\n3\n4')).toMatchObject({ hasHeader: true, header: ['y'], rows: [[NaN], [3], [4]] })
    expect(parseCsv('y\n\n3\n4')).toMatchObject({ hasHeader: true, header: ['y'], rows: [[NaN], [3], [4]] })
  })

  it('keeps a headerless single-column file with a missing first value as data', () => {
    expect(parseCsv('NA\n10\n20')).toMatchObject({ hasHeader: false, rows: [[NaN], [10], [20]] })
  })

  it('does not read a text label file with a missing label as having a header', () => {
    const parsed = parseCsv('A\nNA\nB\nA')
    expect(parsed.hasHeader).toBe(false)
    expect(parsed.raw).toEqual([['A'], ['NA'], ['B'], ['A']])
  })
})

describe('parseCsv blank lines', () => {
  it('keeps an interior blank line of a single-column file as a missing value', () => {
    const parsed = parseCsv('y\n10\n\n30\n40')
    expect(parsed.rows).toEqual([[10], [NaN], [30], [40]])
    expect(parsed.raw).toEqual([['10'], [''], ['30'], ['40']])
  })

  it('keeps consecutive and whitespace-only blank lines of a headerless single-column file', () => {
    expect(parseCsv('10\n\n  \n40\n50').rows).toEqual([[10], [NaN], [NaN], [40], [50]])
  })

  it.each(['10\n20\n', '10\n20\n\n\n', '10\r\n20\r\n', '10\r\n20\r\n\r\n', '10\n20\n  \n'])('does not turn the end of file in %j into a row', (text) => {
    expect(parseCsv(text).rows).toEqual([[10], [20]])
  })

  it('does not turn the end of a file with a header into a row', () => {
    expect(parseCsv('y\n10\n20\n\n').rows).toEqual([[10], [20]])
  })

  it('still skips blank lines of a multi-column file', () => {
    expect(parseCsv('a;b\n1;2\n\n3;4\n\n').rows).toEqual([[1, 2], [3, 4]])
  })

  it('returns an empty table for a file of blank lines', () => {
    expect(parseCsv('\n\n').rows).toEqual([])
  })
})

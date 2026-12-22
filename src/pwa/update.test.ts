import { describe, expect, it } from 'vitest'
import { nextStep, type Moment, type Pending } from './update.ts'

const calm = { touched: false, sheetOpen: false }
const tapped = { touched: true, sheetOpen: false }
const typing = { touched: true, sheetOpen: true }
const sheetUntouched = { touched: false, sheetOpen: true }

describe('when a new version takes over', () => {
  it('does nothing while there is nothing new', () => {
    for (const moment of ['found', 'front'] satisfies Moment[]) expect(nextStep('none', moment, calm)).toBe('wait')
  })

  it('takes over at launch, before anything is touched', () => {
    expect(nextStep('waiting', 'found', calm)).toBe('activate')
  })

  it('waits when it is found after a tap, even with no sheet open', () => {
    expect(nextStep('waiting', 'found', tapped)).toBe('wait')
  })

  it('takes over when the app comes back to the front with no sheet open', () => {
    expect(nextStep('waiting', 'front', tapped)).toBe('activate')
    expect(nextStep('waiting', 'front', calm)).toBe('activate')
  })

  it('never takes over with a sheet open, typed in or not', () => {
    for (const pending of ['waiting', 'reload'] satisfies Pending[]) {
      for (const moment of ['found', 'front'] satisfies Moment[]) {
        expect(nextStep(pending, moment, typing)).toBe('wait')
        expect(nextStep(pending, moment, sheetUntouched)).toBe('wait')
      }
    }
  })

  it('reloads a page another tab updated under it, at the same safe moments', () => {
    expect(nextStep('reload', 'found', tapped)).toBe('wait')
    expect(nextStep('reload', 'front', tapped)).toBe('reload')
    expect(nextStep('reload', 'found', calm)).toBe('reload')
  })
})

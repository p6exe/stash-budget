import { describe, expect, it } from 'vitest'
import { parseTab } from './tabs.ts'

describe('parseTab', () => {
  it('opens envelopes when there is no hash', () => {
    expect(parseTab('')).toBe('envelopes')
  })

  it('opens overview for #overview', () => {
    expect(parseTab('#overview')).toBe('overview')
  })

  it.each(['#', '#nope', '#/overview', '#Overview', '#overview/', '#envelopes'])('falls back to envelopes for %j', (hash) => {
    expect(parseTab(hash)).toBe('envelopes')
  })
})

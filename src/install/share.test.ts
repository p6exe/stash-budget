import { afterEach, describe, expect, it, vi } from 'vitest'
import { shareAddress, shareStash } from './share.ts'

describe('the shared address', () => {
  it.each([
    'https://p6exe.github.io/stash-budget/',
    'https://p6exe.github.io/stash-budget/#overview',
    'https://p6exe.github.io/stash-budget/?seed=1#overview',
    'https://p6exe.github.io/stash-budget/index.html?x',
  ])('from %s is the app and nothing else', (here) => {
    expect(shareAddress('/stash-budget/', here)).toBe('https://p6exe.github.io/stash-budget/')
  })
})

describe('share stash', () => {
  afterEach(() => vi.unstubAllGlobals())
  const phone = (share?: (data: ShareData) => Promise<void>, writeText = vi.fn<(text: string) => Promise<void>>(async () => {})) => {
    vi.stubGlobal('navigator', { share, clipboard: { writeText } })
    return writeText
  }

  it('shares the address and the title only', async () => {
    const share = vi.fn<(data: ShareData) => Promise<void>>(async () => {})
    phone(share)
    expect(await shareStash('https://x/')).toBe('shared')
    expect(share.mock.calls).toEqual([[{ title: 'Stash', url: 'https://x/' }]])
  })

  it('leaves a cancelled share alone', async () => {
    const copied = phone(() => Promise.reject(new DOMException('', 'AbortError')))
    expect(await shareStash('https://x/')).toBe('cancelled')
    expect(copied).not.toHaveBeenCalled()
  })

  it('copies the link without a share sheet, or when it fails', async () => {
    for (const share of [undefined, () => Promise.reject(new DOMException('', 'NotAllowedError'))]) {
      const copied = phone(share)
      expect(await shareStash('https://x/')).toBe('copied')
      expect(copied).toHaveBeenCalledWith('https://x/')
    }
  })

  it('throws when the link could not be copied either', async () => {
    phone(undefined, vi.fn(() => Promise.reject(new Error('no'))))
    await expect(shareStash('https://x/')).rejects.toThrow()
  })
})

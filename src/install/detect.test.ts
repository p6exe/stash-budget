import { describe, expect, it } from 'vitest'
import { installPlace, type InstallEnv } from './detect.ts'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
const IPADOS_DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15'
const MAC = IPADOS_DESKTOP
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const env = (userAgent: string, more: Partial<InstallEnv> = {}): InstallEnv => ({ userAgent, maxTouchPoints: 0, displayStandalone: false, navigatorStandalone: undefined, ...more })

describe('installPlace', () => {
  it('is installed when opened from the Home Screen, by either sign', () => {
    expect(installPlace(env(IPHONE, { maxTouchPoints: 5, navigatorStandalone: true }))).toBe('installed')
    expect(installPlace(env(IPHONE, { maxTouchPoints: 5, displayStandalone: true, navigatorStandalone: false }))).toBe('installed')
    expect(installPlace(env(ANDROID, { maxTouchPoints: 5, displayStandalone: true }))).toBe('installed')
  })

  it('is a Safari tab on an iPhone or an iPad that is not installed', () => {
    expect(installPlace(env(IPHONE, { maxTouchPoints: 5, navigatorStandalone: false }))).toBe('ios-safari')
    expect(installPlace(env(IPAD, { maxTouchPoints: 5, navigatorStandalone: false }))).toBe('ios-safari')
  })

  it('knows an iPad that says it is a Mac by its touch screen', () => {
    expect(installPlace(env(IPADOS_DESKTOP, { maxTouchPoints: 5, navigatorStandalone: false }))).toBe('ios-safari')
    expect(installPlace(env(MAC, { maxTouchPoints: 0, navigatorStandalone: false }))).toBe('other')
  })

  it('is somewhere else on Android and on a computer', () => {
    expect(installPlace(env(ANDROID, { maxTouchPoints: 5 }))).toBe('other')
    expect(installPlace(env(WINDOWS))).toBe('other')
  })
})

// Light or dark, a palette for each, and a preview of both. Every change is the app's theme at once,
// saved in localStorage by the theme module, never in the budget.
import { useId, type CSSProperties } from 'react'
import { toCents } from '../budget/money.ts'
import { useBudget } from '../budget/useBudget.ts'
import controls from '../shell/controls.module.css'
import { MODES, readSide, type Appearance, type PaletteId } from '../theme/appearance.ts'
import { parseHex } from '../theme/color.ts'
import { setAppearance, useAppearance } from '../theme/live.ts'
import { PRESET_IDS, PRESETS, SCHEMES, sideVars, type Scheme } from '../theme/palette.ts'
import styles from './Settings.module.css'
import { MODE_WORDS, nudgeWords } from './words.ts'

const PALETTES: readonly PaletteId[] = [...PRESET_IDS, 'custom']
const PREVIEW_LEFT = toCents(12000)

export function AppearanceSettings() {
  const appearance = useAppearance()
  return (
    <div className={styles.card}>
      <div className={styles.field}>
        <Segments label="light or dark" name="mode" options={MODES} value={appearance.mode} words={(mode) => MODE_WORDS[mode]} onChange={(mode) => setAppearance({ ...appearance, mode })} />
      </div>
      {SCHEMES.map((scheme) => (
        <PalettePicker key={scheme} appearance={appearance} scheme={scheme} />
      ))}
      <Preview appearance={appearance} />
    </div>
  )
}

type SegmentsProps<T extends string | number> = {
  readonly label: string
  readonly name: string
  readonly options: readonly T[]
  readonly value: T
  readonly words: (option: T) => string
  readonly onChange: (option: T) => void
}

export function Segments<T extends string | number>({ label, name, options, value, words, onChange }: SegmentsProps<T>) {
  const labelId = useId()
  return (
    <>
      <span id={labelId} className={styles.label}>
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={labelId} className={styles.segments} style={{ '--count': options.length } as CSSProperties}>
        {options.map((option) => (
          <label key={option} className={styles.segment}>
            <input type="radio" name={name} value={option} checked={option === value} onChange={() => onChange(option)} />
            {words(option)}
          </label>
        ))}
      </div>
    </>
  )
}

function PalettePicker({ appearance, scheme }: { appearance: Appearance; scheme: Scheme }) {
  const side = appearance[scheme]
  const labelId = useId()
  const hintId = useId()
  const custom = readSide({ ...side, palette: 'custom' }, scheme)
  const change = (palette: PaletteId, color = side.custom) => setAppearance({ ...appearance, [scheme]: { palette, custom: color } })
  const swatch = (palette: PaletteId) => {
    const tokens = palette === 'custom' ? custom.tokens : PRESETS[palette][scheme]
    return { '--swatch': tokens.accent, '--swatch-ground': tokens.bg } as CSSProperties
  }
  return (
    <div className={styles.field}>
      <span id={labelId} className={styles.label}>
        {scheme} palette
      </span>
      <div role="radiogroup" aria-labelledby={labelId} className={styles.swatches}>
        {PALETTES.map((palette) => (
          <label key={palette} className={styles.swatchOption}>
            <input type="radio" name={`${scheme}-palette`} value={palette} checked={side.palette === palette} onChange={() => change(palette)} />
            <span className={styles.swatch} style={swatch(palette)} aria-hidden="true" />
            {palette}
          </label>
        ))}
      </div>
      {side.palette === 'custom' && (
        <>
          <label className={styles.picker}>
            <span>{scheme} accent</span>
            <input
              type="color"
              className={styles.color}
              value={side.custom}
              aria-describedby={hintId}
              onChange={(e) => {
                const color = parseHex(e.target.value)
                if (color) change('custom', color)
              }}
            />
          </label>
          <p id={hintId} className={controls.hint} role="status">
            {custom.nudged && (
              <>
                {nudgeWords(scheme)}: <span className={styles.used} style={swatch('custom')} aria-hidden="true" />
                {custom.tokens.accent}
              </>
            )}
          </p>
        </>
      )}
    </div>
  )
}

/** A tile and a button in each side's own colors, so the side not on screen can be judged too. */
function Preview({ appearance }: { appearance: Appearance }) {
  const { format } = useBudget()
  return (
    <div className={styles.field}>
      <span className={styles.label}>preview</span>
      <div className={styles.previews}>
        {SCHEMES.map((scheme) => (
          <div key={scheme} role="img" aria-label={`${scheme} preview`} className={styles.preview} style={sideVars(readSide(appearance[scheme], scheme).tokens, scheme) as CSSProperties}>
            <div className={styles.previewTile}>
              <span className={styles.previewName}>groceries</span>
              <span className={styles.previewLeft}>{format(PREVIEW_LEFT)} left</span>
              <span className={styles.previewTrack}>
                <span className={styles.previewFill} />
              </span>
            </div>
            <span className={styles.previewButton}>stuff</span>
          </div>
        ))}
      </div>
    </div>
  )
}

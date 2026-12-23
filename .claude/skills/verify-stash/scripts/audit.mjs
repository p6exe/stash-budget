// What the accessibility walk measures on one surface: the open sheet, or the page when there is none.
// Everything here runs inside the page.

/** Scrolls and focuses nothing. Returns a list of problems in words. */
export function measureSurface({ exceptions, ellipsis }) {
  const dialog = document.querySelector('dialog[open]')
  const root = dialog ?? document.body
  const problems = []
  const styleOf = (el) => getComputedStyle(el)
  const isShown = (el) => {
    if (!el.checkVisibility({ visibilityProperty: true })) return false
    const { width, height } = el.getBoundingClientRect()
    return width > 1 && height > 1
  }
  const isSpoken = (el) => !el.closest('[aria-hidden="true"], [inert]')
  const spoken = (el) => {
    if (el.nodeType === Node.TEXT_NODE) return el.data
    if (el.nodeType !== Node.ELEMENT_NODE || el.getAttribute('aria-hidden') === 'true') return ''
    if (el.tagName === 'IMG') return el.alt
    return [...el.childNodes].map(spoken).join(' ')
  }
  const labelsOf = (el) => (el.getAttribute('aria-labelledby') ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id))
  const nameOf = (el) =>
    (labelsOf(el).map((label) => label && spoken(label)).join(' ') || el.getAttribute('aria-label') || [...(el.labels ?? [])].map(spoken).join(' ') || (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) ? '' : spoken(el)))
      .replace(/\s+/g, ' ')
      .trim()
  const called = (el) => `${el.tagName.toLowerCase()} "${nameOf(el) || el.className}"`

  // ---- names, targets and labels ---------------------------------------------------------
  const controls = [...root.querySelectorAll('button, a[href], input, select, textarea, summary, [role="button"], [tabindex="0"]')].filter((el) => {
    // A see-through input is pressed through the label drawn around it.
    const shown = el.labels?.[0] && el.tagName === 'INPUT' ? el.labels[0] : el
    return isShown(shown) && isSpoken(el)
  })
  const targets = []
  for (const el of controls) {
    const name = nameOf(el)
    if (!/[\p{L}\p{N}]/u.test(name)) problems.push(`no name in words: ${called(el)}`)
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && !name) problems.push(`no label: ${called(el)}`)
    const boxes = [el, ...(el.labels ?? [])].map((box) => box.getBoundingClientRect())
    const width = Math.max(...boxes.map((b) => b.width))
    const height = Math.max(...boxes.map((b) => b.height))
    const isInline = el.tagName === 'A' && el.closest('p') && styleOf(el).display === 'inline'
    const allowed = exceptions.some(({ selector, width: w, height: h }) => el.matches(selector) && width >= w && height >= h)
    if (!isInline && !allowed && (width < 43.9 || height < 43.9)) problems.push(`small target ${width.toFixed(1)}x${height.toFixed(1)}: ${called(el)}`)
    targets.push(el)
  }

  // ---- headings ----------------------------------------------------------------------------
  const ones = [...document.querySelectorAll('h1')].filter(isShown).length
  if (ones !== 1) problems.push(`${ones} h1 headings`)
  let last = dialog ? 1 : 0
  for (const heading of root.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
    if (!isSpoken(heading) || heading.closest('.confetti')) continue
    const level = Number(heading.tagName[1])
    if (level > last + 1) problems.push(`heading jumps from h${last} to h${level}: "${heading.textContent}"`)
    last = level
  }

  // ---- layout ------------------------------------------------------------------------------
  const wide = document.documentElement.clientWidth
  const isHidden = (el) => styleOf(el).clipPath !== 'none' || Boolean(el.closest('svg svg *'))
  for (const el of [document.documentElement, dialog].filter(Boolean)) if (el.scrollWidth > el.clientWidth) problems.push(`scrolls sideways: ${el.tagName} ${el.scrollWidth} > ${el.clientWidth}`)
  const texts = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode
    const el = node.parentElement
    // At the default size a row's second line may end in "…". Its name says all of it.
    const isShortened = ellipsis && styleOf(el).textOverflow === 'ellipsis' && el.closest('[aria-label]')
    if (isShortened) continue
    if (!node.data.trim() || !isShown(el) || isHidden(el) || el.closest('option, script, style, [popover]')) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    // Glyph boxes are taller than what is drawn, so half a line's extra height is not an overlap.
    const boxes = [...range.getClientRects()].filter((b) => b.width > 1).map((b) => ({ left: b.left, right: b.right, top: b.top + b.height * 0.22, bottom: b.bottom - b.height * 0.22 }))
    for (const money of node.data.matchAll(/[$€£]?\d[\d,]*\.\d\d/g)) {
      range.setStart(node, money.index)
      range.setEnd(node, money.index + money[0].length)
      if (new Set([...range.getClientRects()].map((b) => Math.round(b.top))).size > 1) problems.push(`money broken over two lines: "${money[0]}"`)
    }
    texts.push({ node, el, words: node.data.trim(), boxes })
  }
  for (const { el, words, boxes } of texts) {
    if (boxes.some((b) => b.left < -0.5 || b.right > wide + 0.5)) problems.push(`off the side: "${words}"`)
    const control = el.closest('button, label, a, select')
    if (control) {
      const box = control.getBoundingClientRect()
      if (styleOf(control).display !== 'inline' && boxes.some((b) => b.left < box.left - 0.5 || b.right > box.right + 0.5 || b.top < box.top - 0.5 || b.bottom > box.bottom + 0.5)) problems.push(`spills out of its button: "${words}"`)
    }
    for (let up = el; up && up !== root; up = up.parentElement) {
      const style = styleOf(up)
      if (/auto|scroll/.test(style.overflowY)) break
      if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
      const box = up.getBoundingClientRect()
      if (boxes.some((b) => b.left < box.left - 1 || b.right > box.right + 1 || b.top < box.top - 1 || b.bottom > box.bottom + 1)) {
        problems.push(`cut off: "${words}"`)
        break
      }
    }
  }
  // A name or a note scrolls inside its field as it is typed. Money has to be seen whole.
  for (const field of root.querySelectorAll('input[inputmode]')) {
    if (isShown(field) && field.value && field.scrollWidth > field.clientWidth + 1) problems.push(`cut off in its field: "${field.value}"`)
  }
  // This WebKit draws dates and times as plain fields. An iPhone's own style for them ignores the width
  // they are given, and only shows on a real one, so ask for the style and not the size.
  for (const field of root.querySelectorAll('input[type="date"], input[type="time"]')) if (styleOf(field).appearance !== 'none' && styleOf(field).opacity !== '0') problems.push(`drawn in the iPhone's own style: ${called(field)}`)
  // ---- boxes stay in what holds them ---------------------------------------------------------
  // A real iPhone adds padding and border to a date or time in its own style. Do the same here.
  const swollen = [...root.querySelectorAll('input[type="date"], input[type="time"]')].filter((el) => styleOf(el).appearance !== 'none')
  for (const el of swollen) el.style.boxSizing = 'content-box'
  const isDrawn = (style) => parseFloat(style.borderInlineStartWidth) + parseFloat(style.borderBlockStartWidth) > 0 || !/^(transparent|rgba\(.*, 0\))$/.test(style.backgroundColor)
  for (const el of root.querySelectorAll('*')) {
    const style = styleOf(el)
    const isField = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)
    if (style.opacity === '0' || !isShown(el) || el.closest('svg svg, [popover]') || isHidden(el) || !(isField || el.tagName === 'BUTTON' || isDrawn(style))) continue
    const box = el.getBoundingClientRect()
    const name = `${called(el)} ${Math.round(box.left)}..${Math.round(box.right)}`
    if (box.left < -0.5 || box.right > wide + 0.5) problems.push(`box off the side: ${name} of ${wide}`)
    if (/absolute|fixed/.test(style.position)) continue
    for (let up = el.parentElement; up && up !== root; up = up.parentElement) {
      const held = styleOf(up)
      const isCard = isDrawn(held)
      if (!isCard && !(isField && up === el.parentElement)) continue
      const outer = up.getBoundingClientRect()
      // A field keeps inside the padding too, so its edge lines up with everything else in the card.
      const [start, end] = isField ? [parseFloat(held.paddingLeft), parseFloat(held.paddingRight)] : [0, 0]
      if (box.left < outer.left + start - 1 || box.right > outer.right - end + 1) problems.push(`sticks out sideways: ${name} in ${Math.round(outer.left + start)}..${Math.round(outer.right - end)}`)
      if (!/auto|scroll/.test(held.overflowY) && (box.top < outer.top - 1 || box.bottom > outer.bottom + 1)) problems.push(`sticks out up or down: ${name}`)
      if (isCard) break
    }
  }
  for (const el of swollen) el.style.boxSizing = ''
  // Only things that scroll together can be compared.
  const scrollerOf = (el) => {
    for (let up = el; up; up = up.parentElement) if (up === dialog || /auto|scroll/.test(styleOf(up).overflowY) || styleOf(up).position === 'fixed') return up
    return document.documentElement
  }
  for (const text of texts) text.scroller = scrollerOf(text.el)
  for (let i = 0; i < texts.length; i++)
    for (let j = i + 1; j < texts.length; j++) {
      const [a, b] = [texts[i], texts[j]]
      if (a.scroller !== b.scroller) continue
      if (a.boxes.some((p) => b.boxes.some((q) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1.5 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1.5))) problems.push(`overlap: "${a.words}" and "${b.words}"`)
    }

  window.__audited = targets
  return { problems: [...new Set(problems)], controls: controls.length }
}

/** Brings every control into view and asks what is on top of its middle: itself, or something covering it. */
export function reachEverything() {
  const covered = []
  const scrollers = [document.documentElement, ...document.querySelectorAll('dialog[open], dialog[open] *')].filter((el) => el.scrollHeight > el.clientHeight)
  const were = scrollers.map((el) => el.scrollTop)
  for (const el of window.__audited) {
    const target = el.labels?.[0] && el.tagName === 'INPUT' && getComputedStyle(el).opacity === '0' ? el.labels[0] : el
    const isClear = () => {
      const { left, top, width, height } = target.getBoundingClientRect()
      const isHit = (at) => {
        const hit = document.elementFromPoint(left + width / 2, top + height * at)
        return hit !== null && (target.contains(hit) || el.contains(hit) || hit.contains(target) && hit.tagName === 'LABEL')
      }
      // A row several lines tall can be tapped anywhere on it.
      return height > 120 ? [0.25, 0.5, 0.75].some(isHit) : [0.25, 0.5, 0.75].every(isHit)
    }
    const tries = ['nearest', 'center', 'end', 'start']
    if (!tries.some((block) => (target.scrollIntoView({ block, behavior: 'instant' }), isClear()))) covered.push(el.getAttribute('aria-label') ?? target.textContent)
  }
  scrollers.forEach((el, i) => (el.scrollTop = were[i]))
  return covered
}

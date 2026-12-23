// A closed sheet slides away after it is already gone. The dialog closes and unmounts at once, so
// focus, taps and the page under it never wait; what is seen leaving is a copy that nothing can
// press, focus or read.
import styles from './SheetDialog.module.css'

/** Call while `dialog` is still open, right before it closes for good. */
export function slideAway(dialog: HTMLDialogElement): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const copy = document.createElement('div')
  copy.className = `${styles.sheet} ${styles.leaving}`
  copy.inert = true
  copy.setAttribute('aria-hidden', 'true')
  for (const child of dialog.children) copy.append(child.cloneNode(true))
  for (const el of copy.querySelectorAll('[id], [name]')) {
    el.removeAttribute('id')
    // A copied radio in the same group would untick the real one.
    el.removeAttribute('name')
  }
  document.body.append(copy)
  copy.scrollTop = dialog.scrollTop
  const bodies = [dialog, copy].map((el) => el.querySelector(`.${styles.body}`))
  if (bodies[0] && bodies[1]) bodies[1].scrollTop = bodies[0].scrollTop
  void Promise.allSettled(copy.getAnimations().map((animation) => animation.finished)).then(() => copy.remove())
}

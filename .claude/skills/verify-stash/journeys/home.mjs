// Feature: home (see ../features/home.md)
// The app opens on a phone and shows the Stash name and tagline.
export default async function ({ page, url, shot, aria, check }) {
  await page.goto(url)
  const heading = page.getByRole('heading', { level: 1, name: 'stash' })
  await heading.waitFor()
  check(await heading.isVisible(), 'heading "stash" is visible')
  check(await page.getByText('envelope budgeting, coming soon.').isVisible(), 'tagline is visible')
  check((await page.title()) === 'Stash', 'document title is "Stash"')
  const box = await heading.boundingBox()
  const viewport = page.viewportSize()
  check(box && box.x >= 0 && box.x + box.width <= viewport.width, 'heading fits inside the phone width')
  await aria('home')
  await shot('home')
}

// Getting a file off the phone: a calendar file to Calendar, a backup to Files. Nobody has proved yet
// what a Home Screen app on an iPhone does with an .ics, so a calendar file has two paths, and
// AddToCalendar picks which one is the button.
//   share   the share sheet with the file, where it takes files, else a plain download
//   open    the file put in Cache Storage and opened at its own url, which the service worker answers

/** Cache Storage's name for the files, which the service worker's /calendar/*.ics route reads. */
export const CALENDAR_CACHE = 'stash-calendar'

export type Delivered = 'shared' | 'cancelled' | 'downloaded' | 'opened'

const fileOf = (text: string, name: string) => new File([text], `stash-${name}.ics`, { type: 'text/calendar' })

/** `name` is only the file's name, which a url never carries. */
export function shareCalendar(text: string, name: string): Promise<Delivered> {
  return shareFile(fileOf(text, name))
}

/** Whether the share sheet takes files here, so a button can say what to pick in it. */
export function canShareFiles(): boolean {
  return Boolean(navigator.canShare?.({ files: [new File([''], 'stash.json', { type: 'application/json' })] }))
}

/** The share sheet with `file`, where it takes files, else a plain download. */
export async function shareFile(file: File): Promise<Delivered> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      throw error
    }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
  return 'downloaded'
}

/** Only while a service worker controls the page, which is what answers the url. */
export function canOpenDirectly(): boolean {
  return Boolean(navigator.serviceWorker?.controller) && 'caches' in window
}

/** The url the file is opened at. `slug` is a random id, never anything the person typed. */
export function calendarUrl(slug: string): string {
  return new URL(`${import.meta.env.BASE_URL}calendar/${encodeURIComponent(slug)}.ics`, location.origin).href
}

export async function openCalendar(text: string, slug: string): Promise<Delivered> {
  const url = calendarUrl(slug)
  const cache = await caches.open(CALENDAR_CACHE)
  await cache.put(url, new Response(text, { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } }))
  location.assign(url)
  return 'opened'
}

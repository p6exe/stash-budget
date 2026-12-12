import styles from './EmptyState.module.css'

export function EmptyState({ art, title, body }: { art: string; title?: string; body: string }) {
  return (
    <div className={styles.empty}>
      <div className={styles.art} aria-hidden="true">
        {art}
      </div>
      {title && <h2 className={styles.title}>{title}</h2>}
      <p className={styles.body}>{body}</p>
    </div>
  )
}

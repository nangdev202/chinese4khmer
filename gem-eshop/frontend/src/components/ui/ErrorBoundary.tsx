import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

type ErrorBoundaryProps = { children: ReactNode }
type ErrorBoundaryState = { error: Error | null }

/** True when a lazily loaded page chunk is gone, usually because a new version was deployed. */
function isChunkLoadError(error: Error) {
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i
    .test(error.message)
}

/**
 * Catches render errors so one broken component shows a recovery screen instead of a blank page.
 * Rendered outside LanguageProvider on purpose (it must work even if that fails), so the copy is bilingual.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI error', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    const outdated = isChunkLoadError(error)
    return (
      <main className="account-shell">
        <div className="page-width error-boundary">
        <section className="account-card utility-empty" role="alert">
          <h1>{outdated ? 'A new version is available' : 'Something went wrong'}</h1>
          <p>
            {outdated
              ? 'Reload the page to get the latest version of the store.'
              : 'Please reload the page. If this keeps happening, contact support.'}
          </p>
          <p lang="km">{outdated ? 'សូមផ្ទុកទំព័រឡើងវិញ ដើម្បីទទួលបានកំណែថ្មី។' : 'មានបញ្ហាបច្ចេកទេស។ សូមផ្ទុកទំព័រឡើងវិញ។'}</p>
          <button className="button button-dark" onClick={() => window.location.reload()} type="button">
            Reload / ផ្ទុកឡើងវិញ
          </button>
        </section>
        </div>
      </main>
    )
  }
}

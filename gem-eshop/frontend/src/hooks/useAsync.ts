import { useCallback, useEffect, useState } from 'react'

type AsyncState<T> = { data?: T; error?: string; loading: boolean }

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong'
}

/**
 * Runs `load` on mount and whenever `key` changes (stringify filters into it), ignoring stale
 * responses. `reload()` runs it again; `setData` applies an update returned by a mutation.
 */
export function useAsync<T>(load: () => Promise<T>, key: string) {
  const [state, setState] = useState<AsyncState<T>>({ loading: true })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let active = true
    // Promise.resolve().then defers the loading flag out of the effect body.
    void Promise.resolve()
      .then(() => {
        if (active) setState((current) => ({ ...current, loading: true, error: undefined }))
        return load()
      })
      .then((data) => {
        if (active) setState({ data, loading: false })
      })
      .catch((error: unknown) => {
        if (active) setState((current) => ({ ...current, error: message(error), loading: false }))
      })
    return () => {
      active = false
    }
    // `load` is recreated every render; `key` captures what it depends on.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version])

  const reload = useCallback(() => setVersion((current) => current + 1), [])
  const setData = useCallback((data: T) => setState((current) => ({ ...current, data })), [])
  return { ...state, reload, setData }
}

/** Wraps a mutation with pending/error state. */
export function useAction() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const run = useCallback(async <T,>(action: () => Promise<T>): Promise<T | undefined> => {
    setPending(true)
    setError('')
    try {
      return await action()
    } catch (actionError) {
      setError(message(actionError))
      return undefined
    } finally {
      setPending(false)
    }
  }, [])
  return { pending, error, setError, run }
}

import { useEffect, useRef, useState } from 'react'
import type { PositionEval } from './analysis.ts'
import { Engine } from './engine.ts'

const DEPTH = 14

type Status = 'loading' | 'ready' | 'error'

export function useAnalysis(fens: string[], focus: string[]) {
  const [cache, setCache] = useState<ReadonlyMap<string, PositionEval>>(() => new Map())
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState('')
  const focusRef = useRef(focus)
  const wakeRef = useRef<() => void>(undefined)
  const focusKey = focus.join('\n')

  useEffect(() => {
    focusRef.current = focusKey.split('\n')
    wakeRef.current?.()
  }, [focusKey])

  useEffect(() => {
    const engine = new Engine()
    const done = new Map<string, PositionEval>()
    let cancelled = false

    ;(async () => {
      try {
        await engine.init()
        while (!cancelled) {
          const fen = focusRef.current.find((f) => !done.has(f)) ?? fens.find((f) => !done.has(f))
          if (fen === undefined) {
            await new Promise<void>((resolve) => (wakeRef.current = resolve))
            continue
          }
          done.set(fen, await engine.analyze(fen, DEPTH))
          if (cancelled) break
          setCache(new Map(done))
          setStatus('ready')
        }
      } catch (e) {
        if (cancelled) return
        setError((e as Error).message)
        setStatus('error')
      }
    })()

    return () => {
      cancelled = true
      wakeRef.current?.()
      engine.terminate()
    }
  }, [fens])

  return { cache, status, error }
}

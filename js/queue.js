import { Engine } from './engine.js?v=20261216-3'

const DEPTH = 14

export function analyzeGame(fens, { onResult, onError }) {
  const engine = new Engine()
  const cache = new Map()
  let focus = [fens[0]]
  let wake = null
  let cancelled = false

  ;(async () => {
    try {
      await engine.init()
      while (!cancelled) {
        const fen = focus.find((f) => !cache.has(f)) ?? fens.find((f) => !cache.has(f))
        if (fen === undefined) {
          await new Promise((resolve) => (wake = resolve))
          continue
        }
        const result = await engine.analyze(fen, DEPTH)
        if (cancelled) break
        cache.set(fen, result)
        onResult()
      }
    } catch (e) {
      if (cancelled) return
      cancelled = true
      engine.terminate()
      onError(e.message)
    }
  })()

  return {
    cache,
    setFocus(list) {
      focus = list
      wake?.()
    },
    stop() {
      cancelled = true
      wake?.()
      engine.terminate()
    },
  }
}

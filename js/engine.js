import { parseScore } from './analysis.js?v=20261216-3'

const ENGINE_URL = new URL('../stockfish/stockfish-19-lite-single.js', import.meta.url)
const INIT_TIMEOUT_MS = 15_000
const SEARCH_TIMEOUT_MS = 60_000

export class Engine {
  #worker = new Worker(ENGINE_URL)
  #waiters = new Set()
  #busy = false

  constructor() {
    this.#worker.onmessage = (e) => {
      if (typeof e.data === 'string') for (const w of [...this.#waiters]) w.onLine(e.data)
    }
    this.#worker.onerror = (e) => this.#failAll(`Stockfish a planté${e.message ? ` : ${e.message}` : '.'}`)
    this.#worker.onmessageerror = () => this.#failAll('Message illisible reçu de Stockfish.')
  }

  #failAll(message) {
    const err = new Error(message)
    for (const w of [...this.#waiters]) w.fail(err)
  }

  #wait(handle, ms) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => w.fail(new Error('Stockfish ne répond pas.')), ms)
      const w = {
        onLine: (line) => {
          const r = handle(line)
          if (r === undefined) return
          clearTimeout(timer)
          this.#waiters.delete(w)
          resolve(r)
        },
        fail: (e) => {
          clearTimeout(timer)
          this.#waiters.delete(w)
          reject(e)
        },
      }
      this.#waiters.add(w)
    })
  }

  #send(cmd) {
    this.#worker.postMessage(cmd)
  }

  async init() {
    const uciok = this.#wait((l) => (l === 'uciok' ? true : undefined), INIT_TIMEOUT_MS)
    this.#send('uci')
    await uciok
    this.#send('setoption name MultiPV value 1')
    const readyok = this.#wait((l) => (l === 'readyok' ? true : undefined), INIT_TIMEOUT_MS)
    this.#send('isready')
    await readyok
  }

  analyze(fen, depth) {
    if (this.#busy) return Promise.reject(new Error('Une analyse est déjà en cours.'))
    this.#busy = true
    const whiteToMove = fen.split(' ')[1] === 'w'
    let score = 0
    const result = this.#wait((line) => {
      const s = parseScore(line, whiteToMove)
      if (s !== null) score = s
      if (!line.startsWith('bestmove')) return undefined
      const best = line.split(' ')[1]
      return { score, best: best && best !== '(none)' ? best : null }
    }, SEARCH_TIMEOUT_MS)
    this.#send(`position fen ${fen}`)
    this.#send(`go depth ${depth}`)
    return result.finally(() => {
      this.#busy = false
    })
  }

  terminate() {
    this.#worker.terminate()
    this.#failAll('Stockfish arrêté.')
  }
}

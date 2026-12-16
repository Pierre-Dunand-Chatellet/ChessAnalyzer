import { SAMPLE_PGN, formatScore, labelFor, moveAccuracy, parseGame, tryMove, uciToSan, whitePercent } from './analysis.js?v=20261216-3'
import { createBoard } from './board.js?v=20261216-3'
import { analyzeGame } from './queue.js?v=20261216-3'

const $ = (id) => document.getElementById(id)

const LABELS = {
  Brillant: { sym: '!!', cls: 'bleu' },
  Bon: { sym: '!', cls: 'bleu' },
  Imprécision: { sym: '?!', cls: 'ocre' },
  Erreur: { sym: '?', cls: 'rouge' },
  Gaffe: { sym: '??', cls: 'rouge' },
}
const LABEL_ORDER = Object.keys(LABELS)

let game = null
let analysis = null
let evals = []
let labels = []
let ply = 0
let line = []
let flipped = false
let shownLine = null
let moveButtons = []
let summaryRows = []

const renderBoard = createBoard($('echiquier'), playMove)

function element(tag, className, ...children) {
  const el = document.createElement(tag)
  if (className) el.className = className
  el.append(...children)
  return el
}

function setText(el, text) {
  if (el.textContent !== text) el.textContent = text
}

function badge(label) {
  const sym = element('span', '', LABELS[label].sym)
  sym.ariaHidden = 'true'
  const el = element('span', `badge ${LABELS[label].cls}`, sym, element('span', 'lecteur', label))
  el.title = label
  return el
}

function show(view) {
  for (const id of ['accueil', 'chargement', 'panne', 'analyse']) $(id).hidden = id !== view
}

const moveNo = (m) => `${m.before.split(' ')[5]}${m.color === 'w' ? '.' : '...'}`
const lastPly = () => game.fens.length - 1
const shownMove = () => line.at(-1) ?? (ply > 0 ? game.moves[ply - 1] : null)
const shownFen = () => shownMove()?.after ?? game.fens[0]

function moveTo(nextPly, nextLine = []) {
  ply = Math.max(0, Math.min(lastPly(), nextPly))
  line = nextLine
  const m = shownMove()
  analysis.setFocus(m ? [m.after, m.before] : [shownFen()])
  render()
  scrollToMove()
}

const back = () => (line.length ? moveTo(ply, line.slice(0, -1)) : moveTo(ply - 1))
const forward = () => {
  if (!line.length) moveTo(ply + 1)
}

function playMove(from, to, promotion) {
  const m = tryMove(shownFen(), from, to, promotion)
  if (!m) return
  if (!line.length && m.lan === game.moves[ply]?.lan) moveTo(ply + 1)
  else moveTo(ply, [...line, m])
}

function scrollToMove() {
  const list = $('coups')
  const el = moveButtons[ply - 1]
  if (!el) return
  const top = el.offsetTop - list.firstElementChild.offsetHeight
  const bottom = el.offsetTop + el.offsetHeight - list.clientHeight
  if (top < list.scrollTop) list.scrollTop = top
  else if (bottom > list.scrollTop) list.scrollTop = bottom
}

const known = (header) => (/^[?\s]*$/.test(header ?? '') ? '' : header)

function player(name, elo) {
  return known(elo) ? [name, ' ', element('span', 'douce', `(${elo})`)] : [name]
}

function buildGame() {
  const h = game.headers
  const names = { w: known(h.White) || 'Blancs', b: known(h.Black) || 'Noirs' }
  $('joueurs').replaceChildren(...player(names.w, h.WhiteElo), ' – ', ...player(names.b, h.BlackElo))
  $('infos').textContent = [h.Event, h.Date, h.Result].filter((x) => x && x !== '?' && !x.startsWith('????')).join(', ')

  moveButtons = game.moves.map((m, i) => {
    const el = element('button', 'coup', element('span', '', m.san))
    el.type = 'button'
    el.addEventListener('click', () => moveTo(i + 1))
    return el
  })
  const cells = game.moves[0].color === 'b' ? [element('span', 'vide', '…'), ...moveButtons] : moveButtons
  const rows = []
  for (let i = 0; i < cells.length; i += 2) {
    const number = `${Number(game.fens[0].split(' ')[5]) + i / 2}.`
    rows.push(element('li', '', element('span', 'numero', number), ...cells.slice(i, i + 2)))
  }
  $('liste').replaceChildren(...rows)
  $('coups').scrollTop = 0

  summaryRows = ['w', 'b'].map((color) => {
    const dot = element('span', color === 'w' ? 'point' : 'point noir')
    dot.ariaHidden = 'true'
    const name = element('th', '', dot, names[color])
    name.scope = 'row'
    const accuracy = element('td')
    const counts = LABEL_ORDER.map(() => element('td'))
    return { color, accuracy, counts, row: element('tr', '', name, accuracy, ...counts) }
  })
  $('resume').replaceChildren(...summaryRows.map((s) => s.row))
}

function renderResults() {
  evals = game.fens.map((f) => analysis.cache.get(f))
  labels = game.moves.map((m, i) => labelFor(m, evals[i], evals[i + 1]))

  moveButtons.forEach((el, i) => {
    const label = labels[i]
    if ((el.dataset.label ?? '') === (label ?? '')) return
    el.dataset.label = label
    if (label !== 'Bon') el.append(badge(label))
    el.classList.toggle('faute', label === 'Erreur' || label === 'Gaffe')
  })

  for (const { color, accuracy, counts } of summaryRows) {
    const played = game.moves.flatMap((m, i) => (m.color === color && labels[i] ? [i] : []))
    const total = played.reduce((sum, i) => sum + moveAccuracy(evals[i].score, evals[i + 1].score, color === 'w'), 0)
    accuracy.textContent = played.length ? `${(total / played.length).toFixed(1)} %` : '…'
    counts.forEach((td, k) => {
      const n = played.filter((i) => labels[i] === LABEL_ORDER[k]).length
      td.textContent = n
      td.className = n ? '' : 'douce'
    })
  }

  const analyzed = evals.filter(Boolean).length
  setText(
    $('avancement'),
    analyzed < game.fens.length
      ? `Analyse Stockfish : ${analyzed}/${game.fens.length} positions (profondeur 14)`
      : 'Analyse terminée. Flèches du clavier pour naviguer, glissez ou touchez une pièce pour explorer une variante.',
  )
}

function renderEval(score) {
  const bar = $('evaluation')
  const percent = score === undefined ? 50 : whitePercent(score)
  const text = score === undefined ? '…' : formatScore(score)
  const whiteAhead = (score ?? 0) >= 0
  bar.setAttribute('aria-valuenow', Math.round(percent))
  bar.setAttribute('aria-valuetext', text)
  bar.classList.toggle('retournee', flipped)
  bar.firstElementChild.style.transform = `scaleY(${percent / 100})`
  bar.lastElementChild.className = `${whiteAhead !== flipped ? 'bas' : 'haut'} ${whiteAhead ? 'sur-blanc' : 'sur-noir'}`
  setText(bar.lastElementChild, text.replace(/^[+-]/, '').replace(/(\d\d)\.\d$/, '$1'))
}

function renderLine() {
  if (line === shownLine) return
  shownLine = line
  const hadFocus = $('variante').contains(document.activeElement)
  $('variante').hidden = !line.length
  $('variante-coups').replaceChildren(
    ...line.map((m, i) => {
      const el = element('button', '', `${m.color === 'w' || i === 0 ? `${moveNo(m)} ` : ''}${m.san}`)
      el.type = 'button'
      if (i === line.length - 1) el.setAttribute('aria-current', 'step')
      el.addEventListener('click', () => moveTo(ply, line.slice(0, i + 1)))
      return el
    }),
  )
  if (hadFocus) $('variante-coups').lastElementChild?.focus()
}

function render() {
  const m = shownMove()
  const fen = shownFen()
  const current = analysis.cache.get(fen)
  const previous = m ? analysis.cache.get(m.before) : undefined
  const label = line.length ? labelFor(m, previous, current) : ply > 0 ? labels[ply - 1] : null

  renderBoard({ fen, flipped, from: m?.from, to: m?.to, best: current?.best })
  renderEval(current?.score ?? previous?.score ?? evals.slice(0, ply + 1).findLast(Boolean)?.score)

  $('verdict-badge').hidden = !label
  $('verdict-badge').className = label ? `badge ${LABELS[label].cls}` : 'badge'
  setText($('verdict-badge'), label ? LABELS[label].sym : '')
  setText($('verdict'), m ? label ?? 'Analyse du coup en cours…' : 'Position initiale')
  $('comparaison').hidden = !m
  setText($('joue'), m ? `${moveNo(m)} ${m.san}` : '')
  setText($('meilleur'), previous?.best ? uciToSan(m.before, previous.best) : '…')
  setText($('score'), current ? formatScore(current.score) : '…')
  $('suggestion').hidden = !current?.best
  setText($('suggere'), current?.best ? uciToSan(fen, current.best) : '')

  moveButtons.forEach((el, i) => {
    const active = ply === i + 1
    el.classList.toggle('actif', active)
    el.classList.toggle('quitte', active && line.length > 0)
    if (active && !line.length) el.setAttribute('aria-current', 'step')
    else el.removeAttribute('aria-current')
  })

  const atStart = ply === 0 && !line.length
  $('debut').disabled = atStart
  $('precedent').disabled = atStart
  $('suivant').disabled = ply === lastPly() || line.length > 0
  $('fin').disabled = ply === lastPly() && !line.length
  renderLine()
}

function start(parsed) {
  game = parsed
  ply = 0
  line = []
  flipped = false
  show('chargement')
  analysis = analyzeGame(game.fens, {
    onResult() {
      renderResults()
      render()
      if ($('analyse').hidden) show('analyse')
    },
    onError(message) {
      $('panne-message').textContent = message
      show('panne')
    },
  })
  buildGame()
}

function leave() {
  analysis.stop()
  game = null
  show('accueil')
}

const syncSubmit = () => ($('analyser').disabled = !$('pgn').value.trim())

function showError(message) {
  $('pgn-error').textContent = message
  $('pgn-error').hidden = !message
  $('pgn').setAttribute('aria-invalid', !!message)
  if (message) $('pgn').setAttribute('aria-describedby', 'pgn-error')
  else $('pgn').removeAttribute('aria-describedby')
}

$('pgn').addEventListener('input', syncSubmit)
$('exemple').addEventListener('click', () => {
  $('pgn').value = SAMPLE_PGN
  syncSubmit()
})
$('saisie').addEventListener('submit', (e) => {
  e.preventDefault()
  let parsed
  try {
    parsed = parseGame($('pgn').value)
  } catch (err) {
    showError(err.message)
    return
  }
  showError('')
  start(parsed)
})
$('nouvelle').addEventListener('click', leave)
$('retour').addEventListener('click', leave)
$('debut').addEventListener('click', () => moveTo(0))
$('precedent').addEventListener('click', back)
$('suivant').addEventListener('click', forward)
$('fin').addEventListener('click', () => moveTo(lastPly()))
$('retourner').addEventListener('click', () => {
  flipped = !flipped
  render()
})
$('variante-quitter').addEventListener('click', () => moveTo(ply))

window.addEventListener('keydown', (e) => {
  if ($('analyse').hidden || e.altKey || e.ctrlKey || e.metaKey) return
  const action = { ArrowLeft: back, ArrowRight: forward, Home: () => moveTo(0), End: () => moveTo(lastPly()) }[e.key]
  if (!action) return
  e.preventDefault()
  action()
})

syncSubmit()

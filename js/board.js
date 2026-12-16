import { legalTargets, piecesOn } from './analysis.js?v=20261216-3'

const FILES = 'abcdefgh'
const NAMES = {
  wp: 'pion blanc', wn: 'cavalier blanc', wb: 'fou blanc', wr: 'tour blanche', wq: 'dame blanche', wk: 'roi blanc',
  bp: 'pion noir', bn: 'cavalier noir', bb: 'fou noir', br: 'tour noire', bq: 'dame noire', bk: 'roi noir',
}
const STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const SLIDE_MS = 150
const DRAG_PX = 4
const CELL = 256

const pieceUrl = (piece) => new URL(`../pieces/${piece}.svg`, import.meta.url).href
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

export function createBoard(root, onMove) {
  const arrow = root.querySelector('#fleche')
  const chooser = root.querySelector('#promotion')
  const choices = [...chooser.children]
  let fen = ''
  let flipped = false
  let pieces = new Map()
  let selected = null
  let targets = new Set()
  let press = null
  let skipSlide = false
  let promotion = null
  let focusSquare = 'e2'

  const cells = Array.from({ length: 64 }, (_, i) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = `case ${(i + (i >> 3)) % 2 ? 'sombre' : 'claire'}`
    const rank = document.createElement('span')
    rank.className = 'rangee'
    const file = document.createElement('span')
    file.className = 'colonne'
    const img = document.createElement('img')
    img.className = 'piece'
    img.alt = ''
    img.draggable = false
    img.hidden = true
    if (i % 8 === 0) button.append(rank)
    if (i >= 56) button.append(file)
    button.append(img)
    return { button, rank, file, img }
  })
  root.prepend(...cells.map((c) => c.button))

  const position = (square) => {
    const col = FILES.indexOf(square[0])
    const row = 8 - Number(square[1])
    return flipped ? [7 - col, 7 - row] : [col, row]
  }
  const squareAt = (col, row) => {
    if (col < 0 || col > 7 || row < 0 || row > 7) return null
    return flipped ? `${FILES[7 - col]}${row + 1}` : `${FILES[col]}${8 - row}`
  }
  const cellOf = (square) => {
    const [col, row] = position(square)
    return cells[row * 8 + col]
  }
  const squareUnder = (x, y) => {
    const r = root.getBoundingClientRect()
    return squareAt(Math.floor(((x - r.left) / r.width) * 8), Math.floor(((y - r.top) / r.height) * 8))
  }
  const turn = () => fen.split(' ')[1]
  const isOwn = (square) => pieces.get(square)?.[0] === turn()

  function refresh() {
    cells.forEach(({ button }, i) => {
      const square = squareAt(i % 8, i >> 3)
      const piece = pieces.get(square)
      const target = targets.has(square)
      button.classList.toggle('choisie', square === selected)
      button.classList.toggle('possible', target && !piece)
      button.classList.toggle('prise', target && !!piece)
      button.setAttribute('aria-pressed', square === selected)
      button.setAttribute('aria-label', `${square}, ${NAMES[piece] ?? 'case vide'}${target ? ', coup possible' : ''}`)
      button.tabIndex = square === focusSquare ? 0 : -1
    })
  }

  function select(square) {
    selected = square
    targets = square ? legalTargets(fen, square) : new Set()
    refresh()
  }

  function play(from, to, dropped) {
    if (pieces.get(from)[1] === 'p' && /[18]$/.test(to)) {
      askPromotion(from, to)
      return
    }
    skipSlide = dropped
    select(null)
    onMove(from, to)
    skipSlide = false
  }

  function askPromotion(from, to) {
    const [col, row] = position(to)
    promotion = { from, to, keyboard: root.contains(document.activeElement), pressed: false }
    choices.forEach((button, i) => {
      button.style.gridArea = `${row ? 8 - i : 1 + i} / ${col + 1}`
      button.firstElementChild.src = pieceUrl(turn() + button.value)
    })
    chooser.hidden = false
    choices[0].focus({ preventScroll: true })
  }

  function closePromotion() {
    if (!promotion) return
    if (chooser.contains(document.activeElement)) {
      if (promotion.keyboard) cellOf(focusSquare).button.focus()
      else document.activeElement.blur()
    }
    promotion = null
    chooser.hidden = true
  }

  function activate(square) {
    if (selected && targets.has(square)) play(selected, square, false)
    else select(square !== selected && isOwn(square) ? square : null)
  }

  function slide(before) {
    const free = new Map([...before].filter(([square, piece]) => pieces.get(square) !== piece))
    for (const [square, piece] of pieces) {
      if (before.get(square) === piece) continue
      const { img } = cellOf(square)
      const [col, row] = position(square)
      const [from] = [...free]
        .filter(([, p]) => p === piece)
        .map(([s]) => ({ s, dx: position(s)[0] - col, dy: position(s)[1] - row }))
        .sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))
      if (!from) continue
      free.delete(from.s)
      const start = reducedMotion.matches ? { opacity: 0.2 } : { transform: `translate(${from.dx * 100}%, ${from.dy * 100}%)`, zIndex: 5 }
      const end = reducedMotion.matches ? { opacity: 1 } : { transform: 'none', zIndex: 5 }
      img.animate([start, end], { duration: SLIDE_MS, easing: 'ease' })
    }
  }

  function drawArrow(best) {
    if (!best) {
      arrow.setAttribute('d', '')
      return
    }
    const center = (square) => position(square).map((n) => (n + 0.5) * CELL)
    const [x1, y1] = center(best.slice(0, 2))
    const [x2, y2] = center(best.slice(2, 4))
    const dx = x2 - x1
    const dy = y2 - y1
    const knight = Math.abs(dx * dy) === 2 * CELL * CELL
    const corner = Math.abs(dx) < Math.abs(dy) ? [x1, y2] : [x2, y1]
    const [fx, fy] = knight ? corner : [x1, y1]
    const keep = 1 - CELL / 8 / Math.hypot(x2 - fx, y2 - fy)
    const tip = [fx + (x2 - fx) * keep, fy + (y2 - fy) * keep]
    arrow.setAttribute('d', `M${x1},${y1} ${knight ? `L${corner} ` : ''}L${tip}`)
  }

  function endDrag() {
    press?.ghost?.remove()
    root.querySelector('.survolee')?.classList.remove('survolee')
    root.querySelector('.soulevee')?.classList.remove('soulevee')
    press = null
  }

  function cancel() {
    endDrag()
    closePromotion()
    select(null)
  }

  chooser.addEventListener('pointerdown', (e) => {
    e.stopPropagation()
    promotion.pressed = true
  })
  chooser.addEventListener('click', (e) => {
    if (!promotion || (e.detail && !promotion.pressed)) return
    const { from, to } = promotion
    const choice = e.target.closest('button')?.value
    cancel()
    if (choice) onMove(from, to, choice)
  })
  chooser.addEventListener('keydown', (e) => {
    const step = STEPS[e.key]
    if (!step || e.altKey || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    e.stopPropagation()
    const down = step[0] + step[1]
    const reversed = choices[0].style.gridRowStart === '8' && step[1]
    choices[(choices.indexOf(document.activeElement) + (reversed ? -down : down) + 4) % 4].focus()
  })

  root.addEventListener('pointerdown', (e) => {
    if (press || e.button !== 0 || !e.isPrimary) return
    const square = squareUnder(e.clientX, e.clientY)
    if (!square) return
    document.activeElement?.blur()
    press = { id: e.pointerId, square, x: e.clientX, y: e.clientY, own: isOwn(square), again: square === selected, ghost: null }
    root.setPointerCapture(e.pointerId)
    if (press.own && !press.again) select(square)
  })

  root.addEventListener('pointermove', (e) => {
    if (!press?.own || e.pointerId !== press.id) return
    if (!press.ghost) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_PX) return
      const { img } = cellOf(press.square)
      press.ghost = img.cloneNode()
      press.ghost.className = 'fantome'
      press.ghost.style.width = `${img.getBoundingClientRect().width}px`
      img.classList.add('soulevee')
      document.body.append(press.ghost)
    }
    press.ghost.style.translate = `calc(${e.clientX}px - 50%) calc(${e.clientY}px - 50%)`
    root.querySelector('.survolee')?.classList.remove('survolee')
    const over = squareUnder(e.clientX, e.clientY)
    if (over) cellOf(over).button.classList.add('survolee')
  })

  root.addEventListener('pointerup', (e) => {
    if (!press || e.pointerId !== press.id) return
    const { square, own, again, ghost } = press
    const over = squareUnder(e.clientX, e.clientY)
    endDrag()
    if (ghost) {
      if (over && targets.has(over)) play(square, over, true)
      else if (over !== square) select(null)
    } else if (over === square) {
      if (!own) activate(square)
      else if (again) select(null)
    }
  })

  root.addEventListener('pointercancel', (e) => {
    if (press && e.pointerId === press.id) cancel()
  })
  root.addEventListener('mousedown', (e) => e.preventDefault())
  root.addEventListener('contextmenu', (e) => {
    e.preventDefault()
    if (press) cancel()
  })

  root.addEventListener('click', (e) => {
    const i = cells.findIndex((c) => c.button === e.target.closest('button'))
    if (e.detail === 0 && i >= 0) activate(squareAt(i % 8, i >> 3))
  })

  root.addEventListener('focusin', (e) => {
    const i = cells.findIndex((c) => c.button === e.target)
    if (i < 0) return
    cellOf(focusSquare).button.tabIndex = -1
    focusSquare = squareAt(i % 8, i >> 3)
    cells[i].button.tabIndex = 0
  })

  root.addEventListener('keydown', (e) => {
    const step = STEPS[e.key]
    if (!step || e.altKey || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    e.stopPropagation()
    const [col, row] = position(focusSquare)
    const next = squareAt(col + step[0], row + step[1])
    if (next) cellOf(next).button.focus()
  })

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (press || selected)) cancel()
  })

  return function render(next) {
    const moved = next.fen !== fen
    const turned = next.flipped !== flipped
    if (moved || turned) {
      closePromotion()
      const hadFocus = root.contains(document.activeElement)
      const before = pieces
      endDrag()
      fen = next.fen
      flipped = next.flipped
      pieces = piecesOn(fen)
      selected = null
      targets = new Set()
      root.dataset.trait = turn()
      cells.forEach(({ rank, file, img }, i) => {
        const square = squareAt(i % 8, i >> 3)
        const piece = pieces.get(square)
        rank.textContent = square[1]
        file.textContent = square[0]
        for (const a of img.getAnimations()) a.cancel()
        img.hidden = !piece
        if (piece && img.dataset.piece !== piece) {
          img.src = pieceUrl(piece)
          img.dataset.piece = piece
        }
      })
      refresh()
      if (hadFocus) cellOf(focusSquare).button.focus()
      if (moved && !turned && before.size && !skipSlide) slide(before)
    }
    cells.forEach(({ button }, i) => {
      const square = squareAt(i % 8, i >> 3)
      button.classList.toggle('depart', square === next.from)
      button.classList.toggle('arrivee', square === next.to)
    })
    drawArrow(next.best)
  }
}

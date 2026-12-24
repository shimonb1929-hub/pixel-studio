import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent as ReactClipboardEvent, type FormEvent, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { cssGradient } from '../editor/gradient.ts'
import { photoPlacement } from '../editor/photoFill.ts'
import type { Point, TextLayer, TextSpan, TextStyle, Viewport } from '../editor/types.ts'
import { fontStack } from '../text/fonts.ts'
import { firstStrongDirection, hasRtlLetters, type Direction, type DropCap, type ParagraphSteps, type TabGap, type TextLayout } from '../text/layout.ts'
import type { ListKey } from '../text/listPoints.ts'
import { copiedPage, pastedWords, type PastedWords } from '../text/pastedWords.ts'
import { editSpans, lookAt, paragraphLook, raiseShift, scaleOf, styledPieces, tidySpans } from '../text/spans.ts'
import { dropCapShift, dropCapStyle, flowEdges, highlightBars, straightBox, textLayout, textRowHeight } from '../text/textLayer.ts'
import { avoidMargins } from '../text/avoid.ts'
import { isCurved } from '../text/textCurve.ts'
import { language, t } from '../i18n/i18n.ts'
import { isFocusedButton, isTypingTarget } from '../keys.ts'
import { TypingHandles } from './TypingHandles.tsx'

export interface TextEditing {
  // The text as it is right now. While typing, it shows in this box instead of on the design.
  layer: TextLayer
  // Where the cursor starts: a place in the text, or the whole text picked.
  caret: number | 'all'
  onChange: (text: string, spans: TextSpan[] | undefined) => void
  // Which letters are picked (start equals end for just a cursor), so the Text and Color panels
  // can change only those words.
  onSelect: (start: number, end: number) => void
  onDone: () => void
  // Undo and redo go through the app's own steps: the browser's lose their way when words are drawn
  // again in a new look.
  onUndo: () => void
  onRedo: () => void
  // Where the cursor goes after undo, redo or a paste: a new object each time.
  restore?: { start: number; end: number }
  // In a table's cell, Tab goes to the next cell and Shift+Tab to the one before.
  onTab?: (back: boolean) => void
  // Tab, Enter and Backspace in a list, with the letters picked. False: the key does what it always does.
  onListKey?: (key: ListKey, start: number, end: number) => boolean
  // A press on the design in another cell of the same table goes on typing there. False: it wasn't.
  onPress?: (point: Point) => boolean
  // Puts the text in a new place or size while typing goes on (the handles around it). Left out
  // where the box can't be changed while typing, like a table's cell.
  onPlace?: (layer: TextLayer) => void
  // Words copied with their looks go in place of the picked letters. Left out where words all look
  // the same, like in a table.
  onPaste?: (words: PastedWords, start: number, end: number) => void
}

// The box text is typed into, laid exactly over where the text sits on the design: same font, size,
// spacing, direction, turn and zoom. The browser does the typing itself, so the cursor, selecting,
// copying, Hebrew and Yiddish keyboards and right-to-left text all work the way they do everywhere.
// Words with their own look show it while typing, so what you see is what you get.
export function TextEditBox({ editing, viewport }: { editing: TextEditing; viewport: Viewport }) {
  const ref = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const { layer } = editing
  const { style } = layer
  // Curved text is typed straight, in the middle of where it sits; it bends again when typing ends.
  const box = straightBox(layer)
  const layout = textLayout(layer)
  const width = Math.abs(box.width)
  const height = Math.abs(box.height)
  // What the box shows, so a change from outside (a word made bold) draws it again, and typing
  // (which the browser has already shown) doesn't.
  const shown = useRef<{ text: string; spans: string; gap: number; cap: string; marks: string; sides: string; look: string } | null>(null)
  const { lead, goesOn } = flowEdges(layer)
  const alone = !layer.text.includes('\n')
  const latest = useRef(editing)
  latest.current = editing
  // Letters being put together by the keyboard (accents, phone keyboards): the box isn't drawn again
  // until they're finished, which would break the word off.
  const composing = useRef(false)
  const [, redraw] = useState(0)
  // The cursor or the picked letters when the box last had the keyboard.
  const lastPick = useRef({ start: 0, end: 0 })
  const photoUrl = usePhotoAddress(layer.photo?.canvas ?? null)

  // Draws the text and its looks into the box, keeping the cursor and picked letters where they were.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || composing.current) return
    const spans = JSON.stringify(layer.spans ?? [])
    const gap = layout.paragraphGap ?? 0
    const cap = capKey(layout.dropCap)
    const marks = lineMarks(layout, !!layer.avoid?.length || !!layout.dropCap)
    const marksKey = JSON.stringify([...marks.tabs, ...marks.hyphens, ...marks.steps.flatMap((s) => [s.direction, s.side, s.all, s.first])])
    const sides = paragraphSides(layer.text, style, layout)
    // The looks of single words are worked out from the whole text's own.
    const look = JSON.stringify(style)
    if (shown.current && shown.current.look === look && shown.current.text === layer.text && shown.current.spans === spans && shown.current.gap === gap && shown.current.cap === cap && shown.current.marks === marksKey && shown.current.sides === sides.join()) return
    const focused = document.activeElement === el
    const keep = focused ? selectedRange(el) : null
    paint(el, layer.text, layer.spans, style, !!layer.photo, gap, layout.dropCap && capLook(layer, layout.dropCap), marks, sides, layer.wrap && !!layer.avoid?.length)
    // A paragraph that began in the box before, or goes on in the next one, looks like it does there.
    const paragraphs = el.querySelectorAll<HTMLElement>(`:scope > [${PARAGRAPH}]`)
    if (lead && paragraphs.length) {
      paragraphs[0].style.unicodeBidi = 'normal'
      paragraphs[0].style.direction = lead
    }
    const last = paragraphs[paragraphs.length - 1]
    if (goesOn && last?.style.textAlign === 'justify') last.style.textAlignLast = 'justify'
    shown.current = { text: layer.text, spans, gap, cap, marks: marksKey, sides: sides.join(), look }
    if (keep) selectRange(el, keep.start, keep.end)
  })

  // Start typing right away, with the cursor where it was asked for.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.focus({ preventScroll: true })
    if (editing.caret === 'all') selectRange(el, 0, layer.text.length)
    else selectRange(el, editing.caret, editing.caret)
    // Only when typing starts; afterwards the cursor is the typist's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layer.id])

  // After undo, redo or a paste, the cursor (or the picked letters) is back where it was.
  const { restore } = editing
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !restore) return
    el.focus({ preventScroll: true })
    selectRange(el, restore.start, restore.end)
  }, [restore])

  // Before the browser changes the letters.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const beforeInput = (event: InputEvent) => {
      const type = event.inputType
      // Only plain letters: bold, italic and the like come from the Text panel, never from the
      // browser's own shortcuts.
      if (type.startsWith('format')) event.preventDefault()
      // A hyphen where a word breaks isn't a letter: deleting deletes the letter next to it.
      if (type.startsWith('delete')) dropHyphens(el)
      // The browser's own undo (its menus have one too) is never used.
      if (type === 'historyUndo' || type === 'historyRedo') {
        event.preventDefault()
        if (type === 'historyUndo') latest.current.onUndo()
        else latest.current.onRedo()
      }
    }
    el.addEventListener('beforeinput', beforeInput)
    return () => el.removeEventListener('beforeinput', beforeInput)
  }, [])

  // Tells which letters are picked whenever that changes.
  useEffect(() => {
    const box = ref.current
    const report = (event: Event) => {
      const el = ref.current
      if (!el || (document.activeElement !== el && event.type !== 'focusout')) return
      const range = selectedRange(el)
      if (!range) return
      lastPick.current = range
      latest.current.onSelect(range.start, range.end)
    }
    document.addEventListener('selectionchange', report)
    // Browsers tell of a change a moment late, which may be after the keyboard has gone to a box in a
    // panel. What is typed there is for the words picked just before.
    box?.addEventListener('focusout', report)
    return () => {
      document.removeEventListener('selectionchange', report)
      box?.removeEventListener('focusout', report)
    }
  }, [])

  // Pressing a panel's button leaves the cursor in the text.
  useEffect(() => {
    const press = (event: MouseEvent) => {
      const button = event.target instanceof Element ? event.target.closest('button, [role="option"]') : null
      if (button?.closest('[data-keeps-typing]') && !button.hasAttribute('aria-expanded') && document.activeElement === ref.current) event.preventDefault()
    }
    document.addEventListener('mousedown', press, true)
    return () => document.removeEventListener('mousedown', press, true)
  }, [])

  // Using a slider or a list in a panel can take the keyboard away from the words. What is
  // typed next still goes into them, where the cursor was, never to a tool's shortcut.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const el = ref.current
      const target = event.target
      if (!el || !(target instanceof HTMLElement) || isTypingTarget(target) || isFocusedButton(target)) return
      // A list that is open, like the fonts, is what the keys are for.
      if (target.matches('[aria-haspopup][aria-expanded=true]')) return
      if (target.closest('dialog, [role=dialog], [role=menu], [role=listbox]') || document.querySelector('dialog[open]')) return
      const mod = event.ctrlKey || event.metaKey
      const types = !mod && !event.altKey && (event.key.length === 1 || event.key === 'Enter' || event.key === 'Backspace' || event.key === 'Delete')
      const moves = !mod && !event.altKey && /^(Arrow|Home|End)/.test(event.key) && !(target instanceof HTMLInputElement) && !target.matches('[role=slider], [role=separator]')
      const edits = mod && !event.altKey && ['KeyA', 'KeyC', 'KeyX', 'KeyV'].includes(event.code)
      if (!types && !moves && !edits) return
      event.stopPropagation()
      const picked = lastPick.current
      el.focus({ preventScroll: true })
      selectRange(el, picked.start, picked.end)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  // The box never scrolls: it always grows to fit the text.
  useLayoutEffect(() => {
    for (const el of [ref.current, frameRef.current]) {
      if (!el) continue
      el.scrollTop = 0
      el.scrollLeft = 0
    }
  })

  function pressedInList(key: ListKey): boolean {
    const range = ref.current && selectedRange(ref.current)
    return !!range && !!editing.onListKey?.(key, range.start, range.end)
  }

  // Copied words take their looks along, for Word, an email or another text here.
  function copyWords(event: ReactClipboardEvent): boolean {
    const range = ref.current && selectedRange(ref.current)
    if (!range || range.start === range.end) return false
    event.preventDefault()
    event.clipboardData.setData('text/plain', layer.text.slice(range.start, range.end))
    event.clipboardData.setData('text/html', copiedPage(layer, range.start, range.end))
    return true
  }

  // Reads what was typed: the letters, and which of them look different.
  function typed(event?: FormEvent) {
    const el = ref.current
    if (!el) return
    // Typing only puts letters in. Browsers take the line break of an empty line for a stand-in, and
    // drop it at the first letter typed there; that would join the line to the next one.
    if (!(event?.nativeEvent as InputEvent | undefined)?.inputType?.startsWith('delete')) keepLineBreaks(el)
    const text = readText(el)
    const { layer } = latest.current
    if (text === layer.text) return
    // Words typed into an empty last paragraph get the look chosen for it.
    const intoEnd = layer.emptyEnd && text.startsWith(layer.text) ? { ...lookAt(layer.spans, layer.text.length - 1), ...layer.emptyEnd } : undefined
    const spans = editSpans(layer.spans, layer.style, layer.text, text, intoEnd)
    // What the browser shows already matches, unless the looks moved or a paragraph was started
    // or joined in text with room between paragraphs (then it's drawn again).
    const keepsParagraphs = !el.querySelector(`[${PARAGRAPH}]`) || paragraphsHold(el)
    // The big first letter is drawn again when it's a different letter now, or typing went into
    // its box past the letter.
    const next = textLayout({ ...layer, text, spans })
    const cap = next.dropCap
    const shownCap = el.querySelector<HTMLElement>(`[${CAP}]`)
    const keepsCap = cap ? shownCap?.textContent === cap.text && isFirstLetter(el, shownCap) : !shownCap
    // Tabs and words broken at line ends are set from the layout, so they're drawn again too.
    const keepsMarks = !text.includes('\t') && !layer.text.includes('\t') && !(layer.style.hyphenate && layer.wrap)
    const sides = paragraphSides(text, layer.style, next).join()
    shown.current = keepsParagraphs && keepsCap && keepsMarks && sides === shown.current?.sides ? { text, spans: JSON.stringify(readSpans(el, layer.style) ?? []), gap: textLayout(layer).paragraphGap ?? 0, cap: shown.current?.cap ?? '', marks: shown.current?.marks ?? '', sides, look: JSON.stringify(layer.style) } : null
    latest.current.onChange(text, spans)
    // Told right away (the browser tells a moment later), so an undo knows where the cursor was.
    const now = selectedRange(el)
    if (now) latest.current.onSelect(now.start, now.end)
  }

  // From the text's own top-left corner to the screen: its box's middle, turn and flips, then the zoom.
  const cos = Math.cos(box.rotation)
  const sin = Math.sin(box.rotation)
  const fx = box.width < 0 ? -1 : 1
  const fy = box.height < 0 ? -1 : 1
  const z = viewport.zoom
  const a = z * cos * fx
  const b = z * sin * fx
  const c = -z * sin * fy
  const d = z * cos * fy
  const e = z * (box.cx - (cos * fx * width) / 2 + (sin * fy * height) / 2) + viewport.panX
  const f = z * (box.cy - (sin * fx * width) / 2 - (cos * fy * height) / 2) + viewport.panY

  // Text that grows as you type gets room for the next letter.
  const curved = isCurved(layer)
  const wraps = layer.wrap && !curved
  const room = wraps ? 0 : style.size
  // Room on both sides, as a line can read the other way from the rest of the text.
  const offset = -room

  // A photo inside the letters shows through them while typing, placed exactly as on the design.
  const place = layer.photo && photoPlacement(layer.photo, width, height)
  const through = place && photoUrl
    ? {
        backgroundImage: `url(${photoUrl})`,
        backgroundSize: `${place.width}px ${place.height}px`,
        backgroundPosition: `${width / 2 - offset + place.x}px ${height / 2 + place.y}px`,
        backgroundRepeat: 'no-repeat',
      }
    : style.gradient
      ? { backgroundImage: cssGradient(style.gradient), backgroundSize: `${width}px ${height}px`, backgroundPosition: `${room}px 0`, backgroundRepeat: 'no-repeat' }
      : null

  const matrix = `matrix(${a}, ${b}, ${c}, ${d}, ${e}, ${f})`
  // Text that flows around pictures and shapes: blocks floating at the sides of each row keep the
  // same room free as on the design, so the lines wrap the same way while typing.
  const lineHeight = wraps && layer.avoid?.length ? textRowHeight(layer) : style.size * style.lineHeight
  const rowHeight = Math.floor(lineHeight * 64) / 64
  // Paragraphs moved in (and the markers of lists) go inside the room each row has, so a row with
  // something beside it starts its words that much further in.
  const steps = rowSteps(layer.text, layout)
  const margins = (wraps && layer.avoid?.length ? avoidMargins(layer.avoid, width, lineHeight, style.size) : []).map((m, row) => {
    const step = steps.get(row)
    if (!step) return m
    return step.side === 'ltr' ? { ...m, left: m.left > 0 && m.left < width ? m.left + step.all : m.left } : { ...m, right: m.right > 0 ? m.right + step.all : m.right }
  })

  return (
    <>
    {curved ? null : (
      // Colors behind words, just where they'll be drawn.
      <div aria-hidden data-behind-words className="pointer-events-none absolute left-0 top-0" style={{ transformOrigin: '0 0', transform: matrix, width, height }}>
        {highlightBars(layer, layout).map((bar, i) => (
          <div key={i} className="absolute" style={{ left: bar.x, top: bar.y, width: bar.width, height: bar.height, background: bar.color }} />
        ))}
      </div>
    )}
    <TabLeaders layout={layout} style={style} matrix={matrix} width={width} height={height} />
    {layout.markers?.length ? (
      // A list's dots, numbers or letters, beside the words being typed, just where they'll be drawn.
      <div aria-hidden data-markers className="pointer-events-none absolute left-0 top-0" style={{ transformOrigin: '0 0', transform: matrix, width, height }}>
        {layout.markers.map((marker, i) => (
          <span
            key={i}
            dir={marker.direction}
            className="absolute whitespace-pre"
            style={{
              left: marker.x,
              top: marker.baseline - layout.baseline,
              fontFamily: fontStack(style.font),
              fontSize: `${style.size}px`,
              fontWeight: style.weight,
              fontStyle: style.italic ? 'italic' : 'normal',
              fontVariantCaps: style.smallCaps ? 'small-caps' : 'normal',
              lineHeight: `${layout.lineHeight}px`,
              letterSpacing: `${style.letterSpacing * style.size}px`,
              color: style.gradient ? style.gradient.stops[0].color : style.color,
            }}
          >
            {marker.text}
          </span>
        ))}
      </div>
    ) : null}
    <div
      ref={frameRef}
      className="pointer-events-auto absolute left-0 top-0 overflow-hidden"
      style={{
        transformOrigin: '0 0',
        transform: `${matrix} translateX(${offset}px)`,
        width: width + 2 * room,
        height,
      }}
    >
      {margins.flatMap((margin, row) =>
        (['left', 'right'] as const).flatMap((side) => {
          const gap = margin[side] > 0 ? ROW_GAP : 0
          return [
            gap ? <div key={`${side}${row}gap`} aria-hidden="true" className="pointer-events-none" style={{ float: side, clear: side, width: 0, height: gap }} /> : null,
            <div key={`${side}${row}`} aria-hidden="true" className="pointer-events-none" style={{ float: side, clear: side, width: margin[side], height: rowHeight - gap }} />,
          ]
        }),
      )}
      <div
        ref={ref}
        role="textbox"
        aria-multiline="true"
        aria-label={t('Type your text')}
        contentEditable="plaintext-only"
        suppressContentEditableWarning
        dir={layout.direction}
        lang={spellingLanguage(layer.text)}
        spellCheck
        autoCorrect="off"
        autoCapitalize="off"
        // Phone keyboards put a whole word together before it counts as typed, so its letters are read
        // as they come: the box grows with them, and clicking away in the middle of a word keeps it.
        onCompositionStart={() => (composing.current = true)}
        onInput={typed}
        onCompositionEnd={() => {
          composing.current = false
          typed()
          redraw((n) => n + 1)
        }}
        onPaste={(event) => {
          event.preventDefault()
          // The words are drawn again right away, so the page couldn't tell they were pasted here.
          event.stopPropagation()
          const plain = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n')
          const range = ref.current && selectedRange(ref.current)
          const words = editing.onPaste && range && pastedWords(event.clipboardData.getData('text/html'), plain, style)
          if (words) editing.onPaste!(words, range.start, range.end)
          else document.execCommand('insertText', false, plain)
        }}
        onCopy={copyWords}
        onCut={(event) => {
          if (copyWords(event)) document.execCommand('delete')
        }}
        onDrop={(event) => event.preventDefault()}
        onDoubleClick={(event) => {
          // Browsers pick the nearest word even when the empty room beside it is double-clicked, and
          // the next letter would wipe it out. Only a word right under the pointer is picked.
          const el = ref.current
          const picked = el && selectedRange(el)
          if (!picked || picked.start === picked.end) return
          const { clientX: x, clientY: y } = event
          const over = [...getSelection()!.getRangeAt(0).getClientRects()].some((r) => x >= r.left - 3 && x <= r.right + 3 && y >= r.top - 3 && y <= r.bottom + 3)
          if (!over) selectRange(el, picked.end, picked.end)
        }}
        onKeyDown={(event) => {
          // Keys that change the picked letters (Ctrl+B) need to know which they are right now.
          const picked = (event.ctrlKey || event.metaKey) && ref.current && selectedRange(ref.current)
          if (picked) editing.onSelect(picked.start, picked.end)
          if (event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey))) {
            event.preventDefault()
            editing.onDone()
          } else if ((event.ctrlKey || event.metaKey) && !event.altKey && (event.code === 'KeyZ' || event.code === 'KeyY')) {
            event.preventDefault()
            if (event.code === 'KeyY' || event.shiftKey) editing.onRedo()
            else editing.onUndo()
          } else if (listKeyFor(event) && !event.nativeEvent.isComposing && pressedInList(listKeyFor(event)!)) {
            event.preventDefault()
          } else if (event.key === 'Tab' && editing.onTab && !event.nativeEvent.isComposing) {
            event.preventDefault()
            editing.onTab(event.shiftKey)
          } else if (event.key === 'Tab' && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey && !event.nativeEvent.isComposing) {
            // Tab sends what comes after it to the far edge, like a price on a menu.
            event.preventDefault()
            document.execCommand('insertText', false, '\t')
          }
        }}
        className="m-0 block select-text border-0 bg-transparent p-0 outline-none"
        style={{
          width: width + 2 * room,
          height,
          fontFamily: fontStack(style.font),
          fontSize: `${style.size}px`,
          fontWeight: style.weight,
          fontStyle: style.italic ? 'italic' : 'normal',
          fontVariantCaps: style.smallCaps ? 'small-caps' : 'normal',
          ...decorationCss(style),
          letterSpacing: `${style.letterSpacing * style.size}px`,
          lineHeight: `${lineHeight}px`,
          color: through ? 'transparent' : style.color,
          caretColor: style.gradient && !layer.photo ? style.gradient.stops[0].color : style.color,
          // A photo or gradient shows through the letters, like on the design.
          ...(through ? { ...through, backgroundClip: 'text', WebkitBackgroundClip: 'text' } : {}),
          whiteSpace: wraps ? 'pre-wrap' : 'pre',
          // Beside a picture or a big first letter, a word with no room there goes on below, as on the
          // design; a word too long for a whole line is split where the design splits it.
          overflowWrap: layer.avoid?.length || layout.dropCap ? 'normal' : 'break-word',
          textAlign: style.align === 'auto' ? 'start' : style.align,
          direction: alone && lead ? lead : layout.direction,
          textAlignLast: alone && goesOn && style.align === 'justify' ? 'justify' : 'auto',
          // With no direction chosen, each paragraph reads the way its first letter does.
          unicodeBidi: style.direction === 'auto' && !(alone && lead) ? 'plaintext' : 'normal',
          fontKerning: 'normal',
          // The language set above is only for spelling: some fonts (Frank Ruhl Libre) have other
          // numbers for text marked as Hebrew, which the design isn't.
          ...({ WebkitLocale: '"en"' } as CSSProperties),
          // A word broken at the end of a line shows a plain hyphen, as on the design.
          hyphenateCharacter: '"-"',
          paddingInline: room,
        }}
      />
    </div>
    {editing.onPlace && !curved && !layer.flow && layer.text.trim() ? <TypingHandles layer={layer} viewport={viewport} onPlace={editing.onPlace} /> : null}
    </>
  )
}

// The keys that move the points of a list.
function listKeyFor(event: ReactKeyboardEvent): ListKey | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null
  if (event.key === 'Tab') return event.shiftKey ? 'back-tab' : 'tab'
  if (event.shiftKey) return null
  return event.key === 'Enter' ? 'enter' : event.key === 'Backspace' ? 'backspace' : null
}

// Browsers round a line's height to 1/64 of a pixel, so a line can reach a hair into the row below.
// The blocks at a row's sides start this far below its top, so they never move the line above.
const ROW_GAP = 1

// Lines under or through the letters, placed like the ones drawn on the design.
function decorationCss(style: TextStyle): { textDecorationLine: string; textDecorationThickness?: string; textUnderlineOffset?: string } {
  const lines = [style.underline ? 'underline' : '', style.strike ? 'line-through' : ''].filter(Boolean).join(' ')
  if (!lines) return { textDecorationLine: 'none' }
  return { textDecorationLine: lines, textDecorationThickness: `${Math.max(1, style.size * 0.06)}px`, textUnderlineOffset: `${style.size * 0.09}px` }
}

// A line break the box adds after text that ends with Enter, so the empty last line shows. It isn't
// part of the text.
const END = 'data-end'

// Each paragraph of text with room between paragraphs is drawn in a block of its own, ending
// with its line break, so the room shows while typing exactly as on the design.
const PARAGRAPH = 'data-paragraph'

// The big first letter, floating at the side its paragraph starts from, exactly as big and as far
// from the words as on the design, so the first lines wrap beside it the same way.
const CAP = 'data-drop-cap'

interface CapLook {
  cap: DropCap
  style: TextStyle
  shift: number
}

function capLook(layer: TextLayer, cap: DropCap): CapLook {
  return { cap, style: dropCapStyle(layer, cap), shift: dropCapShift(layer, cap) }
}

function capKey(cap: DropCap | undefined): string {
  return cap ? JSON.stringify(cap) : ''
}

// Whether the big letter's box is the very first thing in the box, holding just its letter.
function isFirstLetter(el: HTMLElement, cap: HTMLElement): boolean {
  let first: Node | null = el.firstChild
  while (first instanceof HTMLElement && first.hasAttribute(PARAGRAPH)) first = first.firstChild
  return first === cap
}

function capNode(look: CapLook, base: TextStyle, photoInside: boolean): HTMLElement {
  const { cap, style, shift } = look
  const box = document.createElement('span')
  box.setAttribute(CAP, '')
  box.style.float = cap.direction === 'ltr' ? 'left' : 'right'
  box.style.width = `${cap.width}px`
  box.style.height = `${cap.height}px`
  box.style[cap.direction === 'ltr' ? 'marginRight' : 'marginLeft'] = `${cap.room - cap.width}px`
  box.style.fontSize = `${cap.size}px`
  box.style.lineHeight = `${cap.height}px`
  box.style.letterSpacing = '0px'
  box.style.textDecorationLine = 'none'
  box.style.direction = 'ltr'
  box.style.textAlign = 'left'
  box.style.position = 'relative'
  box.style.top = `${shift}px`
  box.appendChild(pieceNode(cap.text, style.color === base.color && style.font === base.font && style.weight === base.weight && style.italic === base.italic ? base : { ...style, size: base.size, raise: null }, base, photoInside))
  return box
}

// A Tab, which ends at the same place as on the design: tab stops count from where its line starts.
const TAB = 'data-tab'

// Where a word breaks at the end of a line: a soft hyphen, which the browser shows as a hyphen
// only there, or a place to break with nothing shown. It isn't part of the text.
const SHY = 'data-shy'

// Where the layout puts each Tab's end (by its place in the text) and where words break.
interface LineMarks {
  tabs: [number, number][]
  // The sign put in at each place, if any.
  hyphens: [number, string][]
  steps: ParagraphSteps[]
}

// How far the paragraph in each row is moved in.
function rowSteps(text: string, layout: TextLayout): Map<number, ParagraphSteps> {
  const rows = new Map<number, ParagraphSteps>()
  if (!layout.steps) return rows
  let paragraph = 0
  for (const line of layout.lines) {
    if (line.start > 0 && text[line.start - 1] === '\n') paragraph++
    if (layout.steps[paragraph]) rows.set(line.row, layout.steps[paragraph])
  }
  return rows
}

function lineMarks(layout: TextLayout, splits: boolean): LineMarks {
  const tabs: [number, number][] = []
  const hyphens: [number, string][] = []
  for (const line of layout.lines) {
    if (line.hyphen) hyphens.push([line.end, '\u00ad'])
    else if (line.split && splits) hyphens.push([line.end, ''])
    if (!line.tabStops) continue
    let i = 0
    for (let at = line.start; at < line.end; at++) if (line.text[at - line.start] === '\t') tabs.push([at, line.tabStops[i++] ?? 0])
  }
  return { tabs, hyphens, steps: layout.steps ?? [] }
}

// Takes the hyphens out where words break, keeping the cursor where it was, so deleting deletes
// letters. They come back as soon as the text is drawn again.
function dropHyphens(el: HTMLElement) {
  const found = el.querySelectorAll(`[${SHY}]`)
  if (!found.length) return
  const keep = selectedRange(el)
  found.forEach((node) => node.remove())
  el.normalize()
  if (keep) selectRange(el, keep.start, keep.end)
}

// The dots or lines filling the gaps Tabs make, just where they're drawn on the design.
function TabLeaders({ layout, style, matrix, width, height }: { layout: TextLayout; style: TextStyle; matrix: string; width: number; height: number }) {
  const leaders: { x: number; top: number; baseline: number; tab: TabGap }[] = []
  for (const line of layout.lines) {
    let x = line.x
    for (const run of line.runs) {
      if (run.tab?.leader) leaders.push({ x, top: line.baseline - layout.baseline, baseline: line.baseline, tab: run.tab })
      x += run.width
    }
  }
  if (!leaders.length) return null
  const color = style.gradient ? style.gradient.stops[0].color : style.color
  const thickness = Math.max(1, style.size * 0.05)
  return (
    <div aria-hidden className="pointer-events-none absolute left-0 top-0" style={{ transformOrigin: '0 0', transform: matrix, width, height }}>
      {leaders.map((leader, i) =>
        leader.tab.leader === 'line' ? (
          <div key={i} className="absolute" style={{ left: leader.x + leader.tab.from, top: leader.baseline - thickness, width: Math.max(0, leader.tab.to - leader.tab.from), height: thickness, background: color }} />
        ) : (
          <span
            key={i}
            dir="ltr"
            className="absolute whitespace-pre"
            style={{
              left: leader.x + leader.tab.from,
              top: leader.top,
              fontFamily: fontStack(style.font),
              fontSize: `${style.size}px`,
              fontWeight: style.weight,
              fontStyle: style.italic ? 'italic' : 'normal',
              fontVariantCaps: style.smallCaps ? 'small-caps' : 'normal',
              lineHeight: `${layout.lineHeight}px`,
              letterSpacing: `${style.letterSpacing * style.size}px`,
              color,
            }}
          >
            {leader.tab.dots}
          </span>
        ),
      )}
    </div>
  )
}

// Which way each paragraph reads, for text of several paragraphs with Hebrew or Yiddish in it. Then
// each paragraph gets a block of its own: browsers put a paragraph without letters (a price, an empty
// line) on the left, and let the paragraph before turn the brackets and numbers of the next one.
function paragraphSides(text: string, style: TextStyle, layout: TextLayout): Direction[] {
  if (!text.includes('\n') || !hasRtlLetters(text)) return []
  return text.split('\n').map((paragraph) => (style.direction === 'auto' ? (firstStrongDirection(paragraph) ?? layout.direction) : style.direction))
}

// Fills the box with the text, each different look in its own piece. With room between
// paragraphs (`gap`), or with paragraphs that read, line up or move in their own way (`sides`), each
// paragraph gets its own block. A big first letter goes first, in a box of its own.
function paint(el: HTMLElement, text: string, spans: TextSpan[] | undefined, base: TextStyle, photoInside = false, gap = 0, cap?: CapLook, marks: LineMarks = { tabs: [], hyphens: [], steps: [] }, sides: Direction[] = [], evenRows = false) {
  const tabs = new Map(marks.tabs)
  const hyphens = new Map(marks.hyphens)
  el.replaceChildren()
  let into: HTMLElement = el
  let count = 0
  const blocks = gap > 0 || sides.length > 0 || marks.steps.length > 0 || !!spans?.some((span) => span.style.align)
  const paragraph = (start: number) => {
    const block = document.createElement('span')
    block.setAttribute(PARAGRAPH, '')
    block.style.display = 'block'
    // Each paragraph still reads the way its first letter does.
    const step = marks.steps[count]
    const side = sides[count++]
    if (side) block.style.direction = side
    block.style.unicodeBidi = side ? 'normal' : 'inherit'
    const { align } = paragraphLook(spans, base, text, start)
    block.style.textAlign = align === 'auto' ? 'start' : align
    if (step) {
      // Moved in, with room for the marker of a list.
      block.style.boxSizing = 'border-box'
      block.style.unicodeBidi = 'normal'
      block.style.direction = step.direction
      block.style[step.side === 'ltr' ? 'paddingLeft' : 'paddingRight'] = `${step.all}px`
      block.style.textIndent = `${step.first}px`
    }
    el.appendChild(block)
    into = block
  }
  if (blocks) paragraph(0)
  if (cap) into.appendChild(capNode(cap, base, photoInside))
  for (const piece of styledPieces(spans, base, cap ? cap.cap.end : 0, text.length)) {
    const whole = text.slice(piece.start, piece.end)
    // Cut at each line break (kept with the paragraph it ends) when paragraphs have blocks.
    const parts = blocks ? (whole.match(/[^\n]*\n|[^\n]+/g) ?? []) : [whole]
    let at = piece.start
    for (const part of parts) {
      // A block ends with a line break tag. With a break in its letters, a phone keyboard's word typed
      // at the start of the next block jumped back to the end of this one.
      const ends = blocks && part.endsWith('\n')
      const node = pieceNode(ends ? part.slice(0, -1) : part, piece.style, base, photoInside, at, tabs, hyphens, evenRows)
      if (!ends || node.textContent || node instanceof HTMLElement) into.appendChild(node)
      if (ends) (node instanceof HTMLElement ? node : into).appendChild(document.createElement('br'))
      at += part.length
      if (ends) {
        if (gap > 0) into.style.marginBottom = `${gap}px`
        paragraph(at)
      }
    }
  }
  if (text.endsWith('\n') || text === '') {
    const end = document.createElement('br')
    end.setAttribute(END, '')
    into.appendChild(end)
  }
}

// The letters of a piece starting at `at` in the text, with each Tab in a piece of its own that
// ends where the layout ends it, and a soft hyphen (or a plain place to break) where a word breaks.
function lettersNode(text: string, at: number, tabs?: Map<number, number>, hyphens?: Map<number, string>): Node {
  const cuts = [...(tabs?.keys() ?? [])].filter((i) => i >= at && i < at + text.length)
  const breaks = [...(hyphens?.keys() ?? [])].filter((i) => i > at && i <= at + text.length)
  if (!cuts.length && !breaks.length) return document.createTextNode(text)
  const out = document.createDocumentFragment()
  let from = 0
  const plain = (to: number) => {
    if (to > from) out.appendChild(document.createTextNode(text.slice(from, to)))
    from = to
  }
  for (const i of [...new Set([...cuts, ...breaks])].sort((a, b) => a - b)) {
    if (breaks.includes(i)) {
      plain(i - at)
      const sign = hyphens!.get(i)!
      const shy = document.createElement(sign ? 'span' : 'wbr')
      shy.setAttribute(SHY, '')
      shy.textContent = sign
      out.appendChild(shy)
    }
    if (cuts.includes(i)) {
      plain(i - at)
      const tab = document.createElement('span')
      tab.setAttribute(TAB, '')
      tab.style.tabSize = `${tabs!.get(i)}px`
      tab.style.letterSpacing = '0px'
      tab.textContent = '\t'
      out.appendChild(tab)
      from = i - at + 1
    }
  }
  plain(text.length)
  return out
}

// One piece of text with one look: plain letters, or letters in a piece that shows their look.
function pieceNode(text: string, style: TextStyle, base: TextStyle, photoInside: boolean, at = 0, tabs?: Map<number, number>, hyphens?: Map<number, string>, evenRows = false): Node {
  const letters = lettersNode(text, at, tabs, hyphens)
  if (style === base) return letters
  const look = document.createElement('span')
  const { font, weight, italic, color, underline, strike, highlight, raise, letterSpacing, smallCaps, align, firstLine, stepIn, list, level, countOn } = style
  const scale = Math.round(scaleOf(style, base) * 1000) / 1000
  look.dataset.look = JSON.stringify({ font, weight, italic, color, underline: !!underline, strike: !!strike, highlight: highlight ?? null, raise: raise ?? null, letterSpacing, smallCaps: !!smallCaps, scale, align, firstLine: firstLine ?? 0, stepIn: stepIn ?? 0, list: list ?? null, level: level ?? 0, countOn: !!countOn })
  look.style.fontFamily = fontStack(style.font)
  look.style.fontWeight = String(style.weight)
  look.style.fontStyle = style.italic ? 'italic' : 'normal'
  look.style.fontVariantCaps = style.smallCaps ? 'small-caps' : 'normal'
  // Space after these letters only (on one letter: the room between it and the next).
  if (style.letterSpacing !== base.letterSpacing || style.size !== base.size) look.style.letterSpacing = `${style.letterSpacing * style.size}px`
  // Bigger words make their line taller, just as on the design. Other looks never do.
  look.style.lineHeight = scale > 1 && !raise && !evenRows ? `${style.size * style.lineHeight}px` : '0'
  if (style.size !== base.size) look.style.fontSize = `${style.size}px`
  Object.assign(look.style, decorationCss(style))
  if (raise) {
    // Moved off the line without making the line taller (as on the design).
    look.style.position = 'relative'
    look.style.top = `${raiseShift(style)}px`
  }
  // Words without a color of their own let the text's photo or gradient show through.
  if (style.color !== base.color || (!base.gradient && !photoInside)) look.style.color = style.color
  look.appendChild(letters)
  return look
}

// Every paragraph's block but the last ends with its line break.
function keepLineBreaks(el: HTMLElement) {
  for (const block of el.children) {
    if (!block.hasAttribute(PARAGRAPH) || !block.nextElementSibling?.hasAttribute(PARAGRAPH)) continue
    let last: Node = block
    while (last.lastChild) last = last.lastChild
    if (last.nodeName !== 'BR' && !last.textContent?.endsWith('\n')) block.append(document.createElement('br'))
  }
}

// Whether every paragraph block still holds one paragraph: each but the last ends with its line
// break and has no other, and nothing was typed outside them.
function paragraphsHold(el: HTMLElement): boolean {
  const blocks = [...el.childNodes]
  if (!blocks.every((node) => node instanceof HTMLElement && node.hasAttribute(PARAGRAPH))) return false
  const texts = new Map<Node, string>()
  walk(el, (node, length) => {
    const block = (node instanceof HTMLElement ? node : node.parentElement)!.closest(`[${PARAGRAPH}]`)!
    if (length > 0) texts.set(block, (texts.get(block) ?? '') + (node.nodeType === Node.TEXT_NODE ? (node as Text).data : '\n'))
  })
  return blocks.every((block, i) => {
    const text = texts.get(block) ?? ''
    const breaks = text.split('\n').length - 1
    return i < blocks.length - 1 ? breaks === 1 && text.endsWith('\n') : breaks === 0
  })
}

// Every piece of the box in order: text, and line breaks the browser may have put in.
function walk(el: HTMLElement, visit: (node: Node, length: number) => void) {
  const step = (node: Node, first: boolean) => {
    if (node.nodeType === Node.TEXT_NODE) return visit(node, (node as Text).data.length)
    if (!(node instanceof HTMLElement)) return
    if (node.tagName === 'BR') return visit(node, node.hasAttribute(END) || isLastBreak(el, node) ? 0 : 1)
    if (node.hasAttribute(SHY)) return visit(node, 0)
    // A browser can put a new line in a block of its own; that block starts a new line.
    if ((node.tagName === 'DIV' || node.tagName === 'P') && !first) visit(node, 1)
    node.childNodes.forEach((child, i) => step(child, first && i === 0))
  }
  el.childNodes.forEach((child, i) => step(child, i === 0))
}

// A line break at the very end only makes the empty last line show.
function isLastBreak(el: HTMLElement, br: HTMLElement): boolean {
  let node: Node | null = br
  while (node && node !== el) {
    if (node.nextSibling) return false
    node = node.parentNode
  }
  return true
}

function readText(el: HTMLElement): string {
  const { text, last } = lettersIn(el)
  // A line break at the very end only makes the empty line before it show: Enter at the end of the
  // text puts in two.
  return text.endsWith('\n') && last?.nodeType === Node.TEXT_NODE ? text.slice(0, -1) : text
}

function lettersIn(el: HTMLElement): { text: string; last: Node | null } {
  let text = ''
  let last: Node | null = null
  walk(el, (node, length) => {
    last = node
    if (length === 0) return
    text += node.nodeType === Node.TEXT_NODE ? (node as Text).data : '\n'
  })
  return { text, last }
}

// The looks as the box shows them, tidied like the text's own.
function readSpans(el: HTMLElement, base: TextStyle): TextSpan[] | undefined {
  const spans: TextSpan[] = []
  let at = 0
  walk(el, (node, length) => {
    const look = node.parentElement?.closest<HTMLElement>('[data-look]')
    if (look && el.contains(look) && length > 0) spans.push({ start: at, end: at + length, style: JSON.parse(look.dataset.look!) })
    at += length
  })
  return tidySpans(spans, base, at)
}

// Where a point inside the box is in the text.
function offsetOf(el: HTMLElement, container: Node, offset: number): number {
  let at = 0
  let found: number | null = null
  // A point between pieces (not inside text) is before the piece at that position.
  const target = container.nodeType === Node.TEXT_NODE ? container : (container.childNodes[offset] ?? null)
  walk(el, (node, length) => {
    if (found !== null) return
    if (node === container && node.nodeType === Node.TEXT_NODE) found = at + offset
    else if (target && (node === target || target.contains(node))) found = at
    else if (node instanceof HTMLElement && node.hasAttribute(SHY) && node.contains(container)) found = at
    at += length
  })
  return found ?? at
}

function selectedRange(el: HTMLElement): { start: number; end: number } | null {
  const selection = document.getSelection()
  if (!selection || selection.rangeCount === 0) return null
  const range = selection.getRangeAt(0)
  if (!el.contains(range.startContainer) || !el.contains(range.endContainer)) return null
  const a = offsetOf(el, range.startContainer, range.startOffset)
  const b = offsetOf(el, range.endContainer, range.endOffset)
  return { start: Math.min(a, b), end: Math.max(a, b) }
}

// Puts the cursor or the picked letters at places in the text.
function selectRange(el: HTMLElement, start: number, end: number) {
  const point = (index: number): [Node, number] => {
    let at = 0
    let result: [Node, number] | null = null
    walk(el, (node, length) => {
      if (result) return
      // Right after a paragraph's line break is the start of the next paragraph's block.
      const endsBlock = index === at + length && (node as Text).data?.endsWith('\n') && !!node.parentElement?.closest(`[${PARAGRAPH}]`)
      if (node.nodeType === Node.TEXT_NODE && index <= at + length && !endsBlock) result = [node, index - at]
      // On an empty line, or before a break that has no letters of its own look before it.
      else if (node.nodeName === 'BR' && length === 1 && index === at) result = [node.parentNode!, [...node.parentNode!.childNodes].indexOf(node as ChildNode)]
      at += length
    })
    const last = el.lastChild instanceof HTMLElement && el.lastChild.hasAttribute(PARAGRAPH) ? el.lastChild : el
    return result ?? [last, last.childNodes.length - (last.lastChild instanceof HTMLElement && last.lastChild.hasAttribute(END) ? 1 : 0)]
  }
  const selection = document.getSelection()
  if (!selection) return
  const range = document.createRange()
  range.setStart(...point(start))
  range.setEnd(...point(end))
  selection.removeAllRanges()
  selection.addRange(range)
}

// Photos inside text get an address the typing box can show, made once for each photo.
const photoAddresses = new WeakMap<HTMLCanvasElement, Promise<string | null>>()

function usePhotoAddress(canvas: HTMLCanvasElement | null): string | null {
  const [address, setAddress] = useState<{ canvas: HTMLCanvasElement; url: string } | null>(null)
  useEffect(() => {
    if (!canvas) return
    let made = photoAddresses.get(canvas)
    if (!made) {
      made = new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : null), 'image/png'))
      photoAddresses.set(canvas, made)
    }
    let live = true
    void made.then((url) => {
      if (live && url) setAddress({ canvas, url })
    })
    return () => {
      live = false
    }
  }, [canvas])
  return canvas && address?.canvas === canvas ? address.url : null
}

// The language the browser checks spelling in (pro: Spell Check): Hebrew or Yiddish for Hebrew
// letters, otherwise the app's language, or English when the app is in Hebrew or Yiddish.
function spellingLanguage(text: string): string {
  const app = language()
  if (hasRtlLetters(text)) return app === 'yi' || /[\u05F0-\u05F2\uFB1F]/.test(text) ? 'yi' : 'he'
  return app === 'he' || app === 'yi' ? 'en' : app
}

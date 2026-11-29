import { useId, useRef, useState } from 'react'
import { Link2, PenLine } from 'lucide-react'
import { Button, Slider } from './ui.tsx'
import { t } from '../i18n/i18n.ts'

// Changing a shape's outline into something new, under the Shape panel's other settings: join the
// ends of lines, turn an outline into a shape of its own, and grow or shrink a shape all round.
// Cutting is the Cut tool; rubbing out part of a shape is the Eraser.

interface ReshapeToolsProps {
  // 'join' for two lines, 'close' for one line, or null when the picked things can't be joined.
  join: 'join' | 'close' | null
  onJoin: () => void
  onLineIntoShape?: () => void
  // Grows (above 0) or shrinks the shape by this many design pixels; changes with the same key are
  // one step and start again from the shape as it was.
  onGrow?: (amount: number, key: string) => void
  // The longer side of the shape, so the slider reaches far enough.
  side: number
}

export function ReshapeTools({ join, onJoin, onLineIntoShape, onGrow, side }: ReshapeToolsProps) {
  const [grow, setGrow] = useState(0.5)
  const key = useRef<string | null>(null)
  const id = useId()
  const most = Math.max(4, Math.round(side / 4))
  const amount = Math.round((grow - 0.5) * 2 * most)
  if (!join && !onLineIntoShape && !onGrow) return null

  // The slider springs back to the middle when let go: the shape keeps its new size, and the next
  // drag grows or shrinks it from there.
  const letGo = () => {
    key.current = null
    setGrow(0.5)
  }

  return (
    <div className="mt-4 flex flex-col gap-2 border-t border-line pt-3">
      {join && (
        <Button
          variant="secondary"
          className="h-8 w-full px-3 text-[12px]"
          onClick={onJoin}
          tip={
            join === 'join'
              ? { title: t('Join ends'), description: t('Join the two picked lines into one line, at the ends closest to each other.') }
              : { title: t('Close the line'), description: t('Join the two ends of this line, so it becomes a closed shape that can be filled.') }
          }
        >
          <Link2 size={15} />
          {join === 'join' ? t('Join ends') : t('Close the line')}
        </Button>
      )}
      {onLineIntoShape && (
        <Button
          variant="secondary"
          className="h-8 w-full px-3 text-[12px]"
          onClick={onLineIntoShape}
          tip={{ title: t('Line into shape'), description: t('Turn the outline into a shape of its own, as thick as it is now. Then it can be filled with a gradient, cut or reshaped like any shape.') }}
        >
          <PenLine size={15} />
          {t('Line into shape')}
        </Button>
      )}
      {onGrow && (
        <div onPointerUp={letGo} onKeyUp={letGo} onBlur={letGo} id={id}>
          <Slider
            label={t('Grow or shrink')}
            help={t('Drag right to make the shape bigger all round, or left to make it thinner, keeping its corners round. It springs back to the middle when you let go.')}
            value={grow}
            origin={0.5}
            display={amount > 0 ? `+${amount}` : String(amount)}
            onChange={(value) => {
              setGrow(value)
              key.current ??= `grow-${Date.now()}`
              onGrow(Math.round((value - 0.5) * 2 * most), key.current)
            }}
          />
        </div>
      )}
    </div>
  )
}

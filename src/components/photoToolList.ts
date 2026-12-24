import { Aperture, Crop, Eraser, FileText, ImageUpscale, Maximize, Replace, Ruler, ScanText, Shapes, VectorSquare, type LucideIcon } from 'lucide-react'
import { t } from '../i18n/i18n.ts'

export interface PhotoTool {
  id: string
  icon: LucideIcon
  label: string
  description: string
  run: () => void
}

type PhotoToolName = 'cropPhoto' | 'swapPhoto' | 'fillPage' | 'straighten' | 'moveCorners' | 'cleanScan' | 'removeBackground' | 'blurBackground' | 'turnIntoShapes' | 'upscale' | 'findWords'

// Everything that can be done with the picked photo, for the Photo panel and the Photo tools menu.
// What can't be used on it right now is left out.
export function photoToolsFor(controls: Partial<Record<PhotoToolName, () => void>>, name: string): PhotoTool[] {
  const tools: (PhotoTool | false | undefined)[] = [
    controls.cropPhoto && {
      id: 'crop',
      icon: Crop,
      label: t('Crop this photo'),
      description: t('Cut “{name}” down to the part you want to see. Nothing is lost: crop it again any time to show another part.', { name }),
      run: controls.cropPhoto,
    },
    controls.swapPhoto && {
      id: 'swap',
      icon: Replace,
      label: t('Swap the photo'),
      description: t('Put another photo in the place of “{name}”, with the same size, spot and effects.', { name }),
      run: controls.swapPhoto,
    },
    controls.fillPage && {
      id: 'fill',
      icon: Maximize,
      label: t('Fill the page'),
      description: t('Make “{name}” the background: as big as the page and behind everything else.', { name }),
      run: controls.fillPage,
    },
    controls.straighten && {
      id: 'straighten',
      icon: Ruler,
      label: t('Straighten'),
      description: t('Finds the horizon, walls or other long straight lines in “{name}” and turns it so they are level (pro: Auto Straighten). You see it first and can fine-tune it.', { name }),
      run: controls.straighten,
    },
    controls.moveCorners && {
      id: 'corners',
      icon: VectorSquare,
      label: t('Move the corners'),
      description: t('Drag the four corners of “{name}” to put it onto a sign, a screen or a box, or to make a slanted page or sign face front. You see it before you keep it.', { name }),
      run: controls.moveCorners,
    },
    controls.cleanScan && {
      id: 'scan',
      icon: FileText,
      label: t('Clean up a scan'),
      description: t('Makes “{name}”, a photo of a page or a drawing, look scanned: white paper, no shadows, dark and crisp writing (pro: document enhance). You see it before you keep it.', { name }),
      run: controls.cleanScan,
    },
    controls.removeBackground && {
      id: 'remove-background',
      icon: Eraser,
      label: t('Remove background'),
      description: t('AI finds the main thing in “{name}” and makes everything around it see-through. The first time, the AI is downloaded, which takes a moment. You can undo it.', { name }),
      run: controls.removeBackground,
    },
    controls.blurBackground && {
      id: 'blur-background',
      icon: Aperture,
      label: t('Blur the background'),
      description: t('AI finds the main thing in “{name}” and softly blurs everything behind it, like a portrait from an expensive camera (pro: Lens Blur, depth of field). You choose how much and see it before you keep it. The first time, the AI is downloaded, which takes a moment.', { name }),
      run: controls.blurBackground,
    },
    controls.turnIntoShapes && {
      id: 'shapes',
      icon: Shapes,
      label: t('Turn into shapes'),
      description: t('Makes sharp shapes out of “{name}” that stay crisp at any size and can be recolored. Best for logos, drawings, signatures and sketches. You see the shapes first. (pro: Image Trace)', { name }),
      run: controls.turnIntoShapes,
    },
    controls.upscale && {
      id: 'upscale',
      icon: ImageUpscale,
      label: t('Bigger and sharper'),
      description: t('Gives “{name}” more pixels so it looks and prints sharp, especially a small photo shown big. It stays the same size on your design. Choose AI for the most detail. You see it before you keep it.', { name }),
      run: controls.upscale,
    },
    controls.findWords && {
      id: 'words',
      icon: ScanText,
      label: t('Words from a picture'),
      description: t('Finds the words in “{name}” (a scanned flyer, a sign) and turns them into real text you can change, in English, Hebrew or Yiddish.', { name }),
      run: controls.findWords,
    },
  ]
  return tools.filter((tool): tool is PhotoTool => !!tool)
}

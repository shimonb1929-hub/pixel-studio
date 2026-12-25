import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type DragEvent, type MouseEvent as ReactMouseEvent } from 'react'
import { actionBlocker, type Action } from './actions.ts'
import { goalHow, GOALS } from './help.ts'
import { ContextMenu } from './components/ContextMenu.tsx'
import { buildActions, type AppCommands } from './appActions.ts'
import { AdjustPanel } from './components/AdjustPanel.tsx'
import { useMatchColors } from './components/useMatchColors.tsx'
import { CanvasView, type ArrangeControls, type BoxEditing, type ShapeDrawing, type TextTool } from './components/CanvasView.tsx'
import { ColorPanel, type DesignColors } from './components/ColorPanel.tsx'
import { applyTextStyle, colorUses, designColors, findTextStyle, forgetColor, keepColor, lookPatch, matchesStyle, newStyleId, nextStyleName, recolorEverywhere, removeTextStyle, renameTextStyle, saveTextStyle, textStyles, updateTextStyle } from './editor/designStyles.ts'
import type { TextStylesProps } from './components/TextStyles.tsx'
import { LayoutsDialog, type KindChoice } from './components/LayoutsDialog.tsx'
import { buildLayout, loadLayoutFonts, type LayoutColors, type LayoutInfo } from './layouts/layouts.ts'
import { buildPhotoLayout, layoutPhoto, uprightPhoto } from './layouts/photoLayouts.ts'
import { CommandPalette } from './components/CommandPalette.tsx'
import { HelpGuide } from './components/HelpGuide.tsx'
import { Dialog } from './components/Dialog.tsx'
import { PagesBar } from './components/PagesBar.tsx'
import { loadDesignFonts } from './text/textLayer.ts'
import { FullScreenShow } from './components/FullScreenShow.tsx'
import { shareFile } from './share.ts'
import type { SheetKind } from './editor/sheets.ts'
import { CalendarDialog, type CalendarPlan } from './components/CalendarDialog.tsx'
import { ChartDialog } from './components/ChartDialog.tsx'
import { CodeDialog } from './components/CodeDialog.tsx'
import type { CodeKind } from './editor/codes.ts'
import { isLight } from './editor/color.ts'
import { addMade, changeMade, chartColorsNow, chartInkNow, chartLayers, placeOfMade, type MadeFrom } from './editor/made.ts'
import { ExportDialog, type ExportOptions } from './components/ExportDialog.tsx'
import { LayersPanel } from './components/LayersPanel.tsx'
import { NewDocumentDialog, type NewDocumentOptions } from './components/NewDocumentDialog.tsx'
import { RenameDialog } from './components/RenameDialog.tsx'
import { ResizeDialog } from './components/ResizeDialog.tsx'
import { SizesDialog } from './components/SizesDialog.tsx'
import { FromListDialog } from './components/FromListDialog.tsx'
import { RefillDialog, type RefillInto } from './components/RefillDialog.tsx'
import { refill, type RefillChoices } from './text/refill.ts'
import { isFreePage, makePages } from './text/pageIdeas.ts'
import { showsSample } from './text/sampleWords.ts'
import { BookletDialog, type BookletPlan } from './components/BookletDialog.tsx'
import { LinkDialog } from './components/LinkDialog.tsx'
import { BatchDialog } from './components/BatchDialog.tsx'
import { cutOutForBatch, runBatch } from './editor/batchRun.ts'
import { designFromList, readList, type ListChoices } from './editor/fromList.ts'
import type { BatchRecipe } from './editor/batch.ts'
import { makeOtherSizes } from './editor/otherSizes.ts'
import { PageLayoutDialog } from './components/PageLayoutDialog.tsx'
import { defaultGap, hasLayout } from './editor/pageLayout.ts'
import { ShapePanel, type ColorTarget } from './components/ShapePanel.tsx'
import type { TextEditing } from './components/TextEditBox.tsx'
import { TextPanel, type PairControl } from './components/TextPanel.tsx'
import { TablePanel, type TablePart } from './components/TablePanel.tsx'
import { addColumn, addRow, cellAt, cellSpan, colorCell, columnAfter, fitTable, joinCell, moveColumn, moveRow, newTable, shareColumns, splitCell, placedCell, removeColumn, removeRow, rowAfter, TABLE_HEADING, TABLE_STRIPES, withCell, withRowHeight } from './editor/table.ts'
import { Toast, type Notice } from './components/Toast.tsx'
import { ToolDock } from './components/ToolDock.tsx'
import { ToolOptions, type ArrangeBarControls, type CropShape, type HealMode, type TextWrapControls } from './components/ToolOptions.tsx'
import { canWrapText, defaultTextWrap, wrapTextOn } from './text/wrapAround.ts'
import { Clapperboard, Eclipse, File, Image as ImageIcon, Palette, Shapes, SlidersHorizontal, Table2, Type, type LucideIcon } from 'lucide-react'
import { OPEN_YOUR_PANELS, PanelButtons, SidePanels, type OpenPanel } from './components/SidePanels.tsx'
import { PHONE_SCREEN, SHORT_SCREEN, useMediaQuery, WIDE_SCREEN } from './hooks/useMediaQuery.ts'
import { TopBar } from './components/TopBar.tsx'
import { WelcomeScreen } from './components/WelcomeScreen.tsx'
import { LessonPlayer } from './lessons/LessonPlayer.tsx'
import type { Lesson, LessonHost } from './lessons/lesson.ts'
import { LessonsDialog } from './lessons/LessonsDialog.tsx'
import { LESSONS, lessonAfter } from './lessons/lessons.ts'
import { unlockVoice } from './lessons/voice.ts'
import { InstallDialog } from './components/InstallDialog.tsx'
import { VersionsDialog } from './components/VersionsDialog.tsx'
import { Rulers } from './components/Rulers.tsx'
import { GuideLines } from './components/GuideLines.tsx'
import { changeCaseOf, hasCase, type LetterCase } from './text/letterCase.ts'
import { hasGuides, withGuides } from './editor/guides.ts'
import { QuickBar } from './components/QuickBar.tsx'
import { VideoPanel } from './components/video/VideoPanel.tsx'
import { VideoTabs } from './components/video/VideoTabs.tsx'
import { ClipPanel } from './components/video/ClipPanel.tsx'
import { readVideo } from './video/clipFrames.ts'
import { clipSeconds, hasOwnPixels, isClip, isVideoFile, MAX_CLIP_FILE, sceneForClip, VIDEO_FILES, withClip, type ClipLayer } from './video/clips.ts'
import { addScenes, changeEverywhere, copyScene, cutScene, isVideo, mediaLayer, scenesFromMedia, type SceneMedia } from './video/scenes.ts'
import { SoundPanel } from './components/video/SoundPanel.tsx'
import { ObjectLibrary } from './components/ObjectLibrary.tsx'
import { iconShape } from './video/icons.ts'
import { readyShape, readyShapeGeometry, readyShapeRatio } from './editor/readyShapes.ts'
import { CharacterPanel } from './components/video/CharacterPanel.tsx'
import { CharacterPicker } from './components/video/CharacterPicker.tsx'
import { CHARACTER_PRESETS } from './video/character.ts'
import { characterLayer, presetName, withCharacter } from './video/characters.ts'
import { readyScene } from './video/readyScenes.ts'
import { addSound, withSound } from './video/sounds.ts'
import { soundFromFile, soundOfClip } from './video/audio.ts'
import { VideoTimeline } from './components/video/VideoTimeline.tsx'
import { VideoPlayer } from './components/video/VideoPlayer.tsx'
import { motionOf, sceneOf, shownSpan, timeline as videoTimeline, videoLength, withMotion, withScene } from './video/motion.ts'
import { setPointerSpot } from './hooks/usePointerSpot.ts'
import { useRememberedChoice } from './hooks/useRememberedChoice.ts'
import { DesignInfo, SelectionBar, StartHere, ToolHint, ZoomControls } from './components/WorkspaceOverlays.tsx'
import { PhotoPanel } from './components/PhotoPanel.tsx'
import { fixedCanvas } from './editor/photoFix.ts'
import { photoToolsFor } from './components/photoToolList.ts'
import { IdeasDialog } from './components/IdeasDialog.tsx'
import type { Idea } from './ideas/photoIdeas.ts'
import { PagePanel } from './components/PagePanel.tsx'
import { GradientHandles } from './components/GradientHandles.tsx'
import { EffectsPanel } from './components/EffectsPanel.tsx'
import { PhotoColors, ReadableNote, SmartPreviewBar } from './components/SmartHelpers.tsx'
import { useSmartDesign } from './hooks/useSmartDesign.ts'
import { drawLayer, effectThumbnails, flattenDocument, mergeLayers } from './editor/compose.ts'
import { blendInfo, EFFECT_COLOR_NAMES, EFFECT_LOOKS, effectColorOf, effectUnit, effectsLabel, hasEffects, withEffectColor, type BlendMode, type EffectColorKind, type LayerEffects } from './editor/effects.ts'
import { adjustmentLabel, autoColor, autoLight, isNeutral, LOOKS, NO_ADJUSTMENTS, sameAdjustments, tidyAdjustments, type Adjustments } from './editor/adjust.ts'
import { adjustArea, lookThumbnails, paintAdjusted, pixelsToMeasure, previewParts } from './editor/adjustSession.ts'
import { DEFAULT_PPI, documentPpi } from './editor/units.ts'
import { arrangeBox, changeBox, frameOf, layerInFrame, placeInBox, type BoxChange } from './editor/arrange.ts'
import { BRUSH_PRESETS, COPY_BRUSH, ERASER_PRESETS, stepBrushSize, type BrushSettings, type CopyBrush } from './editor/brushes.ts'
import { clipboardIsOurs, getClipboard, ownCopyCheck, copyPicture, readSystemClipboard, setClipboard, type Clip, type Incoming } from './editor/clipboard.ts'
import { columnShares, readPastedRows, rowsReadRtl } from './editor/pastedRows.ts'
import { pasteThings, takeThings, thingsPage, thingsPicture, thingsText } from './editor/things.ts'
import { photoGrid } from './editor/photoGrid.ts'
import {
  createBlankDocument,
  createDesignId,
  createCanvas,
  createDocumentFromImage,
  createId,
  createLayer,
  duplicateLayer,
  getContext2d,
  layerFromCanvas,
  MAX_DOCUMENT_SIDE,
} from './editor/document.ts'
import { cropDocument, documentBytes, flipDocument, resizeDocument, rotateDocument } from './editor/documentOps.ts'
import { addDesignPages } from './editor/joinDesigns.ts'
import { numberingOf } from './editor/pageNumbers.ts'
import { matchSize, type MatchSide } from './editor/matchSize.ts'
import { canPickLike, likeIt, type LikeBy } from './editor/similar.ts'
import { NoteOptions, PageNumberOptions } from './components/PageNumberOptions.tsx'
import { addPage, allPages, changeEveryPage, emptyPageLike, facingPage, goToPage, insertPages, movePage, movePageTo, pageCount, pageDocuments, pageIndex, pagesSameSize, removePage } from './editor/pages.ts'
import { readableOn } from './editor/readable.ts'
import { roomBox, roomInside, wordsInside } from './editor/roomInside.ts'
import { calendarArea, loadCalendarFonts, monthLayers, yearLayers } from './editor/calendarLayers.ts'
import { monthTitle } from './editor/calendarWords.ts'
import { intersectRect, polygonBounds, type Rect } from './editor/geometry.ts'
import { EXPORT_FORMATS, nextNumberedName, uniqueName, type ExportFormat } from './editor/fileNames.ts'
import { MAX_PDF_PAGES } from './editor/pdfImport.ts'
import { downloadBlob, exportDocument, imageFileToCanvas, openDesignFileWithNote } from './editor/io.ts'
import { addNote, allNotes, canHaveNotes, changeNotes, loneNote, noteWords } from './text/notes.ts'
import { fixRedEye } from './editor/redEye.ts'
import { isHeic } from './editor/heic.ts'
import { isSvg, isSvgCode, placeShapes, svgToShapes } from './editor/svgImport.ts'
import { looksLikeTiff } from './editor/tiff.ts'
import { lookOf, withLook, type Look } from './editor/copyLook.ts'
import { printDesign } from './editor/print.ts'
import {
  activeLayer,
  duplicateLayers,
  insertLayerAboveActive,
  keepTogether,
  layersToJoin,
  moveLayersBy,
  moveLayersNextTo,
  moveLayersTo,
  nextLayerName,
  pickedWith,
  removeLayer,
  removeLayers,
  replaceLayer,
  takeApart,
  updateLayer,
  updateShape,
  tidyGroups,
} from './editor/layers.ts'
import { listDesigns, loadDesign, loadMyLayout, loadVersion, saveDesign, saveMyLayout, type DesignVersion, type SavedDesign } from './editor/library.ts'
import { startMove, type MoveSession } from './editor/move.ts'
import { arrowsOf, canFill, hitsLayer, isLineShape, layerAt, layerBounds, layerPixels, polygonPoints, settleLayer } from './editor/objects.ts'
import { wholePhoto } from './editor/wholePhoto.ts'
import { layerPhoto, photoWhereItWas, withPhoto } from './editor/photoFill.ts'
import { addFade, DEFAULT_HIDE_BRUSH, FADES, type FadeSide, type HideBrush, type HideMode } from './editor/hide.ts'
import { FadePanel } from './components/FadeOptions.tsx'
import { fitPathToBox, geometryToPath, type ShapePath } from './editor/path.ts'
import { freehandPath, type HandSpot } from './editor/freehand.ts'
import { combinable, combinePaths, type CombineMode } from './editor/combine.ts'
import { shapeWithPaths } from './editor/cutPaths.ts'
import { cutDesign, eraseOnShape, growShape, joinable, joinEnds, outlineToShape, type CutResult } from './editor/cutActions.ts'
import { gradientFrom, type Gradient } from './editor/gradient.ts'
import { onGapFilled, type GapFill } from './editor/gapFill.ts'
import { healRegion } from './editor/healRegion.ts'
import { layerVersion, pixelVersion } from './editor/pixelVersion.ts'
import { combineFound, maskToOps } from './ai/maskSelection.ts'
import { refineEdge } from './ai/refineEdge.ts'
import { findSky } from './editor/sky.ts'
import { findMainThingIn } from './ai/mainThing.ts'
import { AI_PICTURE_SIDE, aiTrouble, findThing, onAiProgress, prepareThing } from './ai/segment.ts'
import { useBlurBackground } from './ai/useBlurBackground.ts'
import { PictureHelper, type PictureHelperKind } from './components/PictureHelpers.tsx'
import { blendsIn, keepInSight } from './editor/inSight.ts'
import { allFixed, centerTogether, lineUp, moveTogether, spreadOut, thingCount, tidyUp, type LineUpEdge } from './editor/organize.ts'
import { sampleColor } from './editor/sample.ts'
import { clearSelected, copySelected, editArea, fillArea, fillSelected, isBlank, type Piece } from './editor/pixels.ts'
import { encodeKept, tidyClips } from './video/clipStore.ts'
import { decodeProject, designThumbnail, MAX_PAGES } from './editor/project.ts'
import { describeVersion } from './editor/time.ts'
import type { LayerOverride } from './editor/render.ts'
import { invertSelection, refineSelection, selectAll, selectionInfo, type Selection, type SelectionMode, type SelectionShape } from './editor/selection.ts'
import { colorMaskAt, paintedMaskAt } from './editor/colorSelect.ts'
import type { StrokeResult } from './editor/stroke.ts'
import { boxCorners, boxFromRect, describeChange, flipBox, frameAround, isIdentity, normalizeAngle, rotateBox90, rotationKnob, type TransformBox } from './editor/transform.ts'
import { commitTransform, startTransform, transformParts, type TransformSession } from './editor/transformSession.ts'
import type { EditorDocument, Layer, LayerGroup, LayerHide, PageLayout, PageNumbering, PhotoFill, TextWrap, PixelLayer, Point, ShapeFill, ShapeGeometry, ShapeLayer, OutlineDash, ShapeOutline, ShapeType, SpanStyle, TableLayer, TextLayer, TextStyle, ToolId, Viewport } from './editor/types.ts'
import { screenToDocument } from './editor/viewport.ts'
import { centeredViewport, fitViewport, nextZoomLevel, panBy, zoomAtPoint } from './editor/viewport.ts'
import { useAutosave } from './hooks/useAutosave.ts'
import { useEditor } from './hooks/useEditor.ts'
import { useStraighten } from './hooks/useStraighten.ts'
import { StraightenPanel } from './components/StraightenPanel.tsx'
import { CleanScanPanel } from './components/CleanScanPanel.tsx'
import { useCleanScan } from './hooks/useCleanScan.ts'
import { RepeatPanel } from './components/RepeatPanel.tsx'
import { CollagePanel } from './components/CollagePanel.tsx'
import { BuildPieces, BuildShapePanel } from './components/BuildShapePanel.tsx'
import { WholeLogoPanel } from './components/WholeLogoPanel.tsx'
import { LogoFilesDialog } from './components/LogoFilesDialog.tsx'
import { canGoTogether } from './editor/together.ts'
import { sanitizeFileName } from './editor/fileNames.ts'
import { StepsPanel } from './components/StepsPanel.tsx'
import { FindDialog } from './components/FindDialog.tsx'
import { softTint, startingPattern, type Pattern } from './editor/pattern.ts'
import { replaceEverywhere } from './editor/findReplace.ts'
import { useRepeat } from './hooks/useRepeat.ts'
import { isCollagePhoto, useCollage } from './hooks/useCollage.ts'
import { useBuildShape } from './hooks/useBuildShape.ts'
import { useWholeLogo, type LogoTool } from './hooks/useWholeLogo.ts'
import { useSteps } from './hooks/useSteps.ts'
import { stepPair } from './editor/blend.ts'
import { useCorners } from './hooks/useCorners.ts'
import { CornerHandles, CornersPanel } from './components/CornersPanel.tsx'
import { asCircle, cropPhoto, fillPageBox, frameInside, photoFrame, smartPhotoFrame, swapPhoto, uncropped, withRound } from './editor/cropPhoto.ts'
import { boxedLayer, photoOnMainThing, photoToPutInside, smartCropFrame } from './editor/smartPhoto.ts'
import { usePen } from './hooks/usePen.ts'
import { useInstallApp } from './hooks/useInstallApp.ts'
import { useElementSize } from './hooks/useElementSize.ts'
import { isFocusedButton, isFocusedTick, isLetterKey, isTypingTarget, shortcut, worksWhileTyping } from './keys.ts'
import type { SizePreset } from './presets.ts'
import { DEFAULT_FONT, loadFont, nearestWeight, onFontsLoaded } from './text/fonts.ts'
import { hasRtlLetters, resolveAlign } from './text/layout.ts'
import { emptyTyping, keepStep, stepBack, stepForward, typingKey, type TypingHistory } from './text/typingHistory.ts'
import { DEFAULT_TEXT_STYLE, TEXT_KINDS, textSizeFor, type TextKind } from './text/presets.ts'
import { useFontsVersion } from './hooks/useFontsVersion.ts'
import { canBeOnEveryPage, hasPageNumbers, setOnEveryPage } from './editor/everyPage.ts'
import { contentsText, findContents, headingsOf, updateContents } from './editor/contents.ts'
import { canLink, linkCopies, unlink } from './editor/linked.ts'
import { isSliced } from './editor/rounding.ts'
import { isBent, warpedPaths, type Warp } from './editor/warp.ts'
import { DEFAULT_PUSH, type PushSettings } from './editor/push.ts'
import { brushShapeFrom } from './editor/brushPicture.ts'
import { shapePreset } from './editor/brushShapes.ts'
import { piecesOf, splitAll, withBuilt } from './editor/pieces.ts'
import { canBeShapes, placeWordShapes, wordShapes } from './editor/wordShapes.ts'
import { fillPages, runsOffPage } from './text/fillPages.ts'
import { changeTexts, continueText, editFlowPart, storyBoxes } from './text/textFlow.ts'
import { changeText, fitText, keepOnPage, newTextBox, textIndexAt, textLayout, textLocalPoint, textName } from './text/textLayer.ts'
import { straighten, textAlongShape } from './text/textAlong.ts'
import { countOn, countsOn, hasList, listKey, listRange, movePoints, paragraphAt, styleParagraphs } from './text/listPoints.ts'
import { pastedWords, putWords, type PastedWords } from './text/pastedWords.ts'
import { KEYS as SPAN_KEYS, PARAGRAPH_KEYS, sharedStyle, styleAt, styleRange, wholeParagraphs } from './text/spans.ts'
import { TOOLS } from './tools.ts'
import { useTurnIntoShapes } from './hooks/useTurnIntoShapes.tsx'
import { isRtl, live, msg, t, useLanguage } from './i18n/i18n.ts'

type DialogId = 'new' | 'export' | 'search' | 'help' | 'discard' | 'resize' | 'rename' | 'layout' | 'sizes' | 'layouts' | 'install' | 'find' | 'versions' | 'fromList' | 'refill' | 'pageIdeas' | 'batch' | 'link' | 'show' | 'chart' | 'code' | 'calendar' | 'lessons' | 'ideas' | 'logo'

// Room left around a fitted design for the floating hint and zoom controls.
const FIT_PADDING = 64
// Room around a fitted page. On a phone the page may go nearly to the sides: every bit of it counts.
const fitRoom = (width: number) => ({ padding: FIT_PADDING, paddingX: width < 560 ? 20 : FIT_PADDING })
// On a phone on its side the page is as tall as the room, between the buttons in the corners, or as
// wide as it, between the rows of buttons: whichever shows it bigger.
const LOW_ROOM = 340
const LOW_EDGE = 14
const LOW_CORNERS = 192
function fitPage(page: { width: number; height: number }, area: { width: number; height: number }, allowUpscale: boolean, top = 0): Viewport {
  const fit = (room: { padding: number; paddingX: number }) => fitViewport(page.width, page.height, area.width, area.height, { allowUpscale, top, ...room })
  if (area.height >= LOW_ROOM || area.width < area.height) return fit(fitRoom(area.width))
  const tall = fit({ padding: LOW_EDGE, paddingX: LOW_CORNERS })
  const wide = fit({ padding: 56, paddingX: LOW_EDGE })
  return tall.zoom >= wide.zoom ? tall : wide
}
// A lesson's bar sits at the top, taller on a phone; the page starts under it.
const lessonRoom = (width: number) => (width < 640 ? 130 : 36)
const MAX_RECENT_COLORS = 9
const NOTICE_MS = 3500

// The same faint dots the canvas draws, so the empty workspace matches it.
// A faint dot grid says "this is the table your page sits on" without drawing the eye.
const DOT_BACKGROUND = {
  backgroundImage: 'radial-gradient(rgba(27, 33, 48, 0.09) 0.85px, transparent 1.1px)',
  backgroundSize: '28px 28px',
}

const DEFAULT_BRUSH = BRUSH_PRESETS.find((p) => p.id === 'pen')!
const DEFAULT_ERASER = ERASER_PRESETS.find((p) => p.id === 'block')!

// Select the sky looks at the picture this big (its longer side, in pixels): plenty for an edge
// that hugs the hills, and quick.
const SKY_PICTURE_SIDE = 640

// Look pictures in the Adjust panel are drawn this big (in screen pixels, before the screen's sharpness).
const LOOK_PICTURE_SIZE = 66

// Everything that shows on a design, small enough for the AI, and a key that stands for it.
function aiPicture(d: EditorDocument) {
  const scale = Math.min(1, AI_PICTURE_SIDE / Math.max(d.width, d.height))
  const width = Math.max(1, Math.round(d.width * scale))
  const height = Math.max(1, Math.round(d.height * scale))
  const picture = () => {
    const small = createCanvas(width, height)
    const ctx = small.getContext('2d', { willReadFrequently: true })!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(flattenDocument(d), 0, 0, width, height)
    return ctx.getImageData(0, 0, width, height)
  }
  return { key: pictureKey(d, width, height), width, height, picture }
}

// Stands for everything that shows on a design, so the AI can tell when it's still the same picture.
const layerListIds = new WeakMap<Layer[], number>()
let nextLayerListId = 1
function pictureKey(d: EditorDocument, width: number, height: number): string {
  let list = layerListIds.get(d.layers)
  if (!list) layerListIds.set(d.layers, (list = nextLayerListId++))
  return `${d.id}:${list}:${d.background}:${JSON.stringify(d.pageGradient ?? null)}:${width}x${height}:${d.layers.map(layerVersion).join(',')}`
}
// A number that stands for one picture's pixels, so the AI knows when it's the same photo.
const canvasIds = new WeakMap<HTMLCanvasElement, number>()
function canvasKey(canvas: HTMLCanvasElement): number {
  let id = canvasIds.get(canvas)
  if (!id) canvasIds.set(canvas, (id = nextLayerListId++))
  return id
}

// How much of the picture around a fix it may copy from, in design pixels.
const HEAL_MIN_MARGIN = 48
// How long the design must stay the same before the magic selection gets it ready.
const MAGIC_PREPARE_DELAY_MS = 600
const HEAL_MAX_MARGIN = 400
// How much of the page an SVG takes when it is added, and how big it's drawn when it has to be a picture.
const SVG_FIT = 0.4
const SVG_SIDE = 1600

// Phone photos (HEIC), TIFFs and Photoshop files don't always count as pictures, so they're named too.
const PICTURE_FILES = 'image/*,.heic,.heif,.tif,.tiff,.psd'
// Opening a design also takes PDFs (each page becomes a page of the design) and videos.
const OPEN_FILES = `${PICTURE_FILES},${VIDEO_FILES},.pdf,application/pdf,.psd,.psb,.docx,.docm,.dotx,.doc`

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

const LINE_UP_LABELS: Record<LineUpEdge, string> = live({
  left: msg('Line up left edges'),
  center: msg('Line up centers'),
  right: msg('Line up right edges'),
  top: msg('Line up tops'),
  middle: msg('Line up middles'),
  bottom: msg('Line up bottoms'),
})

// The color a shape or text shows in the Color panel.
function colorOfThing(layer: Layer, target: ColorTarget, fallback: string): string {
  if (layer.kind === 'text') return layer.style.color
  if (layer.kind !== 'shape') return fallback
  if (isLineShape(layer.geometry) || target === 'outline') return layer.outline?.color ?? '#1b1d23'
  return layer.fill.kind === 'color' ? layer.fill.color : fallback
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function hasFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer.types).includes('Files')
}

function canvasBytes(canvas: HTMLCanvasElement): number {
  return canvas.width * canvas.height * 4
}

function fullFrame(doc: EditorDocument): TransformBox {
  return boxFromRect({ x: 0, y: 0, width: doc.width, height: doc.height })
}

// Photos and pictures can be cropped on their own; talking characters are drawn, so they can't be.
// Tools that never put down a color.
const COLORLESS_TOOLS = new Set<ToolId>(['crop', 'eraser', 'heal', 'clone', 'push', 'hand', 'zoom', 'cut'])

function canCropPhoto(layer: Layer): layer is PixelLayer {
  return layer.kind === 'raster' && layer.visible && !layer.locked && !layer.character && !isBlank(layer.canvas)
}

// A photo, or a shape or words with a photo inside, can get another photo instead.
function canSwapPhoto(layer: Layer): boolean {
  return layer.kind === 'raster' ? hasOwnPixels(layer) && !isBlank(layer.canvas) : layerPhoto(layer) !== null
}

// True while any window is open over the design, also those that keep track of themselves.
function windowOpen(): boolean {
  return document.querySelector('dialog[open], [aria-modal="true"]') !== null
}

// True for keys pressed in an open menu, which moves through its choices with them.
function inMenu(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[role="menu"]') !== null
}

function cropRatio(shape: CropShape, doc: { width: number; height: number }): number | null {
  if (shape === 'original') return doc.width / doc.height
  if (shape === 'square') return 1
  if (shape === 'portrait') return 4 / 5
  if (shape === 'wide') return 16 / 9
  return null
}

// The crop frame always stays upright, with a real size, and never larger than a design can be.
function tidyCropBox(box: TransformBox): TransformBox {
  const width = Math.min(MAX_DOCUMENT_SIDE, Math.max(1, Math.abs(box.width)))
  const height = Math.min(MAX_DOCUMENT_SIDE, Math.max(1, Math.abs(box.height)))
  return { cx: box.cx, cy: box.cy, width, height, rotation: 0 }
}

// Why a layer can't be adjusted right now, in plain words, or null if it can.
function adjustProblem(doc: EditorDocument, layer: Layer): string | null {
  if (!layer.visible) return t('“{name}” is hidden. Click its light bulb in the Layers panel to show it, then adjust it.', { name: layer.name })
  if (layer.kind === 'raster' && isBlank(layerPixels(layer).canvas)) {
    return t('There is nothing on “{name}” to adjust yet. Pick another layer in the Layers panel, or paint something first.', { name: layer.name })
  }
  if (doc.selection && layer.kind !== 'raster') {
    return t('Shapes are adjusted as a whole. Press {keys} to clear the selection, then adjust “{name}”.', { keys: shortcut('mod', 'D'), name: layer.name })
  }
  if (!adjustArea(doc, layerPixels(layer), NO_ADJUSTMENTS)) {
    return t("The selected area doesn't cover anything on “{name}”. Select another part, or press {keys} to adjust the whole layer.", { name: layer.name, keys: shortcut('mod', 'D') })
  }
  return null
}

const SHAPE_NAMES: Record<ShapeType, string> = live({ rectangle: msg('Rectangle'), ellipse: msg('Oval'), polygon: msg('Polygon'), star: msg('Star'), line: msg('Line'), path: msg('Drawn shape') })
const COMBINE_LABELS: Record<CombineMode, string> = live({
  join: msg('Join shapes'),
  cut: msg('Cut out shapes'),
  overlap: msg('Keep the overlap'),
  apart: msg('Cut away the overlap'),
})

const DRAW_LABELS: Record<ShapeType, string> = live({
  rectangle: msg('Draw rectangle'),
  ellipse: msg('Draw oval'),
  polygon: msg('Draw polygon'),
  star: msg('Draw star'),
  line: msg('Draw line'),
  path: msg('Draw shape'),
})

// How the next shape will look. Lines use `line` for their color and thickness.
interface ShapeDefaults {
  geometry: ShapeGeometry
  // One of the ready shapes (a heart, a speech bubble…), drawn instead of `geometry`.
  ready: string | null
  fill: string | null
  // When set, new shapes are filled with this gradient instead of `fill`.
  gradient: Gradient | null
  outline: ShapeOutline | null
  line: ShapeOutline
}

const DEFAULT_SHAPES: ShapeDefaults = {
  geometry: { type: 'rectangle', corners: 0, sides: 6, arrow: false },
  ready: null,
  fill: '#3b5bfd',
  gradient: null,
  outline: null,
  line: { color: '#1b1d23', width: 8 },
}

// What the Shape panel shows for new lines while Draw is picked and no shape is: a wave.
const SAMPLE_DRAWN_LINE: ShapePath = {
  closed: false,
  nodes: [
    { x: -0.5, y: 0, in: { x: -0.5, y: 0 }, out: { x: -0.3, y: -0.5 }, smooth: false },
    { x: 0.5, y: 0, in: { x: 0.3, y: 0.5 }, out: { x: 0.5, y: 0 }, smooth: false },
  ],
}

// What the Shape panel shows for new pen shapes while the Pen is picked and no shape is.
const SAMPLE_PEN_PATH: ShapePath = {
  closed: true,
  nodes: [
    { x: 0, y: -0.5, in: { x: 0, y: -0.5 }, out: { x: 0, y: -0.5 }, smooth: false },
    { x: 0.5, y: 0.5, in: { x: 0.5, y: 0.5 }, out: { x: 0.5, y: 0.5 }, smooth: false },
    { x: -0.5, y: 0.5, in: { x: -0.5, y: 0.5 }, out: { x: -0.5, y: 0.5 }, smooth: false },
  ],
}

const NEW_OUTLINE_WIDTH = 4

// Pictures added to a design fit inside this much of it.
const PLACE_FIT = 0.8

// The picture's box when added to a design: its real size, or shrunk to fit, centered on `at`.
function placementBox(canvas: HTMLCanvasElement, doc: EditorDocument, at: Point): TransformBox {
  const scale = Math.min(1, (doc.width * PLACE_FIT) / canvas.width, (doc.height * PLACE_FIT) / canvas.height)
  return { cx: Math.round(at.x), cy: Math.round(at.y), width: canvas.width * scale, height: canvas.height * scale, rotation: 0 }
}

// Makes something at a size, smaller and smaller (down to half) until it fits.
function shrinkToFit<T>(size: number, make: (size: number) => T, fits: (made: T) => boolean): T {
  const smallest = Math.max(4, size * 0.5)
  let made = make(size)
  while (!fits(made) && size > smallest) {
    size = Math.max(smallest, size * 0.92)
    made = make(size)
  }
  return made
}

function nameFromFile(file: File): string {
  const dot = file.name.lastIndexOf('.')
  return (dot > 0 ? file.name.slice(0, dot) : file.name).trim() || t('Photo')
}

function cropRect(box: TransformBox): Rect {
  const x = Math.round(box.cx - box.width / 2)
  const y = Math.round(box.cy - box.height / 2)
  return { x, y, width: Math.round(box.width), height: Math.round(box.height) }
}

// What browsers hand an installed app when files are opened with it.
interface LaunchQueue {
  setConsumer: (consumer: (params: { files?: (FileSystemHandle | FileSystemFileHandle)[] }) => void) => void
}

// The text (or table) at one moment of typing, and where the cursor or the picked letters were.
interface TypingMoment {
  layer: TextLayer
  cell?: TextEditState['cell']
  pick: { start: number; end: number } | null
}

interface TextEditState {
  layer: TextLayer
  isNew: boolean
  caret: number | 'all'
  // The text as it was before typing started.
  original: TextLayer | null
  // Typing in a table's cell: the table as it is while typing, which cell, and the table before.
  cell?: { table: TableLayer; row: number; column: number; original: TableLayer }
  // New words inside this shape, kept together with it.
  inside?: string
  // What undo and redo go through while typing goes on.
  steps?: TypingHistory<TypingMoment>
  // Where to put the cursor after going back or forward.
  restore?: { start: number; end: number }
}

// How the picked words look: a setting they don't share keeps the whole text's.
function wordsLook(layer: TextLayer, pick: { start: number; end: number }): TextStyle {
  const { scale = 1, ...look } = sharedStyle(layer.spans, layer.style, pick.start, pick.end)
  return { ...layer.style, ...look, size: layer.style.size * scale }
}

// Ctrl+B, Ctrl+I and Ctrl+U, on any keyboard language.
function isMark(event: KeyboardEvent): 'bold' | 'italic' | 'underline' | null {
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return null
  return event.code === 'KeyB' ? 'bold' : event.code === 'KeyI' ? 'italic' : event.code === 'KeyU' ? 'underline' : null
}

// Typing in one cell of a table: its words are typed in a box laid right over the cell.
function typeInCell(table: TableLayer, row: number, column: number, caret: number | 'all', original: TableLayer): TextEditState {
  return { layer: placedCell(table, row, column), isNew: false, caret, original: null, cell: { table, row, column, original } }
}

// Clicking under a day's date (or any words at the top of a tall cell) writes on a new line there,
// never in the middle of what the cell says. Null when there is no empty room under its words.
function lineBelow(table: TableLayer, row: number, column: number, original: TableLayer): TextEditState | null {
  const words = table.cells[row][column]
  if (table.place !== 'top' || !words.trim() || words.endsWith('\n')) return null
  const longer = withCell(table, row, column, `${words}\n`)
  // No room: the row would have to grow.
  if (longer.box.height !== table.box.height) return null
  return typeInCell(longer, row, column, words.length + 1, original)
}

// The table being typed in, without the new line of `lineBelow` when nothing was written on it.
function typedTable({ table, row, column, original }: NonNullable<TextEditState['cell']>): TableLayer {
  const before = original.cells[row]?.[column]
  return before && table.cells[row][column] === `${before}\n` ? withCell(table, row, column, before) : table
}

// What keeping the typed words does to the design: new text joins it, changed text is updated, and
// text with every letter taken out is removed. Null when nothing was changed.
function keepTyping({ layer: typed, original, isNew, cell, inside }: TextEditState): { label: string; update: (d: EditorDocument) => EditorDocument } | null {
  if (cell) {
    const table = typedTable(cell)
    if (table === cell.original || JSON.stringify(table.cells) === JSON.stringify(cell.original.cells)) return null
    return { label: t('Edit table'), update: (d) => replaceLayer(d, keepingOthers(d, table, cell.original)) }
  }
  const { emptyEnd: _, ...layer } = typed
  const words = layer.noteOf ? noteWords(layer) : layer.text
  const empty = !words.trim()
  // Names follow the words, unless the text was given a name of its own.
  const autoNamed = !original || !!layer.noteOf || original.name === textName(original.text)
  const named = { ...layer, name: autoNamed ? textName(words) : original.name }
  if (isNew) {
    if (empty) return null
    if (inside) return { label: t('Write inside a shape'), update: (d) => writtenInside(d, inside, named) }
    return { label: t('Add text'), update: (d) => ({ ...insertLayerAboveActive(d, named), selection: null }) }
  }
  // A box the text runs on from is never removed for being empty: the story fills it again.
  if (original?.flow) {
    if (sameText({ ...layer, box: original.box, wrap: original.wrap }, original)) return null
    return {
      label: t('Edit text'),
      update: (d) => {
        const next = editFlowPart(d, layer.id, layer.text, layer.spans)
        // A look chosen for all of the text while typing goes to every box of it.
        if (layer.style === original.style && layer.styleId === original.styleId) return next
        return changeTexts(next, storyBoxes(next, layer).map((l) => l.id), (box) => ({ ...box, style: layer.style, styleId: layer.styleId }))
      },
    }
  }
  if (empty) return { label: layer.noteOf ? t('Delete the note') : t('Delete text'), update: (d) => removeLayer(d, layer.id) }
  // The notes of a design all look the same.
  if (layer.noteOf && original && layer.style !== original.style) {
    return {
      label: t('Edit text'),
      update: (d) => changeTexts(replaceLayer(d, keepingOthers(d, named, original)), allNotes(d).filter((l) => l.id !== layer.id).map((l) => l.id), (l) => fitText({ ...l, style: layer.style })),
    }
  }
  if (original && sameText(layer, original) && named.name === original.name) return null
  return { label: t('Edit text'), update: (d) => replaceLayer(d, keepingOthers(d, named, original)) }
}

// New words right above the shape they're inside, kept together with it.
function writtenInside(doc: EditorDocument, shapeId: string, text: TextLayer): EditorDocument {
  const shape = doc.layers.find((l) => l.id === shapeId)
  if (!shape) return { ...insertLayerAboveActive(doc, text), selection: null }
  const group = shape.group ?? { id: createId('group'), name: text.name }
  return {
    ...doc,
    layers: doc.layers.flatMap((l): Layer[] => (l.id === shape.id ? [{ ...l, group }, { ...text, group }] : [l])),
    activeLayerId: text.id,
    selection: null,
  }
}

// The color of one part of a table, and the table with that part in a new color.
function tablePartColor(table: TableLayer, part: TablePart): string | null {
  if (part === 'heading') return table.header
  if (part === 'stripes') return table.stripes
  if (part === 'lines') return table.lines.kind === 'none' ? null : table.lines.color
  if (part === 'background') return table.background ?? '#ffffff'
  return table.style.color
}

function colorTablePart(table: TableLayer, part: TablePart, color: string): TableLayer {
  if (part === 'heading') return { ...table, header: color }
  if (part === 'stripes') return { ...table, stripes: color }
  if (part === 'lines') return { ...table, lines: { ...table.lines, color } }
  if (part === 'background') return { ...table, background: color }
  return { ...table, style: { ...table.style, color } }
}

type TextDefaults = Omit<TextStyle, 'size'> & { size: number | null }

// True if typing changed nothing worth an undo step.
function sameText(a: TextLayer, b: TextLayer): boolean {
  const round = (box: TransformBox) => [box.cx, box.cy, box.width, box.height, box.rotation].map((n) => n.toFixed(3)).join()
  return a.text === b.text && a.wrap === b.wrap && a.styleId === b.styleId && a.along === b.along && JSON.stringify(a.style) === JSON.stringify(b.style) && JSON.stringify(a.spans) === JSON.stringify(b.spans) && round(a.box) === round(b.box)
}

// Text or a table that was typed in, with what changed meanwhile outside the typing (made see-through, locked or
// given another name in the Layers list) kept.
function keepingOthers<T extends Layer>(doc: EditorDocument, typed: T, original: T | null): T {
  const now = doc.layers.find((l) => l.id === typed.id)
  if (!original || !now) return typed
  const { visible, locked, opacity } = now
  return { ...typed, visible, locked, opacity, name: now.name === original.name ? typed.name : now.name }
}

// True if a change while typing changed nothing worth an undo step.
function sameTyping(a: TextEditState, b: TextEditState): boolean {
  if (a.cell || b.cell) return a.cell?.table === b.cell?.table
  // A look waiting on an empty line counts too.
  return sameText(a.layer, b.layer) && JSON.stringify(a.layer.emptyEnd) === JSON.stringify(b.layer.emptyEnd)
}

interface TransformState {
  session: TransformSession
  box: TransformBox
}

// The crop frame belongs to one version of the design: once the layers or size change (after
// cropping, or by undo), it starts again around the whole design.
interface CropState {
  layers: EditorDocument['layers']
  width: number
  height: number
  box: TransformBox
  shape: CropShape
  // Cropping just one photo: the whole photo (with parts cropped away before), and the frame around
  // what shows of it now. Null when the whole design is cropped.
  photo: { layer: PixelLayer & { box: TransformBox }; start: TransformBox } | null
}

// The first line of a text, short enough to fit a row of the font list.
function fontSample(text: string): string {
  const line = text.trim().split('\n')[0].trim()
  return line.length > 30 ? `${line.slice(0, 30).trimEnd()}…` : line
}

export default function App() {
  // Everything is drawn again in the new words when the language changes.
  const language = useLanguage()
  const editor = useEditor()
  const { doc } = editor
  // Text being typed: new text (not in the design until it has words) or text already there.
  const [textEdit, setTextEditState] = useState<TextEditState | null>(null)
  const textEditRef = useRef<TextEditState | null>(null)
  // Words still being typed are saved along the way too, so closing the window never loses them.
  // Asking again gives the same design until something changes, so nothing is saved twice.
  const typedDesignRef = useRef<{ doc: EditorDocument; edit: TextEditState; typed: EditorDocument } | null>(null)
  const autosave = useAutosave(editor, textEdit, (design) => {
    const edit = textEditRef.current
    if (!edit) return design
    const last = typedDesignRef.current
    if (last?.doc === design && last.edit === edit) return last.typed
    const typed = keepTyping(edit)?.update(design) ?? design
    typedDesignRef.current = { doc: design, edit, typed }
    return typed
  })
  const app = useInstallApp()
  const [viewport, setViewport] = useState<Viewport>({ zoom: 1, panX: 0, panY: 0 })
  // For a lesson's arrow, which needs the latest view between draws.
  const viewportRef = useRef(viewport)
  viewportRef.current = viewport
  const panelColorRef = useRef<(hex: string) => void>(() => {})
  // A new design starts on Arrange: clicking never paints by surprise.
  const [tool, setToolState] = useState<ToolId>('move')
  // The grid and the rulers, as chosen last time.
  const [showGrid, setShowGrid] = useRememberedChoice('pixel-studio-grid')
  const [showRulers, setShowRulers] = useRememberedChoice('pixel-studio-rulers')
  // True while a mouse button or finger is down on the design, so the quick bar keeps out of the way.
  const [pressing, setPressing] = useState(false)
  useEffect(() => {
    const up = () => setPressing(false)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [])
  const [dialog, setDialog] = useState<DialogId | null>(null)
  // What goes into the logo files.
  const [logoIds, setLogoIds] = useState<string[]>([])
  // The lesson going on now, if any. `go` counts them, so the same lesson can start over.
  const [lessonOn, setLesson] = useState<{ lesson: Lesson; watch: boolean; go: number; docId: string } | null>(null)
  // Opening another design, or closing this one, ends it.
  const lesson = lessonOn && lessonOn.docId === doc?.id ? lessonOn : null
  const roomOnTop = (width: number) => (lesson ? lessonRoom(width) : 0)
  // Wide screens keep the panels beside the design; narrower ones open one over it when asked.
  const wide = useMediaQuery(WIDE_SCREEN)
  const phone = useMediaQuery(PHONE_SCREEN)
  const short = useMediaQuery(SHORT_SCREEN)
  // Where the buttons that open the panels are, seen from the tool's hint.
  const panelButtons = wide ? undefined : short ? 'beside' : 'above'
  const [openPanel, setOpenPanel] = useState<OpenPanel | null>(null)
  // The video studio: the same design, with its pages as scenes, a timeline and moves.
  const [videoMode, setVideoMode] = useRememberedChoice('pixel-studio-video-studio')
  // In the video studio, whether the panel shows how things move, or how they look.
  const [videoTab, setVideoTab] = useState<'moves' | 'look'>('moves')
  // Video files no design uses anymore are let go of, once the app is up and quiet.
  useEffect(() => {
    const timer = window.setTimeout(() => void tidyClips(), 8000)
    return () => window.clearTimeout(timer)
  }, [])
  // The window of objects and icons to add.
  const [objects, setObjects] = useState(false)
  const [characters, setCharacters] = useState(false)
  const [player, setPlayer] = useState<{ from: number; download?: boolean } | null>(null)
  // Which kind of ready layout the layouts dialog shows first.
  const [layoutsKind, setLayoutsKind] = useState<KindChoice>('all')
  const [layoutsStart, setLayoutsStart] = useState<string | undefined>(undefined)
  // Bigger and sharper, or Words from a picture, open for a photo.
  // The photo "Show me ideas" is about.
  const [ideasFor, setIdeasFor] = useState<string | null>(null)
  const [pictureHelper, setPictureHelper] = useState<{ kind: PictureHelperKind; layerId: string } | null>(null)
  // What the Download window starts with.
  // The chart or code being changed (missing for a new one), and what kind a new code starts as.
  const [madePicked, setMadePicked] = useState<LayerGroup | null>(null)
  const [codeStart, setCodeStart] = useState<CodeKind>('qr')
  const [signsOpen, setSignsOpen] = useState(false)
  const signWaiting = useRef<string | null>(null)
  const [exportStart, setExportStart] = useState<{ format: ExportFormat; picked?: boolean; sheet?: SheetKind }>({ format: 'png' })
  // A file made for sharing that took so long the browser wants Share pressed again.
  const readyToShare = useRef<{ doc: EditorDocument; key: string; blob: Blob } | null>(null)
  // Margins and columns being chosen, shown on the design before they're kept.
  const [layoutPreview, setLayoutPreview] = useState<PageLayout | null>(null)
  const shownDoc = useMemo(() => (doc && layoutPreview ? { ...doc, layout: layoutPreview } : null), [doc, layoutPreview])
  const [notice, setNotice] = useState<Notice | null>(null)
  const [dropActive, setDropActive] = useState(false)
  const [spaceHeld, setSpaceHeld] = useState(false)
  const [altHeld, setAltHeld] = useState(false)
  const [designCount, setDesignCount] = useState(0)
  const [newDesignName, setNewDesignName] = useState(t('My design 1'))
  const [color, setColor] = useState('#1b1d23')
  const [recentColors, setRecentColors] = useState<string[]>([])
  // A color of the design being changed everywhere: what it was, what it is now, and the design
  // from before, so each pick starts again from there. It ends when something else is picked.
  const [recolor, setRecolor] = useState<{ from: string; now: string; before: EditorDocument; key: string; activeLayerId: string; tool: ToolId; changed: boolean } | null>(null)
  const [brush, setBrush] = useState<{ settings: BrushSettings; presetId: string | null }>({
    settings: DEFAULT_BRUSH.settings,
    presetId: DEFAULT_BRUSH.id,
  })
  const [eraser, setEraser] = useState<{ settings: BrushSettings; presetId: string | null }>({
    settings: DEFAULT_ERASER.settings,
    presetId: DEFAULT_ERASER.id,
  })
  const [selectionShape, setSelectionShape] = useState<SelectionShape>('rectangle')
  const [selectionMode, setSelectionMode] = useState<SelectionMode>('replace')
  // Once a selection is let go, the next drag starts a fresh one again (not "take away" from nothing).
  const hadSelectionRef = useRef(false)
  useEffect(() => {
    const has = !!doc?.selection
    if (hadSelectionRef.current && !has) setSelectionMode('replace')
    hadSelectionRef.current = has
  }, [doc?.selection])
  const [transformEdit, setTransformEdit] = useState<TransformState | null>(null)
  const [keepProportions, setKeepProportions] = useState(true)
  // Moving the selected part of a picture fills the gap it leaves (see gapFill.ts).
  const [fillGap, setFillGap] = useState(true)
  // Bumped when a gap has been filled, so the preview shows it.
  const [, setGapsFilled] = useState(0)
  useEffect(() => onGapFilled(() => setGapsFilled((n) => n + 1)), [])
  const [cropEdit, setCropEdit] = useState<CropState | null>(null)
  // Whether the Crop tool cuts just the picked photo, or the whole design.
  const [cropPhotoOnly, setCropPhotoOnly] = useState(false)
  // The right-click menu: where it opens, and whether it's for things picked or for the page.
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; thing: boolean } | null>(null)
  const closeContextMenu = useCallback(() => setContextMenu(null), [])
  const [fillTolerance, setFillTolerance] = useState(0.15)
  const [healSize, setHealSize] = useState(40)
  // What the Fix brush does: take spots away, or make red eyes dark again.
  const [healMode, setHealMode] = useState<HealMode>('spots')
  const [pushSettings, setPushSettings] = useState<PushSettings>(DEFAULT_PUSH)
  // Fade: the brush that softly hides parts, whether it hides or brings back, and the ready-made
  // fade being pointed at (shown on the design before it's chosen).
  const [fadeBrush, setFadeBrush] = useState<HideBrush>(DEFAULT_HIDE_BRUSH)
  const [fadeMode, setFadeMode] = useState<HideMode>('hide')
  const [fadePreview, setFadePreview] = useState<FadeSide | null>(null)
  // Copy paint: its brush, whether the copy follows along from stroke to stroke, and the spot it
  // copies from (with how far that is from where painting started, while it follows along).
  const [copyBrush, setCopyBrush] = useState<CopyBrush>({ size: 40, softness: 0.5, opacity: 1 })
  const [copyAligned, setCopyAligned] = useState(true)
  const [copyFrom, setCopyFrom] = useState<{ docId: string; layerId: string; point: Point; offset: Point | null } | null>(null)
  // Selecting by color: how similar a color must be, and whether only touching parts count.
  const [colorTolerance, setColorTolerance] = useState(0.12)
  const [colorTouching, setColorTouching] = useState(true)
  // A softer, bigger or smaller selection edge being tried out on `base`, before it's kept.
  const [edgeEdit, setEdgeEdit] = useState<{ base: Selection; soften: number; grow: number } | null>(null)
  // Adjustments being tried on one layer (and selection); they start over when either changes.
  const [adjustEdit, setAdjustEdit] = useState<{ layer: Layer; selection: Selection | null; settings: Adjustments } | null>(null)
  // The last ones that were kept.
  const adjustKeptRef = useRef<typeof adjustEdit>(null)
  // A part of the Adjust panel asked for from the menu or search ("Match colors", "Clean grain").
  const [adjustFocus, setAdjustFocus] = useState<{ part: 'match' | 'denoise' | 'dehaze'; at: number } | null>(null)
  const [shapeDefaults, setShapeDefaults] = useState<ShapeDefaults>(DEFAULT_SHAPES)
  const [readyShapesAsked, setReadyShapesAsked] = useState(false)
  // Which part of a shape the Color panel colors.
  const [colorTarget, setColorTarget] = useState<ColorTarget>('fill')
  // Which color of a gradient fill the Color panel colors.
  const [gradientStop, setGradientStop] = useState(0)
  // Which effect's color the Color panel colors, while one is picked in the Effects panel.
  const [effectColor, setEffectColor] = useState<{ layerId: string; kind: EffectColorKind } | null>(null)
  // The Effects panel starts folded, so the Layers panel stays in view until effects are wanted.
  const [effectsOpen, setEffectsOpen] = useState(false)
  // While on, dragging on the selected shape slides the photo inside it.
  const [photoMoving, setPhotoMoving] = useState(false)
  // Several things picked together with Arrange. Picking isn't an undo step, so it's kept here
  // rather than in the design.
  const [pickedState, setPicked] = useState<string[] | null>(null)
  // True while pressing and holding to see how the design looked before adjusting.
  const [comparing, setComparing] = useState(false)
  // The look kept by Copy the look, for Paste the look.
  const lookRef = useRef<Look | null>(null)
  // The letters picked while typing: the Text and Color panels change just those words.
  const [textPick, setTextPickState] = useState<{ start: number; end: number } | null>(null)
  const textPickRef = useRef<{ start: number; end: number } | null>(null)
  // The part last nudged with the arrow keys, to keep moving it from where it was picked up.
  const nudgeRef = useRef<{ session: MoveSession; dx: number; dy: number; layer: Layer; selection: Selection; fillGap: boolean } | null>(null)
  // How the next new text looks. Its size fits the design unless one was chosen.
  const [textDefaults, setTextDefaults] = useState<TextDefaults>({ ...DEFAULT_TEXT_STYLE, size: null })
  const workspaceRef = useRef<HTMLElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  // What the next picked file is for: opening a design, adding a photo, or filling a shape (its id).
  const fileModeRef = useRef<'open' | 'place' | 'pages' | 'collage' | 'scenes' | 'ideas' | { into: string } | { swap: string }>('open')
  // Whether something is being painted, dragged or drawn on the design right now (the canvas says).
  const busyRef = useRef(() => false)
  const pendingDiscardRef = useRef<(() => void) | null>(null)
  // After picking a color, go back to the drawing tool you came from.
  const lastDrawToolRef = useRef<'brush' | 'eraser'>('brush')
  const workspace = useElementSize(workspaceRef)

  const problem = (message: string) => setNotice({ message, tone: 'problem' })
  const inform = (message: string) => setNotice({ message, tone: 'info' })
  // Turn a picture into shapes (pro: Image Trace); the new shapes end up picked together.
  const traceShapes = useTurnIntoShapes(editor, { problem, inform }, (ids) => (setTool('move'), pickMany(ids)))
  const straightenPhoto = useStraighten(editor, problem)
  const cleanScan = useCleanScan(editor, problem)
  // Move the corners of a photo: fit it to a place, or make a slanted page face front.
  const corners = useCorners(editor, problem)
  // Make copies: copies of what is picked in a row, a grid or around a circle, shown before they're kept.
  const repeat = useRepeat(editor, problem)
  const steps = useSteps(editor, problem)
  const collage = useCollage(editor, problem)
  const buildShape = useBuildShape(editor, problem)
  const wholeLogo = useWholeLogo(editor, problem, inform)
  // The newer things tried out right on the design, each with its own card, kept with Done and left with
  // Cancel. Only one is open at a time.
  const trial = [buildShape, wholeLogo].find((one) => one.pending) ?? null
  // A card at the top of the view takes the place of the hint, and of the buttons that open the panels.
  // Where there is hardly any height, the cards at the bottom reach the top too.
  const topCard = !!(straightenPhoto.panel || cleanScan.panel || corners.panel)
  const cardOpen = topCard || (short && !!(repeat.panel || steps.panel || collage.panel || trial))
  // Commands read the design through this, so they see changes made earlier in the same click.
  const current = () => editor.getDoc()

  // Confirmations like "Copied" go away by themselves; problems stay until dismissed.
  useEffect(() => {
    if (notice?.tone !== 'info' || notice.stays) return
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS)
    return () => window.clearTimeout(timer)
  }, [notice])

  // When the window changes size or a phone or tablet is turned, keep whatever was in the middle of
  // the view in the middle. A design shown whole stays whole (not while typing, when the keyboard on
  // the screen takes some of the room for a moment).
  const lastWorkspaceRef = useRef(workspace)
  useLayoutEffect(() => {
    const last = lastWorkspaceRef.current
    lastWorkspaceRef.current = workspace
    if (!last.width || !last.height) return
    const dx = (workspace.width - last.width) / 2
    const dy = (workspace.height - last.height) / 2
    if (!dx && !dy) return
    const design = editor.getDoc()
    setViewport((v) => {
      for (const allowUpscale of [false, true]) {
        if (!design || !workspace.width || !workspace.height || textEditRef.current) break
        const fit = (size: { width: number; height: number }) => fitPage(design, size, allowUpscale, roomOnTop(size.width))
        const was = fit(last)
        if (Math.abs(was.zoom / v.zoom - 1) < 1e-6 && Math.hypot(was.panX - v.panX, was.panY - v.panY) < 1) return fit(workspace)
      }
      return panBy(v, dx, dy)
    })
  }, [workspace])

  // With Arrange and a selection, handles are ready around the selected part of the layer.
  // A new layer or selection, including one brought back by undo, starts fresh handles.
  const activeNow = doc ? activeLayer(doc) : undefined
  // Blur the background: its slider shows in the Arrange bar until Apply or Cancel.
  const blurBackground = useBlurBackground({ editor, active: activeNow, showing: tool === 'move', setNotice })
  // The spot Copy paint copies from, while its picture is still there.
  const copySource = copyFrom && doc && copyFrom.docId === doc.id && doc.layers.some((l) => l.id === copyFrom.layerId && l.kind === 'raster') ? copyFrom : null
  // A selection edge being tried out counts only while its selection is still the one shown.
  const edgeShown = edgeEdit && tool === 'select' && doc?.selection === edgeEdit.base ? edgeEdit : null
  const edgePreview = useMemo(
    () => (edgeShown && (edgeShown.soften > 0 || edgeShown.grow !== 0) ? refineSelection(edgeShown.base, edgeShown) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [edgeShown?.base, edgeShown?.soften, edgeShown?.grow],
  )
  const edgeChanged = !!edgeShown && (edgeShown.soften > 0 || edgeShown.grow !== 0)
  const transformOn = tool === 'move' && !!doc?.selection
  const session = useMemo(
    () => (transformOn && doc ? startTransform(doc, fillGap) : null),
    // Only the layer and the selection matter; other changes to the design keep the same handles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transformOn, activeNow, doc?.selection, fillGap],
  )
  const transform: TransformState | null = session && {
    session,
    box: transformEdit?.session === session ? transformEdit.box : session.original,
  }
  const setTransformBox = (box: TransformBox) => session && setTransformEdit({ session, box })

  // While the Crop tool is on, a frame is ready, starting around the whole design, or around what
  // shows of the picked photo.
  const cropTarget = useMemo(() => (tool === 'crop' && activeNow && canCropPhoto(activeNow) ? activeNow : null), [tool, activeNow])
  const freshCrop = useMemo((): CropState | null => {
    if (tool !== 'crop' || !doc) return null
    const start = cropPhotoOnly && cropTarget ? photoFrame(cropTarget) : null
    // Its corners show square meanwhile, so the whole picture can be seen.
    const layer = start && cropTarget ? uncropped(withRound(cropTarget, 0)) : null
    return { layers: doc.layers, width: doc.width, height: doc.height, box: start ?? fullFrame(doc), shape: 'free', photo: start && layer ? { layer, start } : null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool, doc?.layers, doc?.width, doc?.height, cropPhotoOnly, cropTarget])
  const crop: CropState | null = freshCrop && cropEdit && doc && cropEdit.layers === doc.layers && cropEdit.width === doc.width && cropEdit.height === doc.height ? cropEdit : freshCrop
  const setCrop = (box: TransformBox, shape: CropShape) => crop && setCropEdit({ ...crop, box, shape })

  const transformChanged = !!transform && !isIdentity(transform.box, transform.session.original)
  const cropStart = crop?.photo?.start ?? (doc && fullFrame(doc))
  const cropChanged = !!crop && !!cropStart && !isIdentity(crop.box, cropStart)

  // While the Adjust tool is on, the selected layer (or its selected part) shows the adjustments
  // live. Why it can't be adjusted, if that's the case.
  const adjustOn = tool === 'adjust'
  const adjustBlocked = useMemo(
    () => (adjustOn && doc ? (activeNow ? adjustProblem(doc, activeNow) : t('Pick something on your design to adjust it, or click it in the Layers panel.')) : null),
    // Only the layer, its pixels and the selection matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [adjustOn, activeNow, doc?.selection, editor.revision, language],
  )
  const adjustLayer = adjustOn && !adjustBlocked ? activeNow : undefined
  // A whole layer keeps its adjustments as a setting that can be changed again; a selected part is
  // changed in its pixels.
  const adjustWhole = !doc?.selection
  const storedAdjust = adjustWhole && adjustLayer?.adjust ? adjustLayer.adjust : NO_ADJUSTMENTS
  // They stay while something else about the layer changes (its name, its lock, an effect).
  const adjustments =
    adjustEdit && adjustLayer && adjustEdit.layer.id === adjustLayer.id && (adjustEdit.layer.adjust ?? null) === (adjustLayer.adjust ?? null) && adjustEdit.selection === (doc?.selection ?? null) ? adjustEdit.settings : storedAdjust
  const adjustChanged = !!adjustLayer && !sameAdjustments(adjustments, storedAdjust)
  const setAdjustments = (settings: Adjustments) => {
    const d = current()
    const layer = d && activeLayer(d)
    if (d && layer) setAdjustEdit({ layer, selection: d.selection, settings })
  }
  const screenScale = viewport.zoom * (window.devicePixelRatio || 1)
  // The preview may lag a moment behind a slider being dragged, so the slider itself never stutters.
  const previewSettings = useDeferredValue(adjustments)
  const adjustPreview = useMemo((): LayerOverride | null => {
    // Right after Apply or Cancel the preview stops at once, never showing old settings on new pixels.
    if (!adjustChanged || !adjustLayer || !doc) return null
    if (adjustWhole) return { layerId: adjustLayer.id, layer: { ...adjustLayer, adjust: isNeutral(previewSettings) ? null : previewSettings } }
    if (isNeutral(previewSettings)) return null
    return { layerId: adjustLayer.id, parts: previewParts(doc, adjustLayer.kind === 'raster' ? settleLayer(adjustLayer) : layerPixels(adjustLayer), previewSettings, screenScale) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adjustChanged, adjustLayer, adjustWhole, doc?.selection, doc?.width, doc?.height, previewSettings, screenScale, editor.revision])
  const lookPictures = useMemo(
    () =>
      doc && adjustLayer
        ? lookThumbnails(doc, layerPixels(adjustLayer), LOOKS.map((look) => look.settings), LOOK_PICTURE_SIZE * (window.devicePixelRatio || 1))
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [adjustLayer, doc?.selection, editor.revision],
  )

  // The photo's pixels as they are, for the light curve's tones and the automatic fixes.
  const adjustSample = useMemo(
    () => (doc && adjustLayer ? pixelsToMeasure(doc, layerPixels(adjustLayer)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [adjustLayer, doc?.selection, editor.revision],
  )
  const adjustHistogram = useMemo(() => {
    if (!adjustSample) return null
    const counts = new Uint32Array(256)
    for (let i = 0; i < adjustSample.length; i += 4) {
      if (adjustSample[i + 3] >= 128) counts[Math.round(0.2126 * adjustSample[i] + 0.7152 * adjustSample[i + 1] + 0.0722 * adjustSample[i + 2])]++
    }
    return counts
  }, [adjustSample])
  const matchPart = useMatchColors({ doc, layer: adjustLayer, sample: adjustSample, settings: adjustments, onChange: setAdjustments })
  // "Fix light" and "Fix colors" set some sliders; the rest stay as they are.
  const autoAdjust = (fix: (data: Uint8ClampedArray) => Partial<Adjustments>) => {
    if (adjustSample) setAdjustments({ ...adjustments, ...fix(adjustSample) })
  }

  // Keeps the adjustments: as the layer's setting, or (for a selected part) in its pixels.
  function applyAdjust() {
    const d = current()
    const layer = d && activeLayer(d)
    const settings = tidyAdjustments(adjustments)
    setAdjustEdit(null)
    setComparing(false)
    // Not twice, when the same click asks again (by then something else may be picked).
    if (!adjustChanged || !d || !layer || adjustKeptRef.current === adjustEdit) return
    adjustKeptRef.current = adjustEdit
    if (!d.selection) {
      editor.change(isNeutral(settings) ? t('Remove adjustments') : adjustmentLabel(settings), (doc) =>
        updateLayer(doc, layer.id, { adjust: isNeutral(settings) ? null : settings }),
      )
      return
    }
    if (layer.kind !== 'raster') return
    const area = adjustArea(d, layerPixels(layer), settings)
    if (area) editor.paint(adjustmentLabel(settings), layer.id, area, (ctx, l) => paintAdjusted(ctx, l, d, settings, area))
  }

  function cancelAdjust() {
    setAdjustEdit(null)
    setComparing(false)
  }

  // Shapes: with Arrange or Shapes, the selected shape's look is changed in the Shape panel, and
  // the Color panel colors it. With Shapes and no shape selected, they set how new shapes look.
  const editingShape = (tool === 'move' || tool === 'shape' || tool === 'pen' || tool === 'draw') && activeNow?.kind === 'shape' ? activeNow : null
  const shapePanelOn = !!doc && (editingShape !== null || tool === 'shape' || tool === 'pen' || tool === 'draw')
  // A photo inside the picked shape or text can be slid around with "Move photo".
  const photoMoveOn = photoMoving && tool === 'move' && !textEdit && !!layerPhoto(activeNow)

  // The fill new shapes get.
  function defaultFill(): ShapeFill {
    const { fill, gradient } = shapeDefaults
    if (gradient) return { kind: 'gradient', gradient }
    return fill ? { kind: 'color', color: fill } : { kind: 'none' }
  }

  function newShape(box: TransformBox, names: string[]): ShapeLayer {
    const { outline, line } = shapeDefaults
    const ready = shapeDefaults.ready ? readyShape(shapeDefaults.ready) : null
    const geometry = (ready && readyShapeGeometry(ready.id)) ?? shapeDefaults.geometry
    const isLine = geometry.type === 'line'
    return {
      id: createId('layer'),
      kind: 'shape',
      name: nextNumberedName(ready ? t(ready.name) : SHAPE_NAMES[geometry.type], names),
      visible: true,
      opacity: 1,
      locked: false,
      adjust: null,
      box,
      geometry,
      fill: isLine ? { kind: 'none' } : defaultFill(),
      outline: isLine ? line : outline,
    }
  }

  // A shape drawn with the Pen (its path in design coordinates). A closed one is filled like other
  // shapes; an open one is a line.
  function newPenShape(designPath: ShapePath, names: string[]): ShapeLayer {
    const { box, path } = fitPathToBox(designPath)
    const { outline, line } = shapeDefaults
    const closed = designPath.closed
    const fill = closed ? defaultFill() : { kind: 'none' as const }
    return {
      id: createId('layer'),
      kind: 'shape',
      name: nextNumberedName(closed ? t('Drawn shape') : t('Curve'), names),
      visible: true,
      opacity: 1,
      locked: false,
      adjust: null,
      box,
      geometry: { type: 'path', corners: 0, sides: 6, ...(closed ? { arrow: false } : arrowsOf(shapeDefaults.geometry)), path },
      fill,
      outline: closed ? (outline ?? (fill.kind === 'none' ? line : null)) : line,
    }
  }

  const pen = usePen({
    doc,
    getDoc: () => editor.getDoc(),
    onCreate: (path) => {
      const d = current()
      if (!d) return
      const shape = newPenShape(path, d.layers.map((l) => l.name))
      editor.change(path.closed ? t('Draw shape') : t('Draw curve'), (doc) => ({ ...insertLayerAboveActive(doc, shape), selection: null }))
    },
    onChange: (layerId, patch, label, mergeKey) => editor.change(label, (d) => updateShape(d, layerId, patch), mergeKey ? { mergeKey } : undefined),
    preview: (path) => newPenShape(path, []),
  })

  // Closing the tab asks first while changes are still being saved, if they couldn't be saved in the
  // browser and haven't been downloaded either, or while something is being tried out that only
  // becomes part of the design when it's finished.
  const tryingOut =
    transformChanged || cropChanged || adjustChanged || pen.drawing || straightenPhoto.pending || cleanScan.pending || corners.pending || repeat.pending || steps.pending || collage.pending || !!trial
  const unsafeToLeave =
    tryingOut || autosave.status === 'unsaved' || autosave.status === 'saving' || (autosave.status === 'failed' && editor.isDirty)
  useEffect(() => {
    if (!unsafeToLeave) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      // Older browsers and Safari only ask when this is set too.
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsafeToLeave])

  // Draw: a line drawn by hand becomes smooth curves that stay sharp. Ending where it started makes a
  // closed shape, with no fill yet, so nothing unexpected appears; the Shape panel can fill it.
  const [drawSteady, setDrawSteady] = useState(0.5)
  function drawnLine(spots: HandSpot[], zoom: number) {
    const d = current()
    if (!d) return
    const { line } = shapeDefaults
    const drawn = freehandPath(spots, {
      tolerance: (0.5 + drawSteady * 4) / zoom,
      closeDistance: Math.max(12 / zoom, line.width),
      steady: drawSteady,
    })
    if (!drawn) return
    const { box, path } = fitPathToBox(drawn.path)
    const closed = drawn.path.closed
    const { thickThin: _t, widths: _w, ...plain } = line
    const outline: ShapeOutline = closed ? plain : drawn.widths ? { ...line, thickThin: 'hand', widths: drawn.widths } : line.thickThin === 'hand' ? plain : line
    const shape: ShapeLayer = {
      id: createId('layer'),
      kind: 'shape',
      name: nextNumberedName(closed ? t('Drawn shape') : t('Drawing'), d.layers.map((l) => l.name)),
      visible: true,
      opacity: 1,
      locked: false,
      adjust: null,
      box,
      geometry: { type: 'path', corners: 0, sides: 6, ...(closed ? { arrow: false } : arrowsOf(shapeDefaults.geometry)), path },
      fill: { kind: 'none' },
      outline,
    }
    editor.change(closed ? t('Draw shape') : t('Draw line'), (doc) => ({ ...insertLayerAboveActive(doc, shape), selection: null }))
  }

  // Why the picked things can't be made into one shape, or null when they can.
  function combineProblem(d: EditorDocument, ids: string[]): string | null {
    const things = d.layers.filter((l) => ids.includes(l.id))
    if (things.some((l) => l.kind !== 'shape' || !combinable(l))) return t('Only shapes can be made into one shape. Pick just shapes (not lines, text or photos).')
    if (things.some((l) => l.locked)) return t('Something picked is locked. Unlock it first.')
    return null
  }

  // Makes one shape out of the picked shapes. It takes the look of the bottom one and its place.
  function combineShapes(ids: string[], mode: CombineMode) {
    const d = current()
    if (!d) return
    const reason = combineProblem(d, ids)
    if (reason) return problem(reason)
    const shapes = d.layers.filter((l): l is ShapeLayer => ids.includes(l.id) && l.kind === 'shape')
    const paths = combinePaths(shapes, mode)
    const bottom = shapes[0]
    if (!paths.length) return problem(mode === 'overlap' ? t('These shapes don’t overlap, so nothing would be left.') : t('Nothing would be left of the shapes.'))
    const shape = shapeWithPaths(bottom, paths, createId('layer'), nextNumberedName(t('Shape'), d.layers.map((l) => l.name)))
    const label = COMBINE_LABELS[mode]
    editor.change(label, (doc) => {
      const at = doc.layers.findIndex((l) => l.id === bottom.id)
      const kept = doc.layers.filter((l, i) => i === at || !ids.includes(l.id)).map((l) => (l.id === bottom.id ? shape : l))
      return tidyGroups({ ...doc, layers: kept, activeLayerId: shape.id, selection: null })
    })
    pickOne(shape.id)
  }

  // Cutting, joining and reshaping shapes (cutActions.ts): each one step to undo.
  function applyCut(label: string, make: (d: EditorDocument) => CutResult, mergeKey?: string) {
    const d = current()
    if (!d) return
    const result = make(d)
    if ('problem' in result) return problem(result.problem)
    editor.change(label, () => tidyGroups(result.doc), mergeKey ? { mergeKey } : undefined)
    // Several pieces stay picked together, which only Arrange does, so they can be moved or joined.
    if (result.picked.length > 1) {
      setTool('move')
      pickMany(result.picked)
    } else pickOne(result.picked[0] ?? '')
  }
  const cutShapes = (from: Point, to: Point, click: boolean, reach: number) => applyCut(click ? t('Cut line') : t('Cut shape'), (d) => cutDesign(d, from, to, click, reach))
  const eraseShapePart = (layerId: string, line: Point[], radius: number) => applyCut(t('Erase'), (d) => eraseOnShape(d, layerId, line, radius))
  const joinLineEnds = (ids: string[]) => applyCut(ids.length > 1 ? t('Join ends') : t('Close the line'), (d) => joinEnds(d, ids))
  const lineIntoShape = (layerId: string) => applyCut(t('Line into shape'), (d) => outlineToShape(d, layerId))
  // Growing starts again from the shape as it was when the slider was first moved.
  const growFrom = useRef<{ key: string; layer: ShapeLayer } | null>(null)
  function growOrShrink(layerId: string, amount: number, key: string) {
    const d = current()
    const layer = d?.layers.find((l) => l.id === layerId)
    if (!d || layer?.kind !== 'shape') return
    if (growFrom.current?.key !== key) growFrom.current = { key, layer }
    const original = growFrom.current.layer
    const from = { ...d, layers: d.layers.map((l) => (l.id === layerId ? original : l)) }
    if (amount === 0) {
      editor.change(t('Grow or shrink'), () => from, { mergeKey: key })
      return
    }
    applyCut(t('Grow or shrink'), () => growShape(from, layerId, amount), key)
  }

  // Turns any shape into a pen shape with the same look, so its points can be changed one by one.
  function editPoints(layerId: string) {
    const d = current()
    const layer = d?.layers.find((l) => l.id === layerId)
    if (layer?.kind !== 'shape') return
    // Round corners stay changeable: only a bend, a slice or a hole becomes real points.
    if (isBent(layer.geometry) || isSliced(layer.geometry)) {
      // A bent shape keeps its bend as real points, so they can be moved one by one.
      const w = Math.max(Math.abs(layer.box.width), 1e-6)
      const h = Math.max(Math.abs(layer.box.height), 1e-6)
      const [path, ...parts] = warpedPaths(layer.geometry, w, h, polygonPoints(layer.geometry, w, h))
      const { warp: _w, round: _r, slice: _s, hole: _h, ...straight } = layer.geometry
      editor.change(t('Edit points'), (doc) => updateShape(doc, layer.id, { geometry: { ...straight, type: 'path', path, ...(parts.length ? { parts } : {}) } }))
    } else if (layer.geometry.type !== 'path') {
      const w = Math.abs(layer.box.width)
      const h = Math.abs(layer.box.height)
      // Its corners stay as round as they were, and can each be changed.
      const sharp = { ...layer.geometry, corners: 0 }
      const round = layer.geometry.type === 'rectangle' ? layer.geometry.corners : layer.geometry.round
      const path = geometryToPath(sharp, Math.max(w, 1e-6), Math.max(h, 1e-6), polygonPoints(layer.geometry, w, h))
      editor.change(t('Edit points'), (doc) => updateShape(doc, layer.id, { geometry: { ...sharp, type: 'path', path, ...(round ? { round } : {}) } }))
    }
    editor.select(layer.id)
    setTool('pen')
    inform(t('Drag the points or lines to reshape it. Click a line to add a point; double-click a point to make it sharp or smooth.'))
  }

  function drawNewShape(box: TransformBox) {
    settle()
    const d = current()
    if (!d) return
    const shape = newShape(box, d.layers.map((l) => l.name))
    editor.change(DRAW_LABELS[shape.geometry.type], (doc) => ({ ...insertLayerAboveActive(doc, shape), selection: null }))
    const made = current()
    if (made && blendsIn(made, shape)) inform(t('It has the same color as what is behind it. Pick another color to make it stand out.'))
    // Back to Arrange, with handles on the new shape, ready to place and color it.
    setToolState('move')
  }

  // Changes the selected shape, or how new shapes look when none is selected.
  function changeShape(label: string, patch: (shape: ShapeLayer) => Partial<ShapeLayer>, defaults: (d: ShapeDefaults) => ShapeDefaults, mergeKey?: string) {
    const d = current()
    const layer = d && activeLayer(d)
    if (layer?.kind === 'shape' && (tool === 'move' || tool === 'shape' || tool === 'pen' || tool === 'draw')) {
      // With several things picked, every shape among them changes.
      const many = manyIn(d)
      const shapes = many && d ? d.layers.filter((l): l is ShapeLayer => many.includes(l.id) && l.kind === 'shape') : [layer]
      editor.change(label, (doc) => shapes.reduce((next, s) => updateShape(next, s.id, patch(s)), doc), {
        mergeKey: mergeKey && `${mergeKey}:${shapes.map((s) => s.id).join()}`,
      })
      // While drawing, the next lines look like the one just changed.
      if (tool === 'draw') setShapeDefaults(defaults)
    } else {
      setShapeDefaults(defaults)
    }
  }

  const shapeShown: ShapeLayer | null = !shapePanelOn
    ? null
    : (editingShape ??
      (tool === 'pen' ? newPenShape(SAMPLE_PEN_PATH, []) : tool === 'draw' ? newPenShape(SAMPLE_DRAWN_LINE, []) : newShape({ cx: 0, cy: 0, width: 1, height: 1, rotation: 0 }, [])))
  const shapeIsLine = !!shapeShown && isLineShape(shapeShown.geometry)
  const shapeTarget: ColorTarget = shapeIsLine ? 'outline' : colorTarget
  // The color the Color panel shows while coloring a shape.
  const shapeColor: string | null = !shapeShown
    ? null
    : shapeTarget === 'outline'
      ? shapeShown.outline?.gradient
        ? shapeShown.outline.gradient.stops[Math.min(gradientStop, shapeShown.outline.gradient.stops.length - 1)].color
        : (shapeShown.outline?.color ?? '#1b1d23')
      : shapeShown.fill.kind === 'color'
        ? shapeShown.fill.color
        : shapeShown.fill.kind === 'gradient'
          ? shapeShown.fill.gradient.stops[Math.min(gradientStop, shapeShown.fill.gradient.stops.length - 1)].color
          : shapeShown.fill.kind === 'pattern'
            ? gradientStop === 1
              ? (shapeShown.fill.pattern.background ?? '#ffffff')
              : shapeShown.fill.pattern.color
            : color

  // A gradient for the picked shapes, or for new shapes when none is picked.
  function changeGradient(gradient: Gradient, label: string, mergeKey?: string) {
    changeShape(label, () => ({ fill: { kind: 'gradient', gradient } }), (d) => ({ ...d, gradient }), mergeKey ?? `shape-gradient-${label}`)
  }

  // The page's gradient. Its first color is also kept as the page's color.
  function changePageGradient(gradient: Gradient, label: string, mergeKey?: string) {
    editor.change(label, (d) => ({ ...d, background: gradient.stops[0].color, pageGradient: gradient }), { mergeKey: mergeKey ?? `page-gradient-${label}` })
  }

  function changePageFillKind(kind: 'color' | 'gradient') {
    const d = current()
    if (!d || (kind === 'gradient') === !!(d.background && d.pageGradient)) return
    if (kind === 'gradient') {
      setGradientStop(0)
      changePageGradient(gradientFrom(d.background ?? '#ffffff'), t('Page gradient'))
    } else {
      editor.change(t('Page color'), (doc) => ({ ...doc, background: doc.background ?? '#ffffff', pageGradient: null }))
    }
  }

  // A pattern for the picked shapes. New shapes start plain, so nothing is kept for them.
  function changePattern(pattern: Pattern, label: string, mergeKey?: string) {
    changeShape(label, () => ({ fill: { kind: 'pattern', pattern } }), (d) => d, mergeKey ?? `shape-pattern-${label}`)
  }

  function changeFillKind(kind: 'color' | 'gradient' | 'pattern') {
    if (!shapeShown || shapeShown.fill.kind === kind) return
    const fill = shapeShown.fill
    if (kind === 'pattern') {
      setGradientStop(0)
      const main = fill.kind === 'color' ? fill.color : fill.kind === 'gradient' ? fill.gradient.stops[0].color : color
      changePattern(startingPattern(main, softTint(main), shapeShown.box.width, shapeShown.box.height), t('Pattern fill'))
    } else if (kind === 'gradient') {
      setGradientStop(0)
      changeGradient(gradientFrom(fill.kind === 'color' ? fill.color : color), t('Gradient fill'))
    } else {
      const hex = fill.kind === 'gradient' ? fill.gradient.stops[0].color : fill.kind === 'pattern' ? fill.pattern.color : (shapeDefaults.fill ?? DEFAULT_SHAPES.fill!)
      changeShape(t('Fill color'), () => ({ fill: { kind: 'color', color: hex } }), (d) => ({ ...d, fill: hex, gradient: null }))
    }
  }

  function colorShape(hex: string) {
    rememberColor(hex)
    if (shapeTarget === 'outline' && shapeShown?.outline?.gradient) {
      const gradient = shapeShown.outline.gradient
      const index = Math.min(gradientStop, gradient.stops.length - 1)
      changeOutline({ gradient: { ...gradient, stops: gradient.stops.map((s, i) => (i === index ? { ...s, color: hex } : s)) } }, t('Gradient color'), `outline-gradient-color-${index}`)
    } else if (shapeTarget === 'outline') {
      changeShape(
        shapeIsLine ? t('Line color') : t('Outline color'),
        (s) => ({ outline: { ...s.outline, color: hex, width: s.outline?.width || NEW_OUTLINE_WIDTH } }),
        (d) => (shapeIsLine ? { ...d, line: { ...d.line, color: hex } } : { ...d, outline: { ...d.outline, color: hex, width: d.outline?.width || NEW_OUTLINE_WIDTH } }),
        'shape-outline-color',
      )
    } else if (shapeShown?.fill.kind === 'gradient') {
      const gradient = shapeShown.fill.gradient
      const index = Math.min(gradientStop, gradient.stops.length - 1)
      changeGradient({ ...gradient, stops: gradient.stops.map((s, i) => (i === index ? { ...s, color: hex } : s)) }, t('Gradient color'), `shape-gradient-color-${index}`)
    } else if (shapeShown?.fill.kind === 'pattern') {
      const pattern = shapeShown.fill.pattern
      if (gradientStop === 1) changePattern({ ...pattern, background: hex }, t('Pattern background'), 'shape-pattern-background')
      else changePattern({ ...pattern, color: hex }, t('Pattern color'), 'shape-pattern-color')
    } else {
      changeShape(t('Fill color'), () => ({ fill: { kind: 'color', color: hex } }), (d) => ({ ...d, fill: hex, gradient: null }), 'shape-fill-color')
    }
  }

  // With several things picked, the Color panel colors every shape and text among them (a shape's
  // fill or outline, as chosen in the Shape panel; photos inside shapes stay).
  function colorMany(hex: string) {
    const d = current()
    const many = manyIn(d)
    if (!d || !many) return
    rememberColor(hex)
    const colored = (l: Layer): Layer => {
      if (l.kind === 'text') return changeText(l, { style: { color: hex, gradient: null } })
      if (l.kind !== 'shape') return l
      if (isLineShape(l.geometry) || shapeTarget === 'outline') {
        const { gradient: _, ...outline } = l.outline ?? { color: hex, width: NEW_OUTLINE_WIDTH }
        return { ...l, outline: { ...outline, color: hex, width: outline.width || NEW_OUTLINE_WIDTH } }
      }
      return l.fill.kind === 'photo' || l.fill.kind === 'gradient' ? l : { ...l, fill: { kind: 'color', color: hex } }
    }
    editor.change(t('Color'), (doc) => ({ ...doc, layers: doc.layers.map((l) => (many.includes(l.id) ? colored(l) : l)) }), { mergeKey: `color:${many.join()}` })
  }

  function changeGeometry(patch: Partial<ShapeGeometry>) {
    const label = 'corners' in patch || 'round' in patch ? t('Round corners') : 'sides' in patch ? t('Change sides') : 'arrow' in patch || 'arrowLook' in patch || 'arrowSize' in patch ? t('Arrow heads') : t('Change shape')
    const changed = (geometry: ShapeGeometry) => {
      const next = { ...geometry, ...patch }
      // A choice put back to how it was isn't kept.
      for (const key of ['arrowStart', 'arrowLook', 'arrowSize', 'round', 'slice', 'hole'] as const) if (next[key] === undefined) delete next[key]
      return next
    }
    changeShape(label, (s) => ({ geometry: changed(s.geometry) }), (d) => ('slice' in patch || 'hole' in patch ? d : { ...d, geometry: changed(d.geometry) }), `shape-${Object.keys(patch)[0]}`)
  }

  // Round corners on the picked photos, or 'circle' to cut them to circles.
  function roundPhotos(ids: string[], round: number | 'circle') {
    const change = (l: Layer) => (ids.includes(l.id) && canCropPhoto(l) ? (round === 'circle' ? asCircle(l) : withRound(l, round)) : l)
    editor.change(round === 'circle' ? t('Circle') : t('Round corners'), (d) => ({ ...d, layers: d.layers.map(change) }), { mergeKey: round === 'circle' ? undefined : `round:${ids.join()}` })
  }

  // For the Arrange bar and for the action: nothing when something else than photos is picked.
  function roundControls(photos: Layer[]): ArrangeBarControls['round'] {
    if (!photos.length || !photos.every(canCropPhoto)) return undefined
    const ids = photos.map((l) => l.id)
    const value = photos[0].round ?? 0
    const circle = photos.every(({ box, round }) => round === 1 && !!box && Math.abs(Math.abs(box.width) - Math.abs(box.height)) < 1.5)
    return { value, circle, onChange: (round) => roundPhotos(ids, round), onCircle: () => roundPhotos(ids, 'circle') }
  }

  // Bends the picked shapes, or makes them straight again. New shapes always start straight.
  function changeWarp(warp: Warp | null, mergeKey?: string) {
    changeShape(
      warp ? t('Bend shape') : t('Straight again'),
      (s) => {
        const { warp: _, ...geometry } = s.geometry
        return { geometry: warp ? { ...geometry, warp } : geometry }
      },
      (d) => d,
      mergeKey,
    )
  }

  function changeOutlineWidth(width: number) {
    changeShape(
      shapeIsLine ? t('Line thickness') : t('Outline width'),
      (s) => ({ outline: width > 0 || shapeIsLine ? { ...s.outline, color: s.outline?.color ?? '#1b1d23', width } : null }),
      (d) => (shapeIsLine ? { ...d, line: { ...d.line, width } } : { ...d, outline: width > 0 ? { ...d.outline, color: d.outline?.color ?? '#1b1d23', width } : null }),
      'shape-outline-width',
    )
  }

  // Solid, dashed or dotted, for the outline (or the line itself).
  function changeOutlineDash(dash: OutlineDash) {
    const label = dash === 'dashed' ? t('Dashed line') : dash === 'dotted' ? t('Dotted line') : t('Solid line')
    const withDash = (outline: ShapeOutline): ShapeOutline => {
      const { dash: _, ...rest } = outline
      return dash === 'solid' ? rest : { ...rest, dash }
    }
    changeShape(
      label,
      (s) => ({ outline: s.outline ? withDash(s.outline) : null }),
      (d) => (shapeIsLine ? { ...d, line: withDash(d.line) } : { ...d, outline: d.outline ? withDash(d.outline) : null }),
    )
  }

  // Ends, corners, where the outline sits, thick and thin, or a gradient along it. A field set to
  // undefined is taken away, so the outline is back to how it starts.
  function changeOutline(patch: Partial<ShapeOutline>, label: string, mergeKey?: string) {
    const apply = (outline: ShapeOutline): ShapeOutline => {
      const next: ShapeOutline = { ...outline, ...patch }
      for (const key of Object.keys(next) as (keyof ShapeOutline)[]) if (next[key] === undefined) delete next[key]
      return next
    }
    changeShape(
      label,
      (s) => ({ outline: s.outline ? apply(s.outline) : null }),
      (d) => (shapeIsLine ? { ...d, line: apply(d.line) } : { ...d, outline: d.outline ? apply(d.outline) : null }),
      mergeKey,
    )
  }

  function changeOutlineKind(kind: 'color' | 'gradient') {
    const outline = shapeShown?.outline
    if (!outline || !!outline.gradient === (kind === 'gradient')) return
    setGradientStop(0)
    if (kind === 'gradient') changeOutline({ gradient: gradientFrom(outline.color) }, shapeIsLine ? t('Line gradient') : t('Outline gradient'))
    else changeOutline({ gradient: undefined, color: outline.gradient?.stops[0].color ?? outline.color }, shapeIsLine ? t('Line color') : t('Outline color'))
  }

  // Changes how the photo inside the picked shape or text sits.
  function setPhotoFill(patch: Partial<PhotoFill>, label: string) {
    const layer = current() && activeLayer(current()!)
    const photo = layerPhoto(layer)
    if (!layer || !photo) return
    editor.change(label, (d) => replaceLayer(d, withPhoto(layer, { ...photo, ...patch })), { mergeKey: `shape-photo-${Object.keys(patch).join()}:${layer.id}` })
  }

  // Places a layer in a new box: resizing and turning never lose any of a picture's quality.
  function placeLayer(layerId: string, box: TransformBox, label: string) {
    const layer = current()?.layers.find((l) => l.id === layerId)
    if (!layer) return
    editor.change(label, (d) => replaceLayer(d, placeInBox(layer, box)), { bytes: layer.kind === 'raster' && !layer.box ? canvasBytes(layer.canvas) : 0 })
  }

  // Picking several things. They count only with Arrange, while they're all still there and the
  // picked layer is one of them.
  function manyIn(d: EditorDocument | null): string[] | null {
    if (!d || !pickedState || tool !== 'move' || d.selection) return null
    const ids = d.layers.filter((l) => pickedState.includes(l.id)).map((l) => l.id)
    return ids.length >= 2 && ids.includes(d.activeLayerId) ? ids : null
  }
  // Something locked among several picked things keeps them all where they are; says so.
  function lockedAmongMany(d: EditorDocument | null): boolean {
    const many = manyIn(d)
    if (!d || !many || !d.layers.some((l) => l.locked && many.includes(l.id))) return false
    problem(t('Something picked is locked. Unlock it first.'))
    return true
  }
  const picked = manyIn(doc)
  // Forget them once they no longer count, so they don't come back later by surprise.
  useEffect(() => {
    if (pickedState && !picked) setPicked(null)
  }, [pickedState, picked])

  // What Arrange and the layer buttons work on: the things picked together, or the picked thing.
  function targets(): string[] {
    const d = current()
    if (!d) return []
    return manyIn(d) ?? (activeLayer(d) ? [d.activeLayerId] : [])
  }

  // Picks just one thing (even inside something kept together), or the page with ''.
  function pickOne(layerId: string) {
    setPicked(null)
    setPhotoMoving(false)
    editor.select(layerId)
  }

  // Picks several things; the top one becomes the picked layer. One picks just it, none the page.
  function pickMany(ids: string[]) {
    const d = current()
    if (!d) return
    const inOrder = d.layers.filter((l) => ids.includes(l.id)).map((l) => l.id)
    if (inOrder.length < 2) return pickOne(inOrder[0] ?? '')
    setPhotoMoving(false)
    setPicked(inOrder)
    editor.select(inOrder[inOrder.length - 1])
  }

  // Shift+click: adds a thing (with everything kept together with it) to what's picked, or takes it away.
  function togglePicked(layerId: string) {
    const d = current()
    if (!d) return
    if (tool !== 'move') setTool('move')
    const now = manyIn(d) ?? (activeLayer(d) ? [d.activeLayerId] : [])
    const these = pickedWith(d, layerId)
    pickMany(these.every((id) => now.includes(id)) ? now.filter((id) => !these.includes(id)) : [...now, ...these])
  }

  // Several things moved, resized or turned together, from one frame around them to another.
  function placeMany(ids: string[], from: TransformBox, to: TransformBox, label: string) {
    const d = current()
    if (!d) return
    const bytes = d.layers.reduce((sum, l) => (ids.includes(l.id) && l.kind === 'raster' && !l.box ? sum + canvasBytes(l.canvas) : sum), 0)
    editor.change(label, (doc) => ({ ...doc, layers: doc.layers.map((l) => (ids.includes(l.id) ? layerInFrame(l, from, to) : l)) }), { bytes })
  }

  // Alt+drag: the dragged things are copied, and the copies land where the drag ended.
  function copyPlaced(ids: string[], from: TransformBox, to: TransformBox) {
    const d = current()
    if (!d) return
    const copies: string[] = []
    const copy = (layer: Layer) => {
      const made = layerInFrame(duplicateLayer(loneNote(layer, d.layers.filter((l) => ids.includes(l.id)))), from, to)
      copies.push(made.id)
      return made
    }
    const bytes = d.layers.reduce((sum, l) => (ids.includes(l.id) ? sum + layerBytes(l) : sum), 0)
    editor.change(t('Copy by dragging'), (doc) => duplicateLayers(doc, ids, copy, (g) => ({ ...g, id: createId('group'), name: t('{name} copy', { name: g.name }) })), { bytes })
    if (copies.length > 1) pickMany(copies)
  }

  const KEEP_TOGETHER_HINT = t('Pick two or more things first: drag a box around them on your design, or hold Shift and click each one.')

  // A name for things kept together, from what's in it: "Circle + Star", or "Circle + 2 more".
  function groupName(d: EditorDocument, ids: string[]): string {
    const names = new Map<string, string>()
    for (const layer of [...d.layers].reverse()) {
      if (ids.includes(layer.id)) names.set(layer.group?.id ?? layer.id, layer.group?.name ?? layer.name)
    }
    const [first, second] = names.values()
    return names.size === 2 ? `${first} + ${second}` : t('{first} + {count} more', { first, count: names.size - 1 })
  }

  // Why the picked things can't be kept together, or null if they can.
  function keepTogetherBlocker(d: EditorDocument | null): string | null {
    const ids = manyIn(d)
    if (!d || !ids) return KEEP_TOGETHER_HINT
    return thingCount(d, ids) < 2 ? t('They are already kept together.') : null
  }

  // The groups of what's picked, which Take apart lets go of.
  function pickedGroups(d: EditorDocument | null): string[] {
    if (!d) return []
    const ids = manyIn(d) ?? (activeLayer(d) ? [d.activeLayerId] : [])
    return [...new Set(d.layers.flatMap((l) => (ids.includes(l.id) && l.group ? [l.group.id] : [])))]
  }

  // Says so when Center or Line up brought something in front, so the photo there doesn't hide it.
  function broughtForward(before: EditorDocument, ids: string[]): boolean {
    const after = current()
    const under = (d: EditorDocument) => ids.map((id) => d.layers.findIndex((l) => l.id === id)).join()
    if (!after || under(after) === under(before)) return false
    inform(t('It would be hidden there, so it came to the front.'))
    return true
  }

  const organize = {
    keepTogether: () => {
      settle()
      const d = current()
      const ids = manyIn(d)
      const blocker = keepTogetherBlocker(d)
      if (!d || !ids || blocker) return problem(blocker ?? KEEP_TOGETHER_HINT)
      const name = groupName(d, ids)
      editor.change(t('Keep together'), (doc) => keepTogether(doc, ids, { id: createId('group'), name }))
      inform(t('Kept together as “{name}”. Click any part to pick it all; double-click to pick just one part.', { name }))
    },
    takeApart: () => {
      settle()
      const groups = pickedGroups(current())
      if (groups.length === 0) return problem(t('Pick something kept together first.'))
      editor.change(t('Take apart'), (d) => groups.reduce((doc, group) => takeApart(doc, group), d))
    },
    tidyUp: () => {
      settle()
      const d = current()
      const ids = manyIn(d)
      if (!d || !ids || thingCount(d, ids) < 2) return problem(KEEP_TOGETHER_HINT)
      if (allFixed(d, ids)) return problem(t('Something picked is locked. Unlock it first.'))
      editor.change(t('Tidy up'), (doc) => tidyUp(doc, ids))
      if (current() === d) inform(t('They are already neat.'))
    },
    lineUp: (edge: LineUpEdge) => {
      settle()
      const d = current()
      const ids = targets()
      if (!d || ids.length === 0) return problem(t('Pick something on your design first.'))
      if (ids.length === 1 && !usableLayer(t('line it up'))) return
      if (allFixed(d, ids)) return problem(t('Something picked is locked. Unlock it first.'))
      editor.change(LINE_UP_LABELS[edge], (doc) => keepInSight(doc, lineUp(doc, ids, edge), ids))
      if (broughtForward(d, ids)) return
      if (current() === d) inform(t('It is already lined up.'))
    },
    spreadOut: (axis: 'x' | 'y') => {
      settle()
      const d = current()
      const ids = manyIn(d)
      if (!d || !ids || thingCount(d, ids) < 3) return problem(t('Pick three or more things first, to space them evenly.'))
      if (allFixed(d, ids)) return problem(t('Something picked is locked. Unlock it first.'))
      editor.change(axis === 'x' ? t('Space evenly across') : t('Space evenly down'), (doc) => spreadOut(doc, ids, axis))
      if (current() === d) inform(t('They are already evenly spaced.'))
    },
    matchSize: (side: MatchSide) => {
      settle()
      const d = current()
      const ids = manyIn(d)
      if (!d || !ids || thingCount(d, ids) < 2) return problem(KEEP_TOGETHER_HINT)
      if (allFixed(d, ids)) return problem(t('Something picked is locked. Unlock it first.'))
      const bytes = d.layers.reduce((sum, l) => (ids.includes(l.id) ? sum + layerBytes(l) : sum), 0)
      editor.change(side === 'width' ? t('Same width') : side === 'height' ? t('Same height') : t('Same size'), (doc) => matchSize(doc, ids, side), { bytes })
      if (current() === d) inform(t('They are already the same.'))
    },
    // Picks everything on the page of the same kind, color or font as what's picked.
    pickLike: (by: LikeBy) => {
      settle()
      const d = current()
      const layer = d && activeLayer(d)
      if (!d || !layer || !canPickLike(layer, by)) return problem(t('Pick something on your design first.'))
      if (tool !== 'move') setTool('move')
      const ids = likeIt(d, layer, by)
      if (ids.length < 2) return inform(t('Nothing else on this page is like it.'))
      pickMany(ids)
      inform(t('{count} things are picked. Move, color or delete them together.', { count: ids.length }))
    },
    // Locks what's picked so it can't be moved or changed by accident, or lets it go again.
    lock: () => {
      settle()
      const d = current()
      const ids = targets()
      const things = d?.layers.filter((l) => ids.includes(l.id)) ?? []
      if (things.length === 0) return problem(t('Pick something on your design first.'))
      const locked = !things.every((l) => l.locked)
      editor.change(locked ? t('Lock layer') : t('Unlock layer'), (doc) => ({ ...doc, layers: doc.layers.map((l) => (ids.includes(l.id) ? { ...l, locked } : l)) }))
      if (locked) inform(t('Locked, so it stays put. Right-click it and choose Unlock layer to move it again.'))
    },
    unlockAll: () => {
      settle()
      editor.change(t('Unlock everything'), (doc) => ({ ...doc, layers: doc.layers.map((l) => (l.locked ? { ...l, locked: false } : l)) }))
    },
  }

  // Effects: the picked object's shadow, glow and outline, and how it mixes with what's below.
  // They're also under the Adjust sliders, so whichever tool people try first, effects are there.
  const effectsLayer =
    doc && !textEdit && !picked && (tool === 'move' || tool === 'shape' || tool === 'pen' || tool === 'text' || (adjustOn && !doc.selection)) ? activeNow : undefined
  const unit = doc ? effectUnit(doc.width, doc.height) : 1
  const effectPictures = useMemo(
    () =>
      doc && effectsLayer && effectsOpen
        ? effectThumbnails(doc, effectsLayer, EFFECT_LOOKS.map((look) => look.effects(unit)), LOOK_PICTURE_SIZE * (window.devicePixelRatio || 1), 66 / 50)
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [effectsLayer, effectsOpen, editor.revision, doc?.background, unit],
  )
  const effectTarget = effectsLayer && effectColor?.layerId === effectsLayer.id && effectColorOf(effectsLayer.effects, effectColor.kind) ? effectColor.kind : null

  function changeEffects(effects: LayerEffects, label: string, slider?: string) {
    const layer = effectsLayer
    if (!layer) return
    editor.change(label, (d) => updateLayer(d, layer.id, { effects: hasEffects(effects) ? effects : null }), { mergeKey: slider && `effects-${slider}:${layer.id}` })
  }

  function changeBlend(mode: BlendMode) {
    const layer = effectsLayer
    if (!layer) return
    editor.change(mode === 'normal' ? t('Mix normally') : t('Mix: {mode}', { mode: blendInfo(mode).name }), (d) => updateLayer(d, layer.id, { blend: mode === 'normal' ? undefined : mode }))
  }

  function colorEffect(hex: string) {
    const layer = effectsLayer
    const kind = effectTarget
    if (!layer || !kind || !layer.effects || !effectColorOf(layer.effects, kind)) return
    rememberColor(hex)
    changeEffects(withEffectColor(layer.effects, kind, hex), EFFECT_COLOR_NAMES[kind], `${kind}-color`)
  }

  // Text: typed right on the design. The Text panel changes the text being typed, or the text
  // picked with Arrange or the Text tool, or (with nothing picked) how new text looks.
  const pickedText = !textEdit && (tool === 'move' || tool === 'text') && activeNow?.kind === 'text' ? activeNow : null
  const textTarget: TextLayer | null = textEdit?.layer ?? pickedText
  // A table's words are set in the Text panel too; its rows, columns and colors in the Table panel.
  const pickedTable = !textEdit && (tool === 'move' || tool === 'text') && activeNow?.kind === 'table' && !(picked && picked.length > 1) ? activeNow : null
  const tableTarget: TableLayer | null = textEdit?.cell?.table ?? pickedTable
  const [tablePart, setTablePart] = useState<TablePart>('words')
  const textPanelOn = !!doc && (textTarget !== null || tableTarget !== null || tool === 'text')
  // Colors from the photos, words that are easy to read, and tidying the whole page.
  const smart = useSmartDesign(editor, { pickedId: activeNow?.id, pickedText, notify: inform })

  // Told whenever the cursor moves while typing, for the one setting that follows it.
  const caretListenersRef = useRef(new Set<() => void>())
  // The cursor between two letters while typing: the room between just those two (pro: Kerning)
  // is the spacing after the first of them.
  const pairControl = useMemo<PairControl>(
    () => ({
      subscribe: (listener) => {
        caretListenersRef.current.add(listener)
        return () => caretListenersRef.current.delete(listener)
      },
      at: () => {
        const pick = textPickRef.current
        const text = textEditRef.current?.layer.text ?? ''
        if (!pick || pick.end !== pick.start || pick.start <= 0 || pick.start >= text.length) return null
        return /\s/.test(text[pick.start - 1] + text[pick.start]) ? null : pick.start
      },
      spacing: (at) => {
        const layer = textEditRef.current?.layer
        return layer ? styleAt(layer.spans, layer.style, at - 1).letterSpacing : 0
      },
      onChange: (at, letterSpacing) => updateTextEdit((layer) => changeText(layer, { spans: styleRange(layer.spans, layer.style, layer.text.length, at - 1, at, { letterSpacing }) }), 'pair'),
    }),
    // updateTextEdit only reads refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  function setTextPick(next: { start: number; end: number } | null) {
    const before = textPickRef.current
    textPickRef.current = next
    for (const listener of caretListenersRef.current) listener()
    // Only picked words show anywhere; the typing point moving on with each letter changes nothing on
    // screen, so it doesn't draw the app again.
    const words = (pick: { start: number; end: number } | null) => !!pick && pick.end > pick.start
    // Moving to another line of a text with a list in it does: the list buttons are for that line.
    const layer = textEditRef.current?.layer
    const otherLine = !!layer && !!before && !!next && hasList(layer) && layer.text.lastIndexOf('\n', before.start - 1) !== layer.text.lastIndexOf('\n', next.start - 1)
    if (!words(before) && !words(next) && !!before === !!next && !otherLine) return
    setTextPickState(next)
  }

  // `step` keeps how it was before as a step for undo while typing: changes with the same name right
  // after each other are one step, and null is a step of its own. Left out: not a step.
  function setTextEdit(next: TextEditState | null, step?: string | null) {
    const before = textEditRef.current
    const pick = textPickRef.current
    if (next?.layer.id !== before?.layer.id) setTextPick(null)
    // While typing, the text already flows around the pictures and shapes on the page.
    const page = current()?.layers
    if (next && page && !next.cell) next = { ...next, layer: wrapTextOn(page, next.layer) }
    if (next) {
      const goesOn = before && (before.cell ? before.cell.table.id === next.cell?.table.id && before.cell.original === next.cell.original : before.layer.id === next.layer.id)
      let steps = (goesOn && before.steps) || emptyTyping<TypingMoment>()
      if (goesOn && step !== undefined && !sameTyping(before, next)) steps = keepStep(steps, { layer: before.layer, cell: before.cell, pick }, step, Date.now())
      next = { ...next, steps, restore: undefined }
    }
    textEditRef.current = next
    setTextEditState(next)
  }

  function updateTextEdit(change: (layer: TextLayer) => TextLayer, step?: string | null) {
    const edit = textEditRef.current
    if (edit) setTextEdit({ ...edit, layer: change(edit.layer) }, step)
  }

  // Undo and redo while typing. False when there is nothing (more) to take back or bring back.
  function stepTyping(step: typeof stepBack | typeof stepForward): boolean {
    const edit = textEditRef.current
    const result = edit?.steps && step(edit.steps, { layer: edit.layer, cell: edit.cell, pick: textPickRef.current })
    if (!result) return false
    const { layer, cell, pick } = result.shown
    if (layer.id !== edit.layer.id) setTextPick(null)
    const end = { start: layer.text.length, end: layer.text.length }
    const next: TextEditState = { ...edit, layer, cell, caret: pick?.start ?? end.start, steps: result.history, restore: { ...(pick ?? end) } }
    textEditRef.current = next
    setTextEditState(next)
    return true
  }

  // A font that loads while typing changes the letters' widths, so the box is fitted again.
  useEffect(
    () =>
      onFontsLoaded(() => {
        const cell = textEditRef.current?.cell
        if (!cell) return updateTextEdit(fitText)
        // Only the fit changed, which is no step to undo.
        const table = fitTable(cell.table)
        setTextEdit(typeInCell(table, cell.row, cell.column, textEditRef.current!.caret, cell.table === cell.original ? table : cell.original))
      }),
    [],
  )

  function newTextStyle(d: EditorDocument, kind?: TextKind): TextStyle {
    const info = kind && TEXT_KINDS[kind]
    return {
      ...textDefaults,
      size: info ? textSizeFor(d.width, d.height, info.size) : (textDefaults.size ?? textSizeFor(d.width, d.height, 0.08)),
      weight: info ? nearestWeight(textDefaults.font, info.weight) : textDefaults.weight,
      lineHeight: info ? info.lineHeight : textDefaults.lineHeight,
      align: info ? info.align : textDefaults.align,
    }
  }

  function textObject(style: TextStyle, box: TransformBox, text: string, wrap: boolean): TextLayer {
    return { id: createId('layer'), kind: 'text', name: textName(text), visible: true, opacity: 1, locked: false, adjust: null, box, text, style, wrap }
  }

  // New text where the Text tool clicked (the first line starts there) or in a dragged box.
  function newTextAt(point: Point, area: Rect | null) {
    settle()
    const d = current()
    if (!d) return
    const style = newTextStyle(d)
    const line = style.size * style.lineHeight
    const layer = area
      ? textObject(style, { cx: area.x + area.width / 2, cy: area.y + line / 2, width: area.width, height: line, rotation: 0 }, '', true)
      : textObject(style, newTextBox(point, style), '', false)
    setTextEdit({ layer: fitText(layer), isNew: true, caret: 0, original: null })
  }

  // A ready-made heading, subheading or paragraph in the middle of the design, its words picked so
  // typing replaces them.
  function addText(kind: TextKind) {
    setTool('text')
    const d = current()
    if (!d) return
    const style = newTextStyle(d, kind)
    const center = { x: d.width / 2, y: d.height / 2 }
    const wrap = kind === 'body'
    const box = wrap ? { cx: center.x, cy: center.y, width: Math.round(d.width * 0.6), height: style.size * style.lineHeight, rotation: 0 } : newTextBox(center, style)
    const fitted = fitText(textObject(style, box, TEXT_KINDS[kind].sample, wrap))
    setTextEdit({ layer: { ...fitted, box: { ...fitted.box, cx: center.x, cy: center.y } }, isNew: true, caret: 'all', original: null })
    void loadFont(style, TEXT_KINDS[kind].sample)
  }

  // Starts typing in text already on the design, with the cursor at `caret`.
  function editText(layerId: string, caret: number | 'all') {
    settle()
    const layer = current()?.layers.find((l) => l.id === layerId)
    if (layer?.kind !== 'text') return
    if (!layer.visible) {
      problem(t('“{name}” is hidden. Click its light bulb in the Layers panel to show it, then change it.', { name: layer.name }))
      return
    }
    pickOne(layerId)
    // Sample words are all picked, so typing puts the real ones in their place.
    setTextEdit({ layer, isNew: false, caret: showsSample(layer) ? 'all' : caret, original: layer })
  }

  // Words inside a shape: starts typing in the middle of it, or goes on with the words that are there.
  function writeInside(shapeId?: string) {
    settle()
    const d = current()
    const shape = d && (d.layers.find((l) => l.id === (shapeId ?? d.activeLayerId)) ?? null)
    if (!d || shape?.kind !== 'shape' || !canFill(shape.geometry)) return problem(t('Pick a shape first: click it on your design.'))
    if (shape.locked) return problem(t('It is locked. Unlock it first.'))
    const there = wordsInside(d, shape)
    if (there) return editText(there.id, there.text.length)
    const room = roomInside(shape)
    const fill = shape.fill.kind === 'color' ? shape.fill.color : shape.fill.kind === 'gradient' ? (shape.fill.gradient.stops[0]?.color ?? '#ffffff') : null
    const style: TextStyle = {
      ...newTextStyle(d, 'body'),
      size: Math.max(6, Math.round(Math.min(room.height * 0.42, room.width * 0.17))),
      align: 'center',
      color: fill ? readableOn(fill) : shape.fill.kind === 'photo' || !isLight(d.background ?? '#ffffff') ? '#ffffff' : '#1b1d23',
    }
    if (tool !== 'move') setTool('move')
    const layer: TextLayer = { ...textObject(style, roomBox(shape, room), '', true), middle: true }
    setTextEdit({ layer: fitText(layer), isNew: true, caret: 0, original: null, inside: shape.id })
  }

  // Starts typing in the cell of a table under a design point.
  function editTable(layerId: string, point: Point) {
    settle()
    const table = current()?.layers.find((l) => l.id === layerId)
    if (table?.kind !== 'table') return
    if (!table.visible) {
      problem(t('“{name}” is hidden. Click its light bulb in the Layers panel to show it, then change it.', { name: table.name }))
      return
    }
    const cell = cellAt(table, point) ?? { row: 0, column: 0 }
    pickOne(layerId)
    const words = placedCell(table, cell.row, cell.column)
    const under = textLocalPoint(words, point).y > Math.abs(words.box.height)
    setTextEdit((under && lineBelow(table, cell.row, cell.column, table)) || typeInCell(table, cell.row, cell.column, textIndexAt(words, point), table))
  }

  // A new table in the middle of the design, ready for typing in its first cell. It reads right to
  // left when the app is in Hebrew or Yiddish.
  function addTable() {
    setTool('text')
    const d = current()
    if (!d) return
    const style = newTextStyle(d, 'body')
    const made = newTable(4, 3, { x: d.width / 2, y: 0 }, Math.round(d.width * 0.7), style, isRtl(), t('Table'))
    const table = { ...made, box: { ...made.box, cy: d.height / 2 } }
    editor.change(t('Add a table'), (doc) => ({ ...insertLayerAboveActive(doc, table), selection: null }))
    setToolState('text')
    setTextEdit(typeInCell(table, 0, 0, 0, table))
  }

  // Where a new chart or code goes: the middle of the page. One being changed stays where it is.
  function madeArea(d: EditorDocument, kind: 'chart' | CodeKind): Rect {
    const now = madePicked && placeOfMade(d, madePicked)
    if (now) return now.rect
    const side = Math.min(d.width, d.height)
    const width = kind === 'chart' ? Math.min(d.width * 0.7, d.height * 1.1) : side * (kind === 'qr' ? 0.3 : 0.45)
    const height = width * (kind === 'chart' ? 0.64 : kind === 'qr' ? 1 : 0.6)
    return { x: (d.width - width) / 2, y: (d.height - height) / 2, width, height }
  }

  // The font and color of its words: what they are now, or something that reads well on the page.
  function madeStyle(d: EditorDocument): TextStyle {
    const now = madePicked && d.layers.find((l) => l.group?.id === madePicked.id && l.kind === 'text')
    if (now?.kind === 'text' && madePicked?.made?.from.kind === 'chart') return { ...now.style, color: chartInkNow(d, madePicked) ?? now.style.color }
    return { ...newTextStyle(d, 'body'), color: isLight(d.background ?? '#ffffff') ? '#1b1d23' : '#ffffff' }
  }

  function openMade(kind: 'chart' | CodeKind | 'picked') {
    settle()
    const d = current()
    if (!d) return
    const group = (kind === 'picked' && activeLayer(d)?.group) || null
    if (kind === 'picked' && !group?.made) return problem(t('Pick a chart first.'))
    if (group && d.layers.some((l) => l.group?.id === group.id && l.locked)) return problem(t('Something picked is locked. Unlock it first.'))
    setMadePicked(group)
    if (kind === 'qr' || kind === 'bars') setCodeStart(kind)
    setDialog(kind === 'chart' || group?.made?.from.kind === 'chart' ? 'chart' : 'code')
  }

  // Puts a chart or code on the page, or changes the one that was opened.
  function keepMade(from: MadeFrom, build: (area: Rect) => Layer[], name: string, label: string) {
    setDialog(null)
    const d = current()
    if (!d) return
    const place = madePicked && placeOfMade(d, madePicked)
    const area = madeArea(d, from.kind === 'chart' ? 'chart' : from.code)
    const made = build(area)
    if (made.length === 0) return
    editor.change(label, (doc) => (madePicked && place ? changeMade(doc, madePicked.id, made, from, place) : addMade(doc, made, from, area, name)))
    setTool('move')
    pickMany(made.map((l) => l.id))
  }

  // Puts a calendar on the design: on this page while it's empty (a single month goes on it anyway),
  // otherwise on new pages after it. Each month's heading and table are kept together.
  async function addCalendar({ spread, months, look }: CalendarPlan) {
    setDialog(null)
    const before = current()
    if (!before) return
    const style = madeStyle(before)
    await loadCalendarFonts(style)
    const d = current()
    if (!d) return
    const empty = d.layers.every((l) => l.everyPage || (l.kind === 'raster' && isBlank(l.canvas)))
    const whole = calendarArea(d)
    // Under what's there already: a photo with its month below it.
    const area = empty || spread !== 'month' ? whole : { ...whole, y: d.height / 2, height: d.height / 2 - whole.y }
    const together = (layers: Layer[], month: CalendarPlan['months'][number]): Layer[] => {
      const group = { id: createId('group'), name: monthTitle(month, look.language) }
      return layers.map((l) => ({ ...l, group }))
    }
    const pages: Layer[][] =
      spread === 'year' ? [yearLayers(months, look, d, style).flatMap((layers, i) => together(layers, months[i]))] : months.map((month) => together(monthLayers(month, look, area, style), month))
    const here = empty || spread === 'month' ? pages[0] : null
    const added = here ? pages.slice(1) : pages
    if (pageCount(d) + added.length > MAX_PAGES) return problem(t('A design can have up to {count} pages, and this one is full.', { count: MAX_PAGES }))
    const template = allPages(d)[pageIndex(d)]
    const made = added.map((layers) => {
      const page = emptyPageLike(template)
      return { ...page, layers: [...page.layers, ...layers], activeLayerId: layers[layers.length - 1].id }
    })
    editor.change(t('Add a calendar'), (doc) => {
      const filled = here ? here.reduce(insertLayerAboveActive, { ...doc, selection: null }) : doc
      const next = insertPages(filled, made)
      return here && made.length ? goToPage(next, pageIndex(filled)) : next
    })
    setTool('move')
    const first = pages[0][0].group!.id
    pickMany(pages[0].filter((l) => l.group!.id === first).map((l) => l.id))
    if (made.length > 1) inform(t('The calendar has {count} pages. Go through them at the bottom of the screen.', { count: pages.length }))
  }

  // Puts a sign in the words being typed, at the end of the picked text, or in new text.
  function putSign(sign: string) {
    const d = current()
    if (!d) return
    if (!textEditRef.current) {
      signWaiting.current = sign
      if (pickedText && !pickedText.pageNumber) return editText(pickedText.id, pickedText.text.length)
      setToolState('text')
      return newTextAt({ x: d.width / 2, y: d.height / 2 }, null)
    }
    const typing = document.querySelector<HTMLElement>('[role="textbox"][contenteditable]')
    if (!typing) return
    if (document.activeElement !== typing) typing.focus({ preventScroll: true })
    document.execCommand('insertText', false, sign)
  }

  // A sign picked before typing began goes in as soon as it has.
  useEffect(() => {
    const sign = signWaiting.current
    if (!sign || !textEdit) return
    // Once the cursor is in its place.
    const timer = window.setTimeout(() => {
      signWaiting.current = null
      putSign(sign)
    })
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textEdit])

  // A note at the bottom of the page: a small number goes where the cursor is (or after the last
  // letter), and typing goes on in the note.
  function addNoteHere() {
    const edit = textEditRef.current
    const from = edit && !edit.cell ? edit.layer : pickedText
    if (!from || !canHaveNotes(from)) return problem(t('Click in a text first, where the number of the note should go.'))
    if (!from.text.trim()) return problem(t('Type some words first. The number of the note goes after them.'))
    const at = Math.min(from.text.length, (edit && textPickRef.current?.end) ?? from.text.length)
    finishText()
    const d = current()
    const made = d && addNote(d, from.id, at, t('Note'), from.flow?.start)
    if (!made) return
    editor.change(t('Add a note'), () => made.doc)
    const page = allPages(current()!).findIndex((p) => p.layers.some((l) => l.id === made.noteId))
    if (page < 0) return
    if (page !== pageIndex(current()!)) editor.goToPage(page)
    const note = current()!.layers.find((l) => l.id === made.noteId)
    if (note?.kind === 'text') editText(note.id, note.text.length)
  }

  // Changes the table being typed in, or the picked table.
  // `cell` is the cell being typed in, so rows and columns are added next to it.
  function changeTable(label: string, change: (table: TableLayer, cell: { row: number; column: number } | null) => TableLayer, mergeKey?: string, follow?: (table: TableLayer) => { row: number; column: number }) {
    const edit = textEditRef.current
    if (edit?.cell) {
      const { row, column, original } = edit.cell
      const typed = typedTable(edit.cell)
      const table = change(typed, { row, column })
      if (table === typed) return
      // The words typed so far and this change are a step each, so Undo never takes back both.
      keepCell()
      editor.change(label, (d) => replaceLayer(d, keepingOthers(d, table, original)), { mergeKey: mergeKey && `${mergeKey}:${table.id}` })
      // Typing goes on in the same cell, wherever it is now.
      const at = follow?.(table) ?? cellSpan(table, Math.min(row, table.cells.length - 1), Math.min(column, table.columnWidths.length - 1))
      const [r, c] = [at.row, at.column]
      setTextEdit(typeInCell(table, r, c, r === row && c === column ? edit.caret : 'all', table))
      return
    }
    const layer = current() && activeLayer(current()!)
    if (layer?.kind !== 'table') return
    editor.change(
      label,
      (d) => {
        const now = d.layers.find((l) => l.id === layer.id)
        return now?.kind === 'table' ? replaceLayer(d, change(now, null)) : d
      },
      { mergeKey: mergeKey && `${mergeKey}:${layer.id}` },
    )
  }

  // Changes the cell being typed in and the cells around it, or says why it can't.
  function changeCell(label: string, why: string, change: (table: TableLayer, row: number, column: number) => TableLayer, follow?: { row: number; column: number }) {
    const cell = textEditRef.current?.cell
    if (!cell) return
    const next = change(cell.table, cell.row, cell.column)
    if (next === cell.table) return problem(why)
    changeTable(label, () => next, undefined, follow && (() => ({ row: cell.row + follow.row, column: cell.column + follow.column })))
  }

  // Tab goes on to the next cell (a new row after the last one); Shift+Tab goes back.
  function nextCell(step: 1 | -1) {
    const cell = textEditRef.current?.cell
    if (!cell) return
    const typed = typedTable(cell)
    let table = typed
    const columns = table.columnWidths.length
    // Cells joined to another have no words of their own, so they're passed over.
    const covered = (i: number) => {
      const span = cellSpan(table, Math.floor(i / columns), i % columns)
      return span.row * columns + span.column !== i
    }
    let index = cell.row * columns + cell.column + step
    while (index >= 0 && index < table.cells.length * columns && covered(index)) index += step
    if (index < 0) return
    if (index >= table.cells.length * columns) {
      const longer = addRow(table, table.cells.length)
      if (longer === table) return
      table = longer
    }
    // Each cell is a step of its own, so Undo takes back one cell and not the whole table.
    keepCell()
    if (table !== typed) editor.change(t('Add a row'), (d) => replaceLayer(d, keepingOthers(d, table, typed)))
    const [row, column] = [Math.floor(index / columns), index % columns]
    setTextEdit(lineBelow(table, row, column, table) ?? typeInCell(table, row, column, 'all', table))
  }

  // Keeps the words typed in a cell so far.
  function keepCell() {
    const edit = textEditRef.current
    const kept = edit?.cell && keepTyping(edit)
    if (kept) editor.change(kept.label, kept.update)
  }

  // Keeps what was typed (new text gets handles ready to place it).
  function finishText() {
    const edit = textEditRef.current
    if (!edit) return
    setTextEdit(null)
    const kept = keepTyping(edit)
    if (!kept) return
    editor.change(kept.label, kept.update)
    if (!edit.isNew) return
    setToolState('move')
    if (edit.inside && current()?.layers.some((l) => l.id === edit.inside)) pickOne(edit.inside)
  }

  function changeTextStyle(patch: Partial<TextStyle>, label: string, mergeKey?: string) {
    // A table's words all look the same.
    const tableNow = current() && activeLayer(current()!)
    if (textEditRef.current?.cell || (!textEditRef.current && tableNow?.kind === 'table' && (tool === 'move' || tool === 'text'))) {
      changeTable(label, (table) => fitTable({ ...table, style: { ...table.style, ...patch } }), mergeKey)
      return
    }
    if (textEditRef.current) {
      const pick = textPickRef.current
      // With some words picked, their font, size, boldness, slant and color change, and how their
      // paragraphs line up; everything else (line spacing, lists) is for the whole text.
      const own = Object.keys(patch).every((key) => key === 'size' || (SPAN_KEYS as readonly string[]).includes(key))
      if (pick && pick.end > pick.start && own) {
        const { size, ...rest } = patch
        const isWhole = ([key]: [string, unknown]) => (PARAGRAPH_KEYS as readonly string[]).includes(key)
        const look = Object.fromEntries(Object.entries(rest).filter((e) => !isWhole(e)))
        const whole = Object.fromEntries(Object.entries(rest).filter(isWhole))
        updateTextEdit((layer) => {
          const { style, text } = layer
          let spans = styleRange(layer.spans, style, text.length, pick.start, pick.end, { ...look, ...(size === undefined ? {} : { scale: size / style.size }) })
          if (Object.keys(whole).length) {
            const lines = wholeParagraphs(text, pick.start, pick.end)
            spans = styleRange(spans, style, text.length, lines.start, lines.end, whole)
          }
          return changeText(layer, { spans })
        }, mergeKey ?? null)
      } else {
        // A list chosen with just a cursor can be for some of the lines.
        if ('list' in patch) setTextPickState(pick)
        const lines = 'list' in patch && pick ? listRange(textEditRef.current.layer, pick.start) : null
        if (lines) return updateTextEdit((layer) => fitText(styleParagraphs(layer, lines, patch as SpanStyle)), mergeKey ?? null)
        updateTextEdit((layer) => changeText(layer, { style: patch }), mergeKey ?? null)
      }
      return
    }
    const d = current()
    const layer = d && activeLayer(d)
    if (layer?.kind === 'text' && (tool === 'move' || tool === 'text')) {
      // With several things picked, every text among them changes.
      const many = manyIn(d)
      const chosen = many && d ? d.layers.filter((l): l is TextLayer => many.includes(l.id) && l.kind === 'text') : [layer]
      // Boxes the text runs on through all look the same.
      const texts = [...new Map(chosen.flatMap((l) => (d && l.noteOf ? allNotes(d) : d ? storyBoxes(d, l) : [l])).map((l) => [l.id, l])).values()]
      editor.change(label, (doc) => changeTexts(doc, texts.map((t) => t.id), (t) => changeText(t, { style: patch })), {
        mergeKey: mergeKey && `${mergeKey}:${texts.map((t) => t.id).join()}`,
      })
    } else {
      setTextDefaults((t) => ({ ...t, ...patch }))
    }
  }

  // For a list being typed: moving its points under each other, and counting on from the list before.
  function pointControls(): ComponentProps<typeof TextPanel>['points'] {
    const layer = textEdit && !textEdit.cell ? textEdit.layer : null
    if (!layer || !textPick) return undefined
    const { start, end } = textPick
    const under = movePoints(layer, start, end, 1)
    const out = movePoints(layer, start, end, -1)
    if (!listKey(layer, 'back-tab', start, end)) return undefined
    return {
      onUnder: under === layer ? undefined : () => updateTextEdit((l) => fitText(movePoints(l, start, end, 1)), null),
      onOut: out === layer ? undefined : () => updateTextEdit((l) => fitText(movePoints(l, start, end, -1)), null),
      countsOn: countsOn(layer, start),
      onCountOn: (on) => updateTextEdit((l) => fitText(countOn(l, start, on)), null),
    }
  }

  // Bold, slanted or underlined words, from the keyboard: the picked words, or the word the cursor
  // is in. On again takes it off.
  function markWords(mark: 'bold' | 'italic' | 'underline') {
    const layer = textEditRef.current?.layer ?? pickedText
    if (!layer && !pickedTable) return
    const typing = textEditRef.current && !textEditRef.current.cell
    const pick = textPickRef.current
    let range = typing && pick && pick.end > pick.start ? pick : null
    if (typing && layer && !range) {
      const at = pick?.start ?? layer.text.length
      const start = at - (/\S*$/.exec(layer.text.slice(0, at))?.[0].length ?? 0)
      const end = at + (/^\S*/.exec(layer.text.slice(at))?.[0].length ?? 0)
      if (start === end) return inform(t('Pick some words first, or click inside a word.'))
      range = { start, end }
    }
    const base = layer?.style ?? pickedTable!.style
    const now = range && layer ? { ...base, ...sharedStyle(layer.spans, base, range.start, range.end) } : base
    const patch: Partial<TextStyle> = mark === 'bold' ? { weight: nearestWeight(now.font, now.weight >= 600 ? 400 : 700) } : mark === 'italic' ? { italic: !now.italic } : { underline: !now.underline }
    if (range && layer) return updateTextEdit((l) => changeText(l, { spans: styleRange(l.spans, l.style, l.text.length, range.start, range.end, patch) }), null)
    changeTextStyle(patch, mark === 'bold' ? t('Bold') : mark === 'italic' ? t('Italic') : t('Line under'))
  }

  // The texts the Text panel changes: the picked one (and the boxes it runs on through), or every
  // picked text.
  function pickedTextIds(d: EditorDocument): string[] {
    const layer = activeLayer(d)
    if (layer?.kind !== 'text') return []
    const many = manyIn(d)
    const chosen = many ? d.layers.filter((l): l is TextLayer => many.includes(l.id) && l.kind === 'text') : [layer]
    return [...new Set(chosen.flatMap((l) => storyBoxes(d, l)).map((l) => l.id))]
  }

  // Saved text styles: used, kept, changed and removed from the Text panel.
  const textStyleControls = ((): TextStylesProps | null => {
    if (!doc) return null
    const target = textEdit?.layer ?? pickedText
    const saved = target ? findTextStyle(doc, target.styleId) : undefined
    return {
      styles: textStyles(doc),
      current: saved?.id ?? null,
      differs: !!saved && !!target && !matchesStyle(target.style, saved.style),
      target: target ? 'picked' : 'new',
      onApply: (id) => {
        const d = current()
        const style = d && findTextStyle(d, id)
        if (!d || !style) return
        if (textEditRef.current) updateTextEdit((layer) => ({ ...changeText(layer, { style: lookPatch(style.style) }), styleId: id }), null)
        else if (pickedText) editor.change(t('Use text style'), (next) => applyTextStyle(next, id, pickedTextIds(next)))
        else setTextDefaults((defaults) => ({ ...defaults, ...lookPatch(style.style) }))
      },
      onSave: () => {
        const d = current()
        if (!d) return
        const id = newStyleId(d)
        const name = nextStyleName(d)
        const editing = textEditRef.current
        const style = editing?.layer.style ?? pickedText?.style ?? newTextStyle(d)
        if (editing) updateTextEdit((layer) => ({ ...layer, styleId: id }))
        editor.change(t('Save text style'), (next) => saveTextStyle(next, name, style, editing ? [] : pickedText ? pickedTextIds(next) : [], id))
      },
      onUpdate: () => {
        const editing = textEditRef.current
        const layer = editing?.layer ?? pickedText
        if (!layer?.styleId) return
        const styleId = layer.styleId
        editor.change(t('Update text style'), (next) => updateTextStyle(next, styleId, layer.style))
      },
      onRename: (id, name) => editor.change(t('Rename text style'), (next) => renameTextStyle(next, id, name)),
      onRemove: (id) => {
        if (textEditRef.current?.layer.styleId === id) {
          updateTextEdit((layer) => {
            const { styleId: _, ...rest } = layer
            return rest
          })
        }
        editor.change(t('Remove text style'), (next) => removeTextStyle(next, id))
      },
    }
  })()

  // A gradient across all the letters. Its first color is kept as the text's color too.
  function changeTextGradient(gradient: Gradient, label: string, mergeKey?: string) {
    changeTextStyle({ gradient, color: gradient.stops[0].color }, label, mergeKey ?? `text-gradient-${label}`)
  }

  function changeTextFillKind(kind: 'color' | 'gradient') {
    // Away from a photo: it's taken out first.
    if (!textEditRef.current && pickedText?.photo) {
      removePhoto(pickedText)
      if (kind === 'color' || pickedText.style.gradient) return
    }
    const style = textEditRef.current?.layer.style ?? pickedText?.style ?? textDefaults
    if ((kind === 'gradient') === !!style.gradient) return
    if (kind === 'gradient') {
      setGradientStop(0)
      changeTextGradient(gradientFrom(style.color), t('Letter gradient'))
    } else {
      changeTextStyle({ gradient: null }, t('Text color'))
    }
  }

  // A new font is loaded before it's used, so the text's box fits its real letters.
  async function changeFont(id: string) {
    const target = textEditRef.current?.layer ?? pickedText
    const table = textEditRef.current?.cell?.table ?? pickedTable
    const base = table?.style ?? target?.style ?? { ...textDefaults, size: 16 }
    const weight = nearestWeight(id, base.weight)
    // Every picked text's letters, so they all fit their boxes once the font is in.
    const many = textEditRef.current ? null : manyIn(current())
    const letters = many ? (current()?.layers.flatMap((l) => (many.includes(l.id) && l.kind === 'text' ? [l.text] : [])).join('') ?? '') : table ? table.cells.flat().join('') : (target?.text ?? '')
    const edit = textEditRef.current
    const pick = textPickRef.current
    const active = current()?.activeLayerId
    const ids = current() && !edit ? pickedTextIds(current()!) : []
    const sameWords = () => textPickRef.current?.start === pick?.start && textPickRef.current?.end === pick?.end
    await loadFont({ ...base, font: id, weight }, letters || 'Aא')
    const patch = { font: id, weight }
    const label = t('Change font')
    const now = textEditRef.current
    const typingOn = !!now && (table ? now.cell?.table.id === table.id : now.layer.id === target?.id)
    if (edit ? typingOn && (!!edit.cell || sameWords()) : !now && current()?.activeLayerId === active) return changeTextStyle(patch, label)
    // Other words were picked while the font was loading: it still goes where it was chosen for.
    const change = (layer: TextLayer): TextLayer =>
      edit && pick && pick.end > pick.start
        ? changeText(layer, { spans: styleRange(layer.spans, layer.style, layer.text.length, Math.min(pick.start, layer.text.length), Math.min(pick.end, layer.text.length), patch) })
        : changeText(layer, { style: patch })
    if (typingOn && table) changeTextStyle(patch, label)
    else if (typingOn) updateTextEdit(change, null)
    else if (table) editor.change(label, (d) => ({ ...d, layers: d.layers.map((l) => (l.id === table.id && l.kind === 'table' ? fitTable({ ...l, style: { ...l.style, ...patch } }) : l)) }))
    else if (target) editor.change(label, (d) => changeTexts(d, edit ? [edit.layer.id] : ids, change))
    else setTextDefaults((before) => ({ ...before, ...patch }))
  }

  // A font pointed at in the font list, shown on the picked text (once it has loaded) until the
  // pointer moves on. Nothing is changed until a font is clicked.
  const [fontPreview, setFontPreview] = useState<string | null>(null)
  const fontPreviewWanted = useRef<string | null>(null)
  function previewFont(id: string | null) {
    fontPreviewWanted.current = id
    if (!id) return setFontPreview(null)
    const target = pickedText
    if (!target) return
    void loadFont({ ...target.style, font: id, weight: nearestWeight(id, target.style.weight) }, target.text || 'Aא').then(() => {
      if (fontPreviewWanted.current === id) setFontPreview(id)
    })
  }
  const fontPreviewLayer = useMemo(
    () =>
      fontPreview && pickedText && fontPreview !== pickedText.style.font
        ? changeText(pickedText, { style: { font: fontPreview, weight: nearestWeight(fontPreview, pickedText.style.weight) } })
        : null,
    [fontPreview, pickedText],
  )

  function changeWrap(wrap: boolean) {
    const label = wrap ? t('Wrap text in a box') : t('Fit box to text')
    if (textEditRef.current) {
      updateTextEdit((layer) => changeText(layer, { wrap }), null)
      return
    }
    if (pickedText) editor.change(label, (d) => replaceLayer(d, changeText(pickedText, { wrap })))
  }

  // Where curved words sit along the shape's edge, and on which side.
  function changeAlong(patch: { at?: number; flip?: boolean }, label: string, mergeKey?: string) {
    const move = (layer: TextLayer): TextLayer => (layer.along ? fitText({ ...layer, along: { ...layer.along, ...patch } }) : layer)
    if (textEditRef.current) {
      updateTextEdit(move, mergeKey ?? null)
      return
    }
    if (pickedText?.along) editor.change(label, (d) => replaceLayer(d, move(pickedText)), { mergeKey: mergeKey && `${mergeKey}:${pickedText.id}` })
  }

  function straightenText() {
    if (textEditRef.current) {
      updateTextEdit(straighten, null)
      return
    }
    if (pickedText) editor.change(t('Straight again'), (d) => replaceLayer(d, straighten(pickedText)))
  }

  // The text and the shape picked together, when the words can run along the shape's edge.
  function alongPair(d: EditorDocument | null): { text: TextLayer; shape: ShapeLayer } | null {
    const ids = manyIn(d)
    if (!d || !ids || ids.length !== 2) return null
    const text = d.layers.find((l): l is TextLayer => ids.includes(l.id) && l.kind === 'text')
    const shape = d.layers.find((l): l is ShapeLayer => ids.includes(l.id) && l.kind === 'shape')
    if (!text || !shape || text.flow || text.group || shape.group) return null
    return { text, shape }
  }

  function wordsAlongShape() {
    settle()
    const pair = alongPair(current())
    if (!pair) return problem(t('Pick one text and one shape together first: click one, then hold Shift and click the other.'))
    editor.change(t('Words along the shape'), (d) => replaceLayer(d, textAlongShape(pair.text, pair.shape)))
    pickOne(pair.text.id)
    inform(t('The words now follow the edge of the shape. Slide them along it in the Text panel.'))
  }

  // An empty box after the picked text, for the words to run on into.
  // Words into shapes (pro: Create Outlines): each color of the picked text becomes a shape over it,
  // and the text is hidden below, in case the words need changing later.
  async function wordsIntoShapes() {
    settle()
    const d = current()
    const layer = d && activeLayer(d)
    if (!layer || layer.kind !== 'text' || !canBeShapes(layer)) return problem(t('Pick some words on your design first.'))
    inform(t('Turning the words into shapes…'))
    const shapes = await wordShapes(layer)
    const now = editor.getDoc()?.layers.find((l) => l.id === layer.id)
    if (!shapes || now !== layer) return
    if (shapes.length === 0) return problem(t('These words have no letters to turn into shapes.'))
    editor.change(t('Words into shapes'), (doc) => placeWordShapes(doc, layer.id, shapes))
    setTool('move')
    pickMany(shapes.map((s) => s.id))
    inform(t('The letters are shapes now: pick one with the Curve tool to drag its points. The words are hidden below them, in case you want to change them.'))
  }

  // Your own brush shapes (pro: Define Brush Preset): what is picked becomes a brush tip.
  function makeBrush() {
    settle()
    const d = current()
    const layer = d && activeLayer(d)
    if (!d || !layer) return problem(t('Pick something on your design first.'))
    const ids = new Set(manyIn(d) ?? pickedWith(d, layer.id))
    const shape = brushShapeFrom(d, d.layers.filter((l) => ids.has(l.id) && l.visible))
    if (!shape) return problem(t('There is nothing to see in what is picked, so it can’t become a brush.'))
    const preset = shapePreset(shape)
    setBrush({ settings: preset.settings, presetId: preset.id })
    setTool('brush')
    inform(t('“{name}” is ready: paint to leave a trail of it. Find it again under Your brush shapes.', { name: shape.name }))
  }

  function continueInAnotherBox() {
    const d = current()
    if (!d || !pickedText) return
    const gap = d.layout && d.layout.columns > 1 ? d.layout.gap : defaultGap(d.width, d.height)
    let added: string | null = null
    editor.change(t('Continue in another box'), (doc) => {
      const result = continueText(doc, pickedText.id, gap)
      added = result?.id ?? null
      return result?.doc ?? doc
    })
    if (added) pickOne(added)
  }

  // A long text ends at the bottom of its page and goes on over as many new pages as it needs.
  function goOnOverPages() {
    settle()
    const d = current()
    const layer = d && activeLayer(d)
    if (layer?.kind !== 'text') return
    let made: ReturnType<typeof fillPages> = null
    editor.change(t('Go on over new pages'), (doc) => {
      made = fillPages(doc, layer.id)
      return made?.doc ?? doc
    })
    made = made as ReturnType<typeof fillPages>
    if (!made) return
    inform(
      made.left
        ? t('Added {count} pages, the most at once. The rest of the text is at the end of the last page: pick it there and do this again.', { count: made.added })
        : made.added === 1
          ? t('Added a page. The text goes on there, and keeps running from page to page when you change it.')
          : made.added
            ? t('Added {count} pages. The text runs on through them, and keeps running from page to page when you change it.', { count: made.added })
            : t('The text goes on in the next column.'),
    )
  }

  // Letters can change size when their font arrives, so text running on from box to box is split again.
  const fontsVersion = useFontsVersion()
  useEffect(() => editor.reflow(), [fontsVersion])

  // The font the program starts with is ready before anyone types.
  const hasDoc = !!doc
  useEffect(() => {
    if (hasDoc) void loadFont({ ...DEFAULT_TEXT_STYLE, font: DEFAULT_FONT }, 'Aaא')
  }, [hasDoc])

  // Keeps the selected part's new size and angle. Returns false if it couldn't (too big).
  function applyTransform(box = transform?.box): boolean {
    if (!transform || !box || isIdentity(box, transform.session.original)) return true
    const { session } = transform
    let tooBig = false
    editor.change(
      describeChange(box, session.original),
      (d) => {
        const next = commitTransform(d, session, box)
        if (!next) tooBig = true
        return next ?? d
      },
      { bytes: canvasBytes(session.layer.canvas) + canvasBytes(session.source) },
    )
    if (tooBig) {
      problem(t('That would be too big to draw. Try making it a little smaller.'))
      return false
    }
    setTransformEdit(null)
    fillGapWhenReady(session.layerId, session.gap)
    return true
  }

  function cancelTransform() {
    setTransformEdit(null)
  }

  function applyCrop() {
    const d = current()
    // A frame is only for the design it was drawn on: never crop again what it just cropped.
    if (!crop || !d || crop.layers !== d.layers || !cropChanged) return
    if (crop.photo) {
      const { box } = crop
      const id = crop.photo.layer.id
      editor.change(t('Crop photo'), (doc) => {
        const layer = doc.layers.find((l) => l.id === id)
        return layer?.kind === 'raster' ? replaceLayer(doc, cropPhoto(layer, box)) : doc
      }, { bytes: canvasBytes(crop.photo.layer.canvas) })
      setCropEdit(null)
      return
    }
    const rect = cropRect(crop.box)
    editor.change(t('Crop'), (doc) => changeEveryPage(doc, (page) => cropDocument(page, rect)))
    // Keep the part you kept exactly where it was on screen, if it all shows; else fit it in view.
    setViewport((v) => {
      const kept = { ...v, panX: v.panX + rect.x * v.zoom, panY: v.panY + rect.y * v.zoom }
      const area = lastWorkspaceRef.current
      const inView = kept.panX >= 0 && kept.panY >= 0 && kept.panX + rect.width * v.zoom <= area.width && kept.panY + rect.height * v.zoom <= area.height
      return inView ? kept : fitted(rect, false)
    })
    setCropEdit(null)
  }

  // Crop's own button and Enter. Cropping is done then, so it goes right back to Arrange, where the
  // result shows without what was cut away.
  function finishCrop() {
    applyCrop()
    setTool('move')
  }

  // Unfinished resizing or cropping is applied before doing anything else, so nothing gets mixed up.
  // Returns false if a resize couldn't be applied (it would be too big), which has been explained.
  // Keeps the copies being shown, and picks them all, kept together with the original.
  function applyRepeat() {
    if (!repeat.apply()) return
    const d = current()
    if (d) pickMany(pickedWith(d, d.activeLayerId))
  }

  function applyCollage() {
    const ids = collage.apply()
    if (ids) pickMany(ids)
  }

  // Keeps what is being tried out, and picks what came of it.
  function applyTrial() {
    const ids = trial?.apply()
    if (ids?.length) pickMany(ids)
  }

  // Working on everything picked as one logo.
  function startLogo(what: LogoTool, ids = targets()) {
    settle()
    if (tool !== 'move') setTool('move')
    void wholeLogo.start(what, ids)
  }

  function saveLogo(ids = targets()) {
    settle()
    const layers = current()?.layers.filter((l) => ids.includes(l.id) && l.visible) ?? []
    if (!canGoTogether(layers.map((l) => ({ ...l, locked: false })))) return problem(t('Pick the shapes and words of your logo first. Photos can’t be in these files; use Download for those.'))
    setLogoIds(layers.map((l) => l.id))
    setDialog('logo')
  }

  // The logo tools of the bar above the design, when only shapes and words are picked.
  function logoTools(ids: string[]) {
    const layers = doc?.layers.filter((l) => ids.includes(l.id) && l.visible) ?? []
    if (!canGoTogether(layers)) return undefined
    return { bend: () => startLogo('bend', ids), side: () => startLogo('side', ids), colors: () => startLogo('colors', ids), files: () => saveLogo(ids) }
  }

  // Every piece where the picked shapes cross becomes a shape of its own.
  function splitWhereCrossing(ids: string[]) {
    const d = current()
    if (!d) return
    const reason = combineProblem(d, ids)
    if (reason) return problem(reason)
    const shapes = d.layers.filter((l): l is ShapeLayer => ids.includes(l.id) && l.kind === 'shape')
    const pieces = piecesOf(shapes)
    if (!pieces) return problem(t('These shapes cross in too many places to brush over. Pick fewer of them.'))
    if (!pieces.some((p) => p.covers.length > 1)) return problem(t('These shapes don’t overlap. Move them over each other first.'))
    const names = d.layers.map((l) => l.name)
    const { doc: next, made } = withBuilt(d, ids, pieces, splitAll(pieces), () => {
      const name = nextNumberedName(t('Shape'), names)
      names.push(name)
      return name
    })
    editor.change(t('Split where they cross'), () => next)
    pickMany(made)
    inform(t('Now each piece is a shape of its own. Drag one away to see.'))
  }

  // Lays photos out together: the picked ones, or every photo on the page. With fewer than two, it asks
  // for some first.
  function makeCollage() {
    const d = current()
    if (!d) return
    const photos = (ids: string[]) => d.layers.filter((l) => ids.includes(l.id) && l.visible && isCollagePhoto(l)).map((l) => l.id)
    const picked = photos(targets())
    const ids = picked.length > 1 ? picked : photos(d.layers.map((l) => l.id))
    settle()
    if (tool !== 'move') setTool('move')
    if (ids.length > 1) {
      pickMany(ids)
      collage.start(ids)
    } else pickFile('collage')
  }

  // Photos picked for a collage: placed on the page, then laid out with any that were there.
  async function collageFiles(files: File[]) {
    await placePhotos(files)
    const d = current()
    const ids = d?.layers.filter((l) => l.visible && isCollagePhoto(l)).map((l) => l.id) ?? []
    if (ids.length > 1) {
      pickMany(ids)
      collage.start(ids)
    }
  }

  // Keeps the steps between two shapes, and picks them all, kept together with the two.
  function applySteps() {
    if (!steps.apply()) return
    const d = current()
    if (d) pickMany(pickedWith(d, d.activeLayerId))
  }

  function settle(): boolean {
    finishText()
    pen.finish()
    if (transformChanged && !applyTransform()) return false
    if (cropChanged) applyCrop()
    if (adjustChanged) applyAdjust()
    if (edgeChanged) applyEdge()
    if (straightenPhoto.pending) straightenPhoto.apply()
    if (cleanScan.pending) cleanScan.apply()
    if (corners.pending) corners.apply()
    if (repeat.pending) applyRepeat()
    if (steps.pending) applySteps()
    if (collage.pending) applyCollage()
    if (trial) applyTrial()
    return true
  }

  function setTool(next: ToolId) {
    finishText()
    if (straightenPhoto.pending) straightenPhoto.apply()
    if (cleanScan.pending) cleanScan.apply()
    if (corners.pending) corners.apply()
    if (repeat.pending) applyRepeat()
    if (steps.pending) applySteps()
    if (collage.pending) applyCollage()
    if (trial) applyTrial()
    if (next !== tool) {
      if (tool === 'move') {
        if (!applyTransform()) return
        setTransformEdit(null)
        setPhotoMoving(false)
      }
      if (tool === 'crop') {
        applyCrop()
        setCropEdit(null)
      }
      if (tool === 'adjust') {
        applyAdjust()
        setAdjustFocus(null)
      }
      if (tool === 'select') applyEdge()
      if (tool === 'pen') pen.finish()
      // Adjusting an empty layer does nothing, so start on the top layer that has something on it.
      if (next === 'adjust') {
        const d = current()
        const layer = d && activeLayer(d)
        const empty = (l: Layer) => l.kind === 'raster' && isBlank(layerPixels(l).canvas)
        if (d && (!layer || empty(layer))) {
          const filled = [...d.layers].reverse().find((l) => l.visible && !empty(l))
          if (filled) editor.select(filled.id)
        }
      }
    }
    if (next === 'brush' || next === 'eraser') lastDrawToolRef.current = next
    // With a photo picked, Crop starts with just that photo; paint and everything else crops the design.
    if (next === 'crop' && tool !== 'crop') {
      const d = current()
      const layer = d && activeLayer(d)
      setCropPhotoOnly(!!layer && !d.selection && layer.kind === 'raster' && !!layer.box && canCropPhoto(layer))
    }
    setToolState(next)
  }

  function fitted(next: { width: number; height: number }, allowUpscale = true): Viewport {
    // The newest size, even when called after waiting (opening a file), when `workspace` from
    // back then may be out of date.
    const area = lastWorkspaceRef.current
    return fitPage(next, area, allowUpscale, roomOnTop(area.width))
  }

  // The whole open page in view, with the one that faces it when pages show side by side.
  function fitPages(d: EditorDocument, together: boolean) {
    const facing = together ? facingPage(d) : null
    if (!facing) return setViewport(fitted(d, false))
    const other = allPages(d)[facing.index]
    const both = fitted({ width: d.width + other.width, height: Math.max(d.height, other.height) }, false)
    setViewport(facing.side === 'left' ? { ...both, panX: both.panX + other.width * both.zoom } : both)
  }

  // Goes to a page. Turning to other pages of an open book shows both of them.
  function turnTo(index: number) {
    const before = current()
    if (!before) return
    settle()
    const from = current() ?? before
    const partner = facingPage(from)?.index
    editor.goToPage(index)
    const now = current()
    if (now?.spreads && index !== partner && index !== pageIndex(from)) fitPages(now, true)
  }

  // `stored` means the design is already kept in this browser (it was opened from Your designs).
  function showDocument(next: EditorDocument, stored = false) {
    // A video opens in the video studio, and a poster doesn't, whatever was made last.
    if (current()?.id !== next.id) setVideoMode(isVideo(next))
    editor.load(next)
    autosave.start(next, stored)
    // Things picked in the design that was open before don't carry over, even when the same
    // design comes back from a file with the same layers.
    setPicked(null)
    setTransformEdit(null)
    setCropEdit(null)
    setPointerSpot(null)
    setNotice(null)
    setFitPending(next)
  }

  // A design just opened is fitted once the screen has settled around it: the tools and panels
  // only appear with a design, which makes the workspace smaller, so fitting it any earlier would
  // leave the design off-center.
  const [fitPending, setFitPending] = useState<{ width: number; height: number } | null>(null)
  useLayoutEffect(() => {
    // Measured here and now: the size kept in `workspace` only catches up a moment later.
    const element = workspaceRef.current
    const size = element ? { width: element.clientWidth, height: element.clientHeight } : workspace
    if (!fitPending || !size.width || !size.height) return
    setViewport(fitPage(fitPending, size, false, roomOnTop(size.width)))
    // When `workspace` catches up, the view is already right for it.
    lastWorkspaceRef.current = size
    setFitPending(null)
  }, [fitPending, workspace])

  // Going to a page of another size (by picking it, or by undo going back to it) fits that page in
  // view, like opening a design.
  const shownPageRef = useRef<{ id: string; page: number; width: number; height: number } | null>(null)
  useEffect(() => {
    if (!doc) return
    const now = { id: doc.id, page: pageIndex(doc), width: doc.width, height: doc.height }
    const before = shownPageRef.current
    shownPageRef.current = now
    // Within a book's open pages, going to the other page leaves both where they are.
    const facing = before && before.id === now.id && before.page !== now.page ? facingPage(doc) : null
    if (facing && facing.index === before!.page) {
      setViewport((v) => ({ ...v, panX: v.panX + (facing.side === 'left' ? before!.width : -now.width) * v.zoom }))
    } else if (before && before.id === now.id && before.page !== now.page && (before.width !== now.width || before.height !== now.height)) {
      setViewport(fitted(now, false))
    }
  }, [doc])

  // Before leaving the open design, its latest changes are saved in the browser. If that doesn't
  // work and they haven't been downloaded either, it asks first.
  const leaveTicketRef = useRef(0)
  async function leaveDesign(action: () => void) {
    // Stay put rather than lose a resize that couldn't be applied.
    if (!settle()) return
    // Saving takes a moment. If something else was asked for meanwhile (closing, then opening a
    // file), only the newest one happens, so a late "close" never closes the design just opened.
    const ticket = ++leaveTicketRef.current
    const saved = await autosave.flush()
    if (ticket !== leaveTicketRef.current) return
    if (saved || !editor.isDirty) {
      action()
    } else {
      pendingDiscardRef.current = action
      setDialog('discard')
    }
  }

  // Adds a picture to the open design as a layer of its own, keeping its original pixels.
  // An SVG (a logo, an icon) goes on the page as shapes that stay sharp and can be recolored. One
  // with words, pictures or shines in it can't be all shapes, so it goes on as a picture instead.
  async function placeSvg(code: string, name: string, at?: Point): Promise<boolean> {
    const read = await svgToShapes(code, { id: createId('group'), name })
    settle()
    const d = current()
    if (!read?.whole || !d) return false
    const shapes = placeShapes(read, { width: d.width * SVG_FIT, height: d.height * SVG_FIT }, at ?? { x: d.width / 2, y: d.height / 2 })
    if (shapes.length === 1) shapes[0] = { ...shapes[0], name }
    setTool('move')
    editor.change(t('Add shapes'), (doc) => ({ ...shapes.reduce<EditorDocument>((next, shape) => insertLayerAboveActive(next, shape), doc), selection: null }))
    pickMany(shapes.map((l) => l.id))
    return true
  }

  async function placePhoto(file: File, at?: Point) {
    try {
      if (isSvg(file) && (await placeSvg(await file.text(), nameFromFile(file), at))) return
      const canvas = await imageFileToCanvas(file, SVG_SIDE)
      settle()
      const d = current()
      if (!d) return
      const box = placementBox(canvas, d, at ?? { x: d.width / 2, y: d.height / 2 })
      const layer: PixelLayer = { ...layerFromCanvas(nameFromFile(file), canvas), box }
      editor.change(t('Add photo'), (doc) => ({ ...insertLayerAboveActive(doc, layer), selection: null }), { bytes: canvasBytes(canvas) })
      setTool('move')
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  // Several pictures added at once, side by side, as one step.
  function placePictures(pictures: { canvas: HTMLCanvasElement; name: string }[]) {
    settle()
    const d = current()
    if (!d) return void openPictures(pictures)
    setTool('move')
    const boxes = photoGrid(pictures.map((p) => p.canvas), d, isRtl())
    const made = pictures.map((p, i): PixelLayer => ({ ...layerFromCanvas(p.name, p.canvas), box: boxes[i] }))
    editor.change(t('Add photos'), (doc) => ({ ...made.reduce((next, layer) => insertLayerAboveActive(next, layer), doc), selection: null }), { bytes: made.reduce((sum, l) => sum + canvasBytes(l.canvas), 0) })
    pickMany(made.map((l) => l.id))
    inform(t('{count} photos added side by side. Click one to move or resize just that one.', { count: made.length }))
  }

  // Pictures one after another, so a phone never has to read many big photos at the same time. One
  // that can't be opened is left out and said.
  async function readPictures(files: File[]): Promise<{ canvas: HTMLCanvasElement; name: string }[]> {
    const pictures: { canvas: HTMLCanvasElement; name: string }[] = []
    if (files.length > 3) inform(t('Opening {count} photos…', { count: files.length }))
    for (const file of files) {
      try {
        pictures.push({ canvas: await imageFileToCanvas(file), name: nameFromFile(file) })
      } catch (e) {
        problem(errorMessage(e))
      }
    }
    return pictures
  }

  async function placePhotos(files: File[], at?: Point) {
    const videos = files.filter(isVideoFile)
    if (videos.length) {
      if (videos.length < files.length) await placePhotos(files.filter((f) => !isVideoFile(f)), at)
      for (const video of videos) await placeVideo(video, at)
      return
    }
    if (files.length === 1) return placePhoto(files[0], at)
    const pictures = await readPictures(files)
    if (pictures.length > 0) placePictures(pictures)
  }

  // Several pictures with no design open become one design with a page for each.
  // Photos and videos read from files, for the video studio.
  async function readMedia(files: File[]): Promise<SceneMedia[]> {
    const media: SceneMedia[] = []
    if (files.length > 1 || files.some(isVideoFile)) inform(files.length > 1 ? t('Opening {count} files…', { count: files.length }) : t('Opening the video…'))
    for (const file of files) {
      try {
        if (!isVideoFile(file)) media.push({ name: nameFromFile(file), canvas: await imageFileToCanvas(file) })
        else if (file.size > MAX_CLIP_FILE) problem(t('“{name}” is too big. Try a video under 1 GB.', { name: file.name }))
        else {
          const { picture, duration, sound } = await readVideo(file)
          media.push({ name: nameFromFile(file), canvas: picture, video: { data: file, duration, sound } })
        }
      } catch (e) {
        problem(errorMessage(e))
      }
    }
    return media
  }

  // A video on the page, as a thing to move and size like a photo, in the video studio.
  async function placeVideo(file: File, at?: Point) {
    const [media] = await readMedia([file])
    if (!media) return
    settle()
    const d = current()
    if (!d) return
    const alone = d.layers.every((l) => l.kind === 'raster' && !isClip(l) && isBlank(l.canvas))
    const made = mediaLayer(media, d, false)
    const layer = { ...made, box: at ? { ...made.box!, cx: at.x, cy: at.y } : made.box } as ClipLayer
    const page = allPages(d)[pageIndex(d)].id
    // The scene gets long enough for the clip to play to its end.
    const seconds = alone ? sceneForClip(layer) : Math.max(sceneForClip(layer), sceneOf(d.video, page).seconds)
    editor.change(t('Add a video clip'), (doc) => withScene({ ...insertLayerAboveActive(doc, layer), selection: null }, page, { seconds }), { bytes: canvasBytes(media.canvas) })
    setTool('move')
    setVideoMode(true)
    inform(t('The clip plays in this scene. Choose which part plays, how fast and how loud beside the page.'))
  }

  // A clip's sound becomes a voice under the video, in the same place, and the clip goes silent.
  async function soundApart(layer: ClipLayer) {
    try {
      const data = await soundOfClip(layer.clip)
      if (!data) return problem(t('There is no sound in this clip.'))
      const d = current()
      const scene = d && videoTimeline(d)[pageIndex(d)]
      if (!d || !scene) return
      const span = shownSpan(motionOf(layer), scene.scene.seconds)
      const sound = await soundFromFile(data, layer.name, 'voice', createDesignId(), scene.start + span.start)
      const room = span.end - span.start
      // A clip that plays again and again sounds again and again, from the same moment.
      const { again } = layer.clip
      const before = layer.motion?.cut?.before ?? 0
      const made = again ? { ...sound, again, until: sound.start + room, skip: before % clipSeconds(layer.clip) } : sound.duration > room + 0.05 ? { ...sound, length: room } : sound
      editor.change(t('Take its sound apart'), (doc) => {
        const quiet = { ...doc, layers: doc.layers.map((l) => (l.id === layer.id && isClip(l) ? withClip(l, { volume: 0 }) : l)) }
        return addSound(quiet, made)
      })
      inform(t('Its sound is under the video now, in Sound and words. Open it there to show its words.'))
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  // Every photo and video picked becomes a scene of its own.
  async function mediaScenes(files: File[]) {
    const media = await readMedia(files)
    settle()
    const d = current()
    if (!d || !media.length) return
    if (pageCount(d) + media.length > MAX_PAGES) return problem(t('A design can have up to {count} pages, and this one is full.', { count: MAX_PAGES }))
    editor.change(t('Add photos and clips'), (doc) => scenesFromMedia(doc, media), { bytes: media.reduce((sum, m) => sum + canvasBytes(m.canvas), 0) })
    setTool('move')
    setVideoMode(true)
    inform(media.length > 1 ? t('{count} scenes are ready. Press Play to watch them.', { count: media.length }) : t('The scene is ready. Press Play to watch it.'))
  }

  // Videos opened from the computer (photos too, when some are videos) become a new video.
  async function openMedia(files: File[]) {
    const media = await readMedia(files)
    if (!media.length) return
    const first = (media.find((m) => m.video) ?? media[0]).canvas
    const blank = createBlankDocument(media[0].name, first.width, first.height, 'white')
    await leaveDesign(() => {
      showDocument(scenesFromMedia(blank, media))
      setVideoMode(true)
      inform(t('Each file is a scene of the video. Press Play to watch it.'))
    })
  }

  async function openPictures(pictures: { canvas: HTMLCanvasElement; name: string }[]) {
    if (pictures.length === 0) return
    const docs = pictures.map((p) => createDocumentFromImage(p.name, p.canvas, p.canvas.width, p.canvas.height))
    const pages = docs.slice(1).map((page) => ({ id: createId('page'), width: page.width, height: page.height, background: page.background, layers: page.layers, activeLayerId: page.activeLayerId }))
    await leaveDesign(() => {
      showDocument(goToPage(insertPages(docs[0], pages), 0))
      if (pages.length > 0) inform(t('Each photo is on its own page. Download them together as one PDF, or add words and shapes.'))
    })
  }

  // Show me ideas for a photo from the computer: it opens as a design of its own, with its ideas.
  async function ideasFromFile(file: File) {
    try {
      const canvas = await imageFileToCanvas(file)
      const next = createDocumentFromImage(nameFromFile(file), canvas, canvas.width, canvas.height)
      await leaveDesign(() => {
        setTool('move')
        showDocument(next)
        setIdeasFor(next.activeLayerId)
        setDialog('ideas')
      })
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  // Does an idea on the photo itself, as one step, or opens what is made with it as a new design.
  async function applyIdea(idea: Idea, colors: LayoutColors, layerId: string) {
    setDialog(null)
    const layerNow = () => current()?.layers.find((l) => l.id === layerId)
    const layer = layerNow()
    if (idea.row === 'make') {
      if (layer?.kind !== 'raster') return
      try {
        await loadLayoutFonts(idea.layout)
        const photo = uprightPhoto(layer)
        const next = buildPhotoLayout(idea.layout, colors, layoutPhoto(photo.canvas, idea.adjust, { cut: idea.cut?.(photo.canvas) }), uniqueName(idea.name, await savedNames()))
        await leaveDesign(() => {
          setTool('move')
          showDocument(next)
          inform(t('“{name}” is a new design. Click any word to change it. Your photo is still in its own design.', { name: idea.name }))
        })
      } catch (e) {
        problem(errorMessage(e))
      }
      return
    }
    const boxed = layer?.kind === 'raster' ? boxedLayer(idea.upright ? uprightPhoto(layer) : layer) : null
    if (!layer || !boxed) return
    if (idea.then === 'upscale') return setPictureHelper({ kind: 'upscale', layerId })
    try {
      if (idea.then === 'scan') {
        inform(t('Cleaning the page…'))
        const canvas = await fixedCanvas(boxed.canvas, { kind: 'scan', look: 'color' })
        // Only if the photo is still there, unchanged.
        if (layerNow() !== layer) return setNotice(null)
        editor.change(idea.name, (d) => replaceLayer(d, { ...boxed, canvas }), { bytes: canvasBytes(canvas) })
      } else {
        const page = current()!
        const layers = idea.change(boxed, page)
        const bytes = layers.reduce((sum, l) => (l.kind === 'raster' && l.canvas !== boxed.canvas ? sum + canvasBytes(l.canvas) : sum), 0)
        editor.change(idea.name, (d) => ({ ...d, layers: d.layers.flatMap((l) => (l.id === layerId ? layers : [l])) }), { bytes })
      }
      inform(idea.row === 'cut' ? t('“{name}” is on your photo. Undo takes it back.', { name: idea.name }) : t('“{name}” is on your photo. Undo takes it back, and Adjust changes how much.', { name: idea.name }))
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  // The pages of other files (designs, PDFs, Word documents, photos) after the open page, as one step.
  async function addFilePages(files: File[]) {
    const opened: EditorDocument[] = []
    let leftOut = 0
    let said: string | undefined
    if (files.length > 1) inform(t('Opening {count} files…', { count: files.length }))
    for (const file of files) {
      try {
        const { doc: next, skipped, note } = await openDesignFileWithNote(file)
        opened.push(next)
        leftOut += skipped
        said ??= note
      } catch (e) {
        problem(errorMessage(e))
      }
    }
    settle()
    const d = current()
    if (!d || opened.length === 0) return
    const { doc: next, added, left } = addDesignPages(d, opened)
    if (added === 0) return problem(t('A design can have up to {count} pages, and this one is full.', { count: MAX_PAGES }))
    editor.change(t('Add pages from a file'), () => next, { bytes: opened.reduce((sum, page) => sum + pageDocuments(page).reduce((all, p) => all + documentBytes(p), 0), 0) })
    setTool('move')
    leftOut += left
    if (leftOut > 0) inform(t('{count} pages were added; {left} more were left out.', { count: added, left: leftOut }))
    else inform(said ?? (added === 1 ? t('The page was added after this one.') : t('{count} pages were added after this one.', { count: added })))
  }

  // Files picked or dropped to open: one design, or several pictures as one design.
  async function openFiles(files: File[]) {
    if (files.some(isVideoFile)) return openMedia(files.filter((f) => isVideoFile(f) || f.type.startsWith('image/')))
    const projects = await Promise.all(files.map(isProjectDrop))
    if (files.length === 1 || projects.some(Boolean)) return openFile(files[Math.max(0, projects.indexOf(true))])
    await openPictures(await readPictures(files))
  }

  // Puts a picture inside a shape, filling it, or inside text, showing through its letters.
  async function photoInto(file: File, layerId: string) {
    try {
      const canvas = await imageFileToCanvas(file)
      settle()
      const target = current()?.layers.find((l) => l.id === layerId)
      if (target?.kind !== 'shape' && target?.kind !== 'text') return
      const text = target.kind === 'text'
      // The photo starts on its main thing, not its plain middle.
      const photo = { canvas, zoom: 1, x: 0, y: 0 }
      const start = photoOnMainThing(photo, Math.abs(target.box.width), Math.abs(target.box.height))
      editor.change(text ? t('Put photo in letters') : t('Put photo in shape'), (d) => {
        const layer = d.layers.find((l) => l.id === layerId)
        return layer ? replaceLayer(d, withPhoto(layer, { ...photo, ...start })) : d
      }, { bytes: canvasBytes(canvas) })
      editor.select(layerId)
      setTool('move')
      inform(
        text
          ? t('The photo shows through the letters. Use Photo size and Move photo in the Text panel to show the part you want.')
          : t('The photo fills the shape. Use Photo size and Move photo in the Shape panel to show the part you want.'),
      )
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  // Another photo in the place of the picked one.
  async function swapWith(file: File, layerId: string) {
    const now = () => current()?.layers.find((l) => l.id === layerId)
    const target = now()
    // Inside a shape or words, the new photo fills it like the old one did.
    if (target && target.kind !== 'raster') return photoInto(file, layerId)
    try {
      const canvas = await imageFileToCanvas(file)
      settle()
      const layer = now()
      if (layer?.kind !== 'raster') return
      editor.change(t('Swap the photo'), (d) => replaceLayer(d, swapPhoto(layer, canvas, nameFromFile(file))), { bytes: canvasBytes(canvas) })
      setTool('move')
      if (wholePhoto(current()!.layers.find((l) => l.id === layerId) as PixelLayer)) inform(t('It was cropped to fit the same place. Use Crop to show another part of it.'))
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  // The shape or words under the middle of a photo on the design, that the photo can go inside.
  function insideTarget(d: EditorDocument, photo: PixelLayer): ShapeLayer | TextLayer | null {
    const at = d.layers.indexOf(photo)
    const bounds = layerBounds(photo)
    const middle = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }
    for (let i = at - 1; i >= 0; i--) {
      const layer = d.layers[i]
      if (!layer.visible || layer.opacity <= 0) continue
      const fits = (layer.kind === 'shape' && canFill(layer.geometry)) || (layer.kind === 'text' && !layer.pageNumber)
      if (fits && hitsLayer(layer, middle)) return layer as ShapeLayer | TextLayer
    }
    return null
  }

  // Puts the picked photo inside the shape or words under it, right where it was on the design.
  function putInside(photoId: string) {
    const d = current()
    const photo = d?.layers.find((l) => l.id === photoId)
    if (!d || photo?.kind !== 'raster') return
    const target = insideTarget(d, photo)
    if (!target) return
    const { canvas, middle, width, height } = photoToPutInside(d, photo, target)
    const fill = photoWhereItWas(target, canvas, middle, width, height)
    const label = target.kind === 'text' ? t('Put photo in letters') : t('Put photo in shape')
    editor.change(label, (doc) => {
      const into = withPhoto(target, fill)
      return { ...doc, layers: doc.layers.filter((l) => l.id !== photoId).map((l) => (l.id === target.id ? into : l)), activeLayerId: target.id }
    }, { bytes: canvas === photo.canvas ? 0 : canvasBytes(canvas) })
    pickOne(target.id)
  }

  // Takes the photo out of the picked shape (which gets a color again) or text (which keeps its color).
  function removePhoto(layer: ShapeLayer | TextLayer) {
    editor.change(t('Remove photo'), (d) =>
      layer.kind === 'shape' ? updateShape(d, layer.id, { fill: { kind: 'color', color: DEFAULT_SHAPES.fill! } }) : replaceLayer(d, withPhoto(layer, null)),
    )
  }

  // The photo controls for the picked shape or text, when there's a photo inside it.
  function photoControls(layer: ShapeLayer | TextLayer | null) {
    const photo = layerPhoto(layer)
    if (!layer || !photo) return null
    return {
      zoom: photo.zoom,
      moving: photoMoving,
      onZoom: (zoom: number) => setPhotoFill({ zoom }, t('Photo size')),
      onToggleMove: () => setPhotoMoving(!photoMoving),
      onRemove: () => removePhoto(layer),
      onCenter: () => setPhotoFill(photoOnMainThing(photo, Math.abs(layer.box.width), Math.abs(layer.box.height)), t('Center on the main thing')),
    }
  }

  // A picture dropped on the design goes inside the shape under it, or onto a layer of its own.
  // Several go side by side.
  async function dropFiles(files: File[], clientX: number, clientY: number) {
    const d = current()
    const rect = workspaceRef.current?.getBoundingClientRect()
    const projects = await Promise.all(files.map(isProjectDrop))
    if (!d || !rect || projects.some(Boolean)) return openFiles(files)
    if (files.length > 1) return videoMode ? mediaScenes(files) : placePhotos(files)
    const [file] = files
    const point = screenToDocument(viewport, clientX - rect.left, clientY - rect.top)
    if (isVideoFile(file)) return placeVideo(file, point)
    const under = layerAt(d, point)
    if ((under?.kind === 'shape' && canFill(under.geometry)) || (under?.kind === 'text' && !under.pageNumber)) void photoInto(file, under.id)
    else void placePhoto(file, point)
  }

  async function isProjectDrop(file: File): Promise<boolean> {
    if (file.name.toLowerCase().endsWith(`.${EXPORT_FORMATS.project.extension}`)) return true
    return !file.type.startsWith('image/') && !isVideoFile(file) && !looksLikeTiff(file) && !(await isHeic(file))
  }

  // Opens the computer's file picker for one of the jobs a picked file can have.
  function pickFile(mode: 'open' | 'place' | 'pages' | 'collage' | 'scenes' | 'ideas' | { into: string } | { swap: string }) {
    const input = fileInputRef.current
    if (!input) return
    fileModeRef.current = mode
    input.accept = mode === 'open' || mode === 'pages' ? `${OPEN_FILES},.${EXPORT_FORMATS.project.extension}` : mode === 'place' || mode === 'scenes' ? `${PICTURE_FILES},${VIDEO_FILES}` : PICTURE_FILES
    input.multiple = mode === 'open' || mode === 'scenes' || mode === 'place' || mode === 'pages' || mode === 'collage'
    input.click()
  }

  function handlePickedFiles(files: File[]) {
    const mode = fileModeRef.current
    fileModeRef.current = 'open'
    if (mode === 'open') void openFiles(files)
    else if (mode === 'place') void placePhotos(files)
    else if (mode === 'pages') void addFilePages(files)
    else if (mode === 'scenes') void mediaScenes(files)
    else if (mode === 'collage') void collageFiles(files)
    else if (mode === 'ideas') void ideasFromFile(files[0])
    else if ('swap' in mode) void swapWith(files[0], mode.swap)
    else void photoInto(files[0], mode.into)
  }

  // A picture becomes a new design; a project file comes back with all its layers.
  async function openFile(file: File) {
    try {
      const { doc: next, skipped, note } = await openDesignFileWithNote(file)
      await leaveDesign(() => showDocument(next))
      if (note) inform(note)
      if (skipped > 0) inform(t('Only the first {count} pages were opened; {skipped} more were left out.', { count: MAX_PDF_PAGES, skipped }))
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  // Goes back to an earlier version of the open design. How it is now is kept as a version first,
  // so going back can itself be undone from Earlier versions.
  async function restoreVersion(version: DesignVersion) {
    setDialog(null)
    const d = editor.getDoc()
    if (!d || d.id !== version.designId) return
    try {
      // Read first: keeping how it is now may make room by letting go of the oldest version.
      const earlier = await loadVersion(version.key)
      if (!earlier) throw new Error(t("That version isn't in this browser anymore."))
      if (!(await autosave.flush())) throw new Error(t("Your latest changes couldn't be kept in this browser."))
      const [project, thumbnail] = await Promise.all([encodeKept(d), designThumbnail(d)])
      await saveDesign({ id: d.id, name: d.name, width: d.width, height: d.height, updatedAt: Date.now(), thumbnail }, project, undefined, 'keep')
      const next = await decodeProject(earlier, d.id)
      await saveDesign({ id: d.id, name: next.name, width: next.width, height: next.height, updatedAt: Date.now(), thumbnail: version.thumbnail }, earlier, undefined, 'none')
      showDocument(next, true)
      inform(t('Back to the earlier version ({when}). How it was a moment ago is in Earlier versions too.', { when: describeVersion(version.savedAt) }))
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  async function openSaved(design: SavedDesign) {
    try {
      const file = await loadDesign(design.id)
      if (!file) throw new Error(t("“{name}” isn't in this browser anymore. It may have been deleted in another tab.", { name: design.name }))
      const next = await decodeProject(file, design.id)
      await leaveDesign(() => showDocument(next, true))
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  function createDocument({ name, width, height, background, ppi }: Omit<NewDocumentOptions, 'ppi'> & { ppi?: number }) {
    try {
      const next = createBlankDocument(name, width, height, background, ppi)
      setDialog(null)
      void leaveDesign(() => {
        setTool('move')
        showDocument(next)
      })
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  // Starts a lesson on a new page of its own, so nothing the learner made before is touched.
  async function startLesson(next: Lesson, watch = false) {
    // Right inside the click, so the browser lets the guide's voice play.
    unlockVoice()
    setDialog(null)
    try {
      const names = await savedNames()
      const page = typeof next.page === 'function' ? await next.page() : createBlankDocument(next.title(), next.page.width, next.page.height, 'white')
      page.name = uniqueName(next.title(), names)
      await leaveDesign(() => {
        setVideoMode(false)
        setOpenPanel(null)
        setTool('move')
        showDocument(page)
        setLesson((before) => ({ lesson: next, watch, go: (before?.go ?? 0) + 1, docId: page.id }))
      })
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  const lessonHost: LessonHost = {
    getDoc: editor.getDoc,
    getTool: () => tool,
    getRevision: () => editor.revision,
    pickedIds: () => {
      const d = editor.getDoc()
      return manyIn(d) ?? (d?.activeLayerId ? [d.activeLayerId] : [])
    },
    typing: () => textEditRef.current?.layer.text ?? null,
    canRedo: () => editor.redoLabel !== null,
    copying: () => !!copySource,
    getViewport: () => viewportRef.current,
    change: (label, update) => editor.change(label, update),
    select: editor.select,
    pickColor: (hex) => panelColorRef.current(hex),
  }

  // Names already used by designs kept in this browser, so a new one never looks like an old one.
  function savedNames(): Promise<string[]> {
    return listDesigns().then(
      (list) => list.map((d) => d.name),
      () => [],
    )
  }

  // `taken` are the names of the designs on the start screen.
  function createFromPreset(preset: SizePreset, taken: string[]) {
    createDocument({ name: uniqueName(preset.name, taken), width: preset.width, height: preset.height, background: 'white' })
  }

  // A ready layout becomes a new design: every part a shape or a text, its colors and text
  // styles kept as the design's own.
  async function startFromLayout(layout: LayoutInfo, colors: string) {
    try {
      await loadLayoutFonts(layout)
      const next = buildLayout(layout, colors, uniqueName(layout.name, await savedNames()))
      setDialog(null)
      void leaveDesign(() => {
        setTool('move')
        showDocument(next)
      })
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  // My layouts: the open design is kept as a layout (pro programs call it a template), so new
  // designs can start from it. It's a copy: changing the design later leaves the layout as it is.
  async function saveAsMyLayout() {
    const d = current()
    if (!d) return
    try {
      const [project, thumbnail] = await Promise.all([encodeKept(d), designThumbnail(d)])
      await saveMyLayout({ id: createDesignId(), name: d.name, width: d.width, height: d.height, updatedAt: Date.now(), thumbnail }, project)
      inform(t('“{name}” is saved as your layout. Find it in Ready layouts, under Mine.', { name: d.name }))
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  // A new design that starts as a copy of one of the user's own layouts.
  async function startFromMyLayout(layout: SavedDesign) {
    try {
      const file = await loadMyLayout(layout.id)
      if (!file) throw new Error(t("“{name}” isn't in this browser anymore. It may have been deleted in another tab.", { name: layout.name }))
      const next = await decodeProject(file)
      next.name = uniqueName(layout.name, await savedNames())
      setDialog(null)
      void leaveDesign(() => {
        setTool('move')
        showDocument(next)
        // A layout made to be filled in again asks for this week's words right away.
        if (next.refill) {
          setRefillNew({ into: 'this', name: next.name })
          setDialog('refill')
        }
      })
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  async function download({ format, quality, fileName, pdf, extras }: ExportOptions) {
    const d = current()
    if (!d) return
    try {
      downloadBlob(await exportDocument(d, format, quality / 100, pdf, extras), fileName)
      editor.markSaved()
      setDialog(null)
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  // The share window of the computer or phone, with the finished file in it.
  async function share({ format, quality, fileName, pdf, extras }: ExportOptions) {
    const d = current()
    if (!d) return
    const key = JSON.stringify({ format, quality, pdf, extras })
    try {
      const ready = readyToShare.current
      const blob = ready?.doc === d && ready.key === key ? ready.blob : await exportDocument(d, format, quality / 100, pdf, extras)
      const result = await shareFile(blob, fileName)
      readyToShare.current = result === 'late' ? { doc: d, key, blob } : null
      if (result === 'late') inform(t('It’s ready. Press Share once more.'))
      else if (result === 'shared') setDialog(null)
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  async function copyAsPicture() {
    settle()
    const d = current()
    if (!d) return
    try {
      await loadDesignFonts(d)
      if (await copyPicture(flattenDocument(d))) inform(t('The page is copied as a picture. Paste it into a message or a document.'))
      else problem(t('This browser didn’t let the picture be copied. Download it instead.'))
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  // What could be saved by itself: the things picked with Arrange, when there's more on the page.
  const pickedToSave = tool === 'move' && doc && doc.layers.filter((l) => l.visible).length > 1 ? (picked ?? (activeNow?.visible ? [activeNow.id] : [])) : []

  // Make one for each: a new design with a page for every line of the list.
  function makeFromList(list: { text: string; csv: boolean }, choices: ListChoices) {
    const d = current()
    if (!d) return
    setDialog(null)
    try {
      const next = designFromList(d, readList(list.text, list.csv), choices, t('{name} for each', { name: d.name }))
      const count = next.pages?.length ?? 1
      void leaveDesign(() => {
        setTool('move')
        showDocument(next)
        inform(t('Made {count} designs, one on each page. Download them as one PDF to print, or as pictures with Every page.', { count }))
      })
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  // Fill in the words: a design filled in again and again, like a weekly sheet. A filled-in one is
  // most likely wanted as a new design, so last week's stays.
  const [refillNew, setRefillNew] = useState<{ into: RefillInto; name: string }>({ into: 'this', name: '' })
  async function openRefill(into?: RefillInto) {
    settle()
    const d = current()
    if (!d) return
    const names = await savedNames()
    if (current()?.id !== d.id) return
    // "Weekly sheet 3" after "Weekly sheet 2".
    const name = d.name.replace(/ \d{1,3}$/, '')
    setRefillNew({ into: into ?? (d.refill?.filled ? 'new' : 'this'), name: uniqueName(name, [...names, d.name, name]) })
    setDialog('refill')
  }

  // An idea for the pages of a booklet or a sheet, put on a new design or on this one.
  async function makeBooklet({ into, width, height, choice, style, words, names }: BookletPlan) {
    const open = current()
    setDialog(null)
    try {
      await Promise.all([loadFont(style, words.long), loadFont({ ...style, weight: 700 }, words.title)])
      if (into === 'this' && open) {
        if (current() !== open) return
        const free = pageIsFree(open)
        setPicked(null)
        editor.change(t('Booklet or sheet'), (d) => makePages(d, choice, { style, words, names, free }))
      } else {
        const blank = createBlankDocument(uniqueName(t('Booklet'), await savedNames()), width, height, 'white')
        const next = goToPage(makePages(blank, choice, { style, words, names, free: true }), 0)
        await leaveDesign(() => {
          setTool('move')
          showDocument(next)
        })
      }
      inform(t('Your pages are ready. Move or change anything, then press Fill in the words to put in your own.'))
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  const pageIsFree = (d: EditorDocument) => isFreePage(d, isBlank)

  async function fillIn(into: RefillInto, choices: RefillChoices, name: string) {
    const d = current()
    if (!d) return
    setDialog(null)
    try {
      // The words are measured with their real letters, so what fits really fits.
      for (const page of pageDocuments(refill(d, choices).doc)) await loadDesignFonts(page)
      const filled = refill(d, choices)
      if (current() !== d) return
      setPicked(null)
      if (into === 'this') {
        editor.change(t('Fill in the words'), () => filled.doc)
        inform(t('The words are in.'))
        return
      }
      const id = createDesignId()
      // The one it is made from stays in Your designs, also when it was never changed.
      if (autosave.status === null) autosave.keep()
      await leaveDesign(() => {
        setTool('move')
        // A new design starts at its first page.
        showDocument({ ...goToPage(filled.doc, 0), id, name })
        autosave.keep()
        inform(t('“{name}” is ready. The one before is still in Your designs.', { name }))
      })
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  // Change many photos at once: each one changed in turn, then all of them downloaded in one zip.
  async function changeManyPhotos(files: File[], recipe: BatchRecipe) {
    setDialog(null)
    try {
      const result = await runBatch(files, recipe, (done) =>
        setNotice({ message: t('Changing the photos: {done} of {count} done…', { done, count: files.length }), tone: 'info' }),
      )
      if (result.done > 0) downloadBlob(result.zip, `${t('Changed photos')}.zip`)
      if (result.failed.length) problem(t('{done} photos were changed. These couldn’t be opened: {names}', { done: result.done, names: result.failed.join(', ') }))
      else inform(t('All {count} photos were changed. They are in one zip file, usually in your Downloads folder.', { count: result.done }))
    } catch (e) {
      problem(errorMessage(e))
    }
  }

  function rememberColor(used: string) {
    setRecentColors((recent) => [used, ...recent.filter((c) => c !== used)].slice(0, MAX_RECENT_COLORS))
  }

  // Fade: what's softly hidden on a layer changed (a brush stroke, a ready-made fade, or all back).
  function changeHide(layerId: string, hide: LayerHide | null, label: string) {
    editor.change(label, (d) => ({ ...d, layers: d.layers.map((l) => (l.id === layerId ? { ...l, hide } : l)) }), { bytes: hide ? canvasBytes(hide.canvas) : 0 })
  }

  const fadeLayer = tool === 'fade' && activeNow ? activeNow : null
  function fadeSide(side: FadeSide) {
    const layer = current() && activeLayer(current()!)
    if (!layer) return
    setFadePreview(null)
    changeHide(layer.id, addFade(layer, side), FADES.find((f) => f.side === side)!.name)
  }
  // The ready-made fade pointed at, shown on the design.
  const fadePreviewLayer = useMemo(
    () => (fadeLayer && fadePreview ? { ...fadeLayer, hide: addFade(fadeLayer, fadePreview) } : null),
    [fadeLayer, fadePreview],
  )

  function handleStroke(layerId: string, result: StrokeResult, label: string, grown?: PixelLayer) {
    editor.commitStroke(label, layerId, result, grown)
    if (tool === 'brush') rememberColor(color)
  }

  // Fix spots: what was brushed over is filled in from around it, using the picture nearby.
  function healArea(layerId: string, marks: { canvas: HTMLCanvasElement; x: number; y: number }) {
    if (healMode === 'eyes') return fixEye(layerId, marks)
    const layer = current()?.layers.find((l) => l.id === layerId)
    if (!hasOwnPixels(layer)) return
    const side = Math.max(marks.canvas.width, marks.canvas.height)
    const margin = Math.min(HEAL_MAX_MARGIN, Math.max(HEAL_MIN_MARGIN, side * 1.5))
    const area = intersectRect(layerBounds(layer), {
      x: Math.floor(marks.x - margin),
      y: Math.floor(marks.y - margin),
      width: Math.ceil(marks.canvas.width + margin * 2),
      height: Math.ceil(marks.canvas.height + margin * 2),
    })
    if (!area) return
    editor.paint(t('Fix spots'), layerId, area, (ctx, l) => healRegion(ctx, l, area, marks))
  }

  // Red eyes: the red under the marks turns dark, with a little room around for marks that are too small.
  function fixEye(layerId: string, marks: { canvas: HTMLCanvasElement; x: number; y: number }) {
    const layer = current()?.layers.find((l) => l.id === layerId)
    if (!hasOwnPixels(layer)) return
    const target = settleLayer(layer)
    const margin = Math.max(12, Math.max(marks.canvas.width, marks.canvas.height))
    const x = Math.max(0, Math.floor(marks.x - target.x - margin))
    const y = Math.max(0, Math.floor(marks.y - target.y - margin))
    const width = Math.min(target.canvas.width, Math.ceil(marks.x - target.x + marks.canvas.width + margin)) - x
    const height = Math.min(target.canvas.height, Math.ceil(marks.y - target.y + marks.canvas.height + margin)) - y
    if (width <= 0 || height <= 0) return
    const marked = createCanvas(width, height)
    getContext2d(marked).drawImage(marks.canvas, marks.x - target.x - x, marks.y - target.y - y)
    const strength = getContext2d(marked).getImageData(0, 0, width, height).data.filter((_, i) => i % 4 === 3)
    const image = getContext2d(target.canvas).getImageData(x, y, width, height)
    if (!fixRedEye(image.data, width, height, strength)) return inform(t('No red eye was found there. Click right on the red part.'))
    editor.paint(t('Fix red eyes'), layerId, { x: x + target.x, y: y + target.y, width, height }, (ctx) => ctx.putImageData(image, x, y))
  }

  // A brush stroke where nothing can be painted on (the page, a shape, text, a locked picture) goes
  // on a new drawing right above what's picked.
  // Lighten and Darken get a drawing of light and shade, which softly mixes with what's below it.
  function newDrawingForStroke(light = false): PixelLayer | null {
    const d = current()
    if (!d) return null
    const plain = createLayer(light ? t('Light and shade') : nextLayerName(d.layers), d.width, d.height)
    const layer: PixelLayer = light ? { ...plain, blend: 'soft-light' } : plain
    editor.startDrawing(layer)
    return layer
  }

  // Paints on a new drawing above what's picked, in one undo step.
  function paintNewDrawing(label: string, draw: (ctx: CanvasRenderingContext2D, layer: PixelLayer) => void) {
    const d = current()
    if (!d) return
    const layer = createLayer(nextLayerName(d.layers), d.width, d.height)
    const ctx = getContext2d(layer.canvas)
    ctx.save()
    draw(ctx, layer)
    ctx.restore()
    editor.change(label, (doc) => insertLayerAboveActive(doc, layer), { bytes: canvasBytes(layer.canvas) })
  }

  // The drawing or photo the selected layer is, if pixels can be painted on it right now.
  function drawingTarget(): PixelLayer | null {
    const d = current()
    const layer = d ? activeLayer(d) : undefined
    return hasOwnPixels(layer) && !layer.locked && layer.visible ? layer : null
  }

  function handlePickColor(hex: string) {
    setColor(hex)
    if (tool === 'picker') setToolState(lastDrawToolRef.current)
  }

  function handleMove(session: MoveSession, dx: number, dy: number) {
    const layer = current()?.layers.find((l) => l.id === session.layerId)
    editor.change(session.label, (d) => session.commit(d, dx, dy), { bytes: session.movesSelection && layer ? layerBytes(layer) : 0 })
    fillGapWhenReady(session.layerId, session.gap)
  }

  // A part was put down before the gap it left was filled: the gap is filled in a moment later, as
  // its own step, unless the picture changed in the meantime.
  function fillGapWhenReady(layerId: string, gap: GapFill | null) {
    if (!gap || gap.patch) return
    const layer = current()?.layers.find((l) => l.id === layerId)
    if (layer?.kind !== 'raster') return
    const { canvas } = layer
    const version = pixelVersion(canvas)
    inform(t('AI is filling the gap…'))
    void gap.ready.then((patch) => {
      const now = current()?.layers.find((l) => l.id === layerId)
      if (!patch || now?.kind !== 'raster' || now.canvas !== canvas || pixelVersion(canvas) !== version) return
      setNotice(null)
      editor.paint(t('Fill the gap'), layerId, gap.area, (ctx, l) => {
        // Only the see-through gap is filled; whatever was put down over it stays on top.
        ctx.globalCompositeOperation = 'destination-over'
        ctx.drawImage(patch, gap.area.x - l.x, gap.area.y - l.y)
      })
    })
  }

  // Memory a layer's pixels take, for the undo history.
  function layerBytes(layer: Layer): number {
    return layer.kind === 'raster' ? canvasBytes(layer.canvas) : 0
  }

  // Same color: everything of a similar color to the clicked spot, in what you see.
  function colorSelect(point: Point, mode: SelectionMode) {
    if (edgeChanged) applyEdge()
    const d = current()
    if (!d) return
    const mask = colorMaskAt(d, point, Math.round(colorTolerance * 255), colorTouching)
    const ops = mask ? maskToOps(mask, d.width, d.height, 1, 1) : []
    if (ops.length === 0) {
      problem(t('Nothing big enough was found there. Try a higher “Similar colors”.'))
      return
    }
    setSelection(mode === 'add' ? t('Add to selection') : mode === 'subtract' ? t('Remove from selection') : t('Select same color'), (doc) => combineFound(doc.selection, ops, mode))
  }

  // Paint over: the brush picks what it touches and spreads to the look-alike colors around it.
  function paintSelect(points: Point[], radius: number, mode: SelectionMode) {
    if (edgeChanged) applyEdge()
    const d = current()
    if (!d) return
    const mask = paintedMaskAt(d, points, radius, Math.round(colorTolerance * 255))
    const ops = mask ? maskToOps(mask, d.width, d.height, 1, 1) : []
    if (ops.length === 0) {
      problem(t('Nothing was picked there. Paint right over the part you want.'))
      return
    }
    setSelection(mode === 'add' ? t('Add to selection') : mode === 'subtract' ? t('Remove from selection') : t('Paint to select'), (doc) => combineFound(doc.selection, ops, mode))
  }

  // Its shape: exactly the parts of the picked thing that show, nothing around it.
  function selectLayerShape() {
    const d = current()
    const layer = d && activeLayer(d)
    if (!d) return
    if (!layer) {
      problem(t('Pick something on your design first, then select its shape.'))
      return
    }
    const canvas = createCanvas(d.width, d.height)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    drawLayer(ctx, d, layer)
    const pixels = ctx.getImageData(0, 0, d.width, d.height).data
    const mask = new Uint8Array(d.width * d.height)
    for (let i = 0; i < mask.length; i++) mask[i] = pixels[i * 4 + 3] >= 128 ? 1 : 0
    const ops = maskToOps(mask, d.width, d.height, 1, 1)
    if (ops.length === 0) {
      problem(t('“{name}” has nothing on the page to select.', { name: layer.name }))
      return
    }
    setSelection(t('Select its shape'), () => ({ ops }))
  }

  function applyEdge() {
    const edit = edgeShown
    setEdgeEdit(null)
    if (!edit || (edit.soften === 0 && edit.grow === 0)) return
    setSelection(t('Change selection edge'), (d) => (d.selection === edit.base ? refineSelection(edit.base, edit) : d.selection))
  }

  function handleSelect(selection: Selection | null, label: string) {
    // A warning from an earlier try (say, Same color finding nothing) no longer fits a new selection.
    setNotice((n) => (n?.tone === 'problem' ? null : n))
    editor.change(label, (d) => ({ ...d, selection }))
  }

  function handleFill(point: Point) {
    const d = current()
    if (!d) return
    const layer = activeLayer(d)
    // Clicking a shape colors it in, and clicking text colors its letters.
    const shape = layerAt(d, point)
    if (shape?.kind === 'text') {
      editor.select(shape.id)
      // One color for all its letters, in place of a gradient, a photo or words with their own color.
      editor.change(t('Color text'), (doc) => replaceLayer(doc, withPhoto(changeText(shape, { style: { color, gradient: null } }), null)))
      rememberColor(color)
      return
    }
    if (shape?.kind === 'shape' && canFill(shape.geometry)) {
      editor.select(shape.id)
      editor.change(t('Fill shape'), (doc) => updateShape(doc, shape.id, { fill: { kind: 'color', color } }))
      rememberColor(color)
      return
    }
    if (layer && !layer.visible) {
      problem(t('“{name}” is hidden. Click its light bulb in the Layers panel to show it, then fill again.', { name: layer.name }))
      return
    }
    const target = drawingTarget()
    // On empty paper, with no drawing picked, the bucket colors the page itself.
    if (!target && !d.selection && sampleColor({ ...d, background: null }, point.x, point.y) === null) {
      editor.change(t('Page color'), (doc) => ({ ...doc, background: color, pageGradient: null }))
      rememberColor(color)
      return
    }
    const pieces = fillArea(d, point, color, Math.round(fillTolerance * 255))
    if (!pieces) return
    const { core, rim } = pieces
    const area = { x: core.x, y: core.y, width: core.canvas.width, height: core.canvas.height }
    const draw = (ctx: CanvasRenderingContext2D, l: PixelLayer) => {
      ctx.drawImage(core.canvas, core.x - l.x, core.y - l.y)
      // The rim slips underneath what's already there, so outlines keep their soft edges.
      ctx.globalCompositeOperation = 'destination-over'
      ctx.drawImage(rim.canvas, rim.x - l.x, rim.y - l.y)
    }
    if (target) editor.paint(t('Fill area'), target.id, area, draw)
    else paintNewDrawing(t('Fill area'), draw)
    rememberColor(color)
  }

  function changeBrushSize(direction: 1 | -1) {
    const update = (state: { settings: BrushSettings; presetId: string | null }) => ({
      ...state,
      settings: { ...state.settings, size: stepBrushSize(state.settings.size, direction) },
    })
    if (tool === 'eraser') setEraser(update)
    else if (tool === 'heal') setHealSize((size) => stepBrushSize(size, direction))
    else if (tool === 'push') setPushSettings((p) => ({ ...p, size: stepBrushSize(p.size, direction) }))
    else if (tool === 'fade') setFadeBrush((b) => ({ ...b, size: stepBrushSize(b.size, direction) }))
    else if (tool === 'clone') setCopyBrush((b) => ({ ...b, size: stepBrushSize(b.size, direction) }))
    else setBrush(update)
  }

  function zoomBy(direction: 1 | -1) {
    setViewport((v) => zoomAtPoint(v, nextZoomLevel(v.zoom, direction), workspace.width / 2, workspace.height / 2))
  }

  // The selected layer, if it can be changed; otherwise says why not.
  function usableLayer(doing: string): Layer | null {
    const d = current()
    const layer = d && activeLayer(d)
    if (!d) return null
    if (!layer) {
      problem(t('Pick something on your design first, then {doing}.', { doing }))
      return null
    }
    if (!layer.visible) {
      problem(t('“{name}” is hidden. Click its light bulb in the Layers panel to show it, then {doing} again.', { name: layer.name, doing }))
      return null
    }
    return layer
  }

  // The selected layer, if its pixels can be changed; shapes are changed as a whole instead.
  function paintableLayer(doing: string): PixelLayer | null {
    const layer = usableLayer(doing)
    if (layer && layer.kind !== 'raster') {
      problem(
        layer.kind === 'text'
          ? t("“{name}” is text, so you can't {doing} part of it. Change it with Arrange and the Text panel, or pick a paint layer.", { name: layer.name, doing })
          : t("“{name}” is a shape, so you can't {doing} part of it. Change it with Arrange and the Shape panel, or pick a paint layer.", { name: layer.name, doing }),
      )
      return null
    }
    if (layer && !hasOwnPixels(layer)) {
      problem(t('“{name}” moves in the video, so you can’t {doing} part of it. Crop it, or put something over it.', { name: layer.name, doing }))
      return null
    }
    return layer
  }

  // Selections that end up empty (say, everything was taken away) count as no selection.
  function setSelection(label: string, next: (d: EditorDocument) => Selection | null) {
    setNotice((n) => (n?.tone === 'problem' ? null : n))
    editor.change(label, (d) => {
      const selection = next(d)
      return { ...d, selection: selection && selectionInfo(selection, d.width, d.height).bounds ? selection : null }
    })
  }

  // While the magic selection is chosen, the AI gets the design ready ahead of time, a moment after
  // it last changed, so clicks are quick.
  const magicOn = tool === 'select' && selectionShape === 'magic' && !!doc
  useEffect(() => {
    if (!magicOn) return
    const timer = window.setTimeout(() => {
      const d = current()
      if (!d) return
      const { key, picture } = aiPicture(d)
      const stop = onAiProgress((share) =>
        setNotice({ message: t('Getting the magic selection ready. This happens only the first time: {percent}%', { percent: Math.round(share * 100) }), tone: 'info' }),
      )
      prepareThing(key, picture)
        .catch(() => {})
        .finally(stop)
    }, MAGIC_PREPARE_DELAY_MS)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [magicOn, editor.revision])

  // Main thing: AI finds what the design or photo is mostly of, with one click (pro: Select Subject).
  function selectMainThing() {
    const d = current()
    if (!d) return
    // With a photo picked, it looks inside that photo; otherwise at the whole design.
    const layer = activeLayer(d)
    const page = { x: 0, y: 0, width: d.width, height: d.height }
    const area = (layer?.kind === 'raster' && intersectRect(layerBounds(layer), page)) || page
    const inset = Math.max(1, Math.round(Math.min(area.width, area.height) * 0.01))
    void magicSelect({ box: { x: area.x + inset, y: area.y + inset, width: area.width - inset * 2, height: area.height - inset * 2 } }, 'replace', true)
  }

  // Select the sky: plain math finds the smooth, light part that starts at the top (pro: Select
  // Sky). With a photo picked it looks only inside that photo; otherwise at the whole design.
  function selectSky() {
    const d = current()
    if (!d) return
    const layer = activeLayer(d)
    const page = { x: 0, y: 0, width: d.width, height: d.height }
    const area = (layer?.kind === 'raster' && intersectRect(layerBounds(layer), page)) || page
    const scale = Math.min(1, SKY_PICTURE_SIDE / Math.max(area.width, area.height))
    const width = Math.max(4, Math.round(area.width * scale))
    const height = Math.max(4, Math.round(area.height * scale))
    const small = createCanvas(width, height)
    const ctx = small.getContext('2d', { willReadFrequently: true })!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(flattenDocument(d), area.x, area.y, area.width, area.height, 0, 0, width, height)
    const image = ctx.getImageData(0, 0, width, height)
    const found = findSky(image.data, width, height)
    if (!found) {
      problem(t('No sky was found. Select the sky works on photos taken outside, where the sky reaches the top. You can also choose Magic and click the sky.'))
      return
    }
    const rgb = new Uint8ClampedArray(width * height * 3)
    for (let i = 0; i < width * height; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = image.data[i * 4 + c]
    const refined = refineEdge(found.sky, rgb, width, height)
    const mask = new Uint8Array(width * height)
    for (let i = 0; i < mask.length; i++) mask[i] = refined[i] >= 0.5 ? 1 : 0
    const ops = maskToOps(mask, width, height, area.width / width, area.height / height).map((op) =>
      op.kind === 'polygon' ? { ...op, points: op.points.map((pt) => ({ x: pt.x + area.x, y: pt.y + area.y })) } : op,
    )
    if (ops.length === 0) {
      problem(t('No sky was found. Select the sky works on photos taken outside, where the sky reaches the top. You can also choose Magic and click the sky.'))
      return
    }
    setSelection(t('Select the sky'), () => ({ ops }))
    inform(t('The sky is selected. Choose Adjust to change just the sky, or press Swap to select everything else.'))
  }

  // Magic selection: AI finds the thing that was clicked (or boxed) in everything that shows.
  async function magicSelect(target: { point: Point } | { box: Rect }, mode: SelectionMode, mainThing = false) {
    if (edgeChanged) applyEdge()
    const d = current()
    if (!d) return
    const { key, width, height, picture } = aiPicture(d)
    const sx = width / d.width
    const sy = height / d.height
    const points = 'point' in target ? [{ x: target.point.x * sx, y: target.point.y * sy, inside: true }] : []
    const box: [number, number, number, number] | undefined =
      'box' in target ? [target.box.x * sx, target.box.y * sy, (target.box.x + target.box.width) * sx, (target.box.y + target.box.height) * sy] : undefined
    setNotice({ message: t('Finding it…'), tone: 'info', stays: true })
    const stop = onAiProgress((share) =>
      setNotice({ message: share < 1 ? t('Getting the magic selection ready. This happens only the first time: {percent}%', { percent: Math.round(share * 100) }) : t('Finding it…'), tone: 'info', stays: true }),
    )
    try {
      const found = await findThing(key, picture, points, box)
      // Another page or design was opened meanwhile: what was found isn't there.
      const now = current()
      if (now?.id !== d.id || pageIndex(now) !== pageIndex(d) || now.width !== d.width || now.height !== d.height) return setNotice(null)
      const ops = maskToOps(found.mask, found.width, found.height, d.width / found.width, d.height / found.height)
      const size = found.width * found.height
      let kept = 0
      for (let i = 0; i < size; i++) kept += found.mask[i] ? 1 : 0
      if (mainThing && (kept < size * 0.005 || kept > size * 0.97)) {
        problem(t('The AI could not tell what the main thing is here. Choose Magic and click right on it instead.'))
        return
      }
      if (ops.length === 0) {
        problem(t('Nothing was found there. Click right on the thing you want, or drag a box around it.'))
        return
      }
      setNotice(null)
      if (mainThing) {
        setSelection(t('Select main thing'), () => ({ ops }))
        inform(t('The main thing is selected. To work on the background instead, press Swap.'))
        return
      }
      setSelection(mode === 'add' ? t('Add to selection') : mode === 'subtract' ? t('Remove from selection') : t('Magic select'), (doc) => combineFound(doc.selection, ops, mode))
    } catch (error) {
      problem(aiTrouble(error, t("The magic selection couldn't start. Check that you're online, then try again.")))
    } finally {
      stop()
    }
  }

  // Remove background: AI finds the main thing in a photo and everything around it becomes see-through.
  async function removeBackground(layerId: string) {
    const d = current()
    const layer = d?.layers.find((l) => l.id === layerId)
    if (!d || !layer || layer.kind !== 'raster') return
    const source = layer.canvas
    const scale = Math.min(1, AI_PICTURE_SIDE / Math.max(source.width, source.height))
    const width = Math.max(1, Math.round(source.width * scale))
    const height = Math.max(1, Math.round(source.height * scale))
    const picture = () => {
      const small = createCanvas(width, height)
      const ctx = small.getContext('2d', { willReadFrequently: true })!
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(source, 0, 0, width, height)
      return ctx.getImageData(0, 0, width, height)
    }
    const key = `layer:${canvasKey(source)}:${layerVersion(layer)}:${width}x${height}`
    setNotice({ message: t('Removing the background…'), tone: 'info', stays: true })
    const stop = onAiProgress((share) =>
      setNotice({ message: share < 1 ? t('Getting the AI ready. This happens only the first time: {percent}%', { percent: Math.round(share * 100) }) : t('Removing the background…'), tone: 'info', stays: true }),
    )
    try {
      const found = await findMainThingIn(key, picture, width, height)
      // The photo was cropped, changed or taken away meanwhile: it starts again with the photo as it is now.
      const now = current()?.layers.find((l) => l.id === layerId)
      if (now?.kind !== 'raster') return setNotice(null)
      if (now.canvas !== source) return void removeBackground(layerId)
      const size = found.width * found.height
      let kept = 0
      for (let i = 0; i < size; i++) kept += found.mask[i] ? 1 : 0
      if (kept < size * 0.005 || kept > size * 0.97) {
        problem(t('The AI could not tell what to keep in this photo. Try Select → Magic: click the thing, then Invert and Delete.'))
        return
      }
      const mask = createCanvas(found.width, found.height)
      const maskCtx = getContext2d(mask)
      const pixels = maskCtx.createImageData(found.width, found.height)
      for (let i = 0; i < size; i++) pixels.data[i * 4 + 3] = found.alpha[i]
      maskCtx.putImageData(pixels, 0, 0)
      const out = createCanvas(source.width, source.height)
      const ctx = getContext2d(out)
      ctx.drawImage(source, 0, 0)
      // Put back afterwards: this becomes the layer, and later painting on it expects a fresh context.
      ctx.save()
      ctx.globalCompositeOperation = 'destination-in'
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(mask, 0, 0, source.width, source.height)
      ctx.restore()
      setNotice(null)
      editor.change(t('Remove background'), (next) => {
        const now = next.layers.find((l) => l.id === layerId)
        return now && now.kind === 'raster' && now.canvas === source ? replaceLayer(next, { ...now, canvas: out }) : next
      }, { bytes: canvasBytes(out) })
      inform(t('Background removed. Press Undo if you want it back.'))
    } catch (error) {
      problem(aiTrouble(error, t("Remove background couldn't start. Check that you're online, then try again.")))
    } finally {
      stop()
    }
  }

  // The selected part of the selected layer, or a message saying there's nothing there.
  function selectedPiece(): Piece | null {
    const d = current()
    const layer = d && activeLayer(d)
    if (!d) return null
    if (!layer) {
      problem(t('Pick a drawing or photo first (in the Layers panel or with Arrange), then copy part of it.'))
      return null
    }
    const piece = copySelected(layer, d)
    if (!piece || isBlank(piece.canvas)) {
      problem(d.selection ? t('There is nothing in the selected area on “{name}”.', { name: layer.name }) : t('“{name}” is empty, so there is nothing to copy.', { name: layer.name }))
      return null
    }
    return piece
  }

  // Puts a picture on a new layer: where it was copied from, or in the middle if that's off the design.
  function pastePiece(piece: Piece | { canvas: HTMLCanvasElement; x?: number; y?: number }) {
    const { canvas } = piece
    const d = current()
    if (!d) {
      // With no design open, the pasted picture becomes a new design.
      showDocument(createDocumentFromImage(t('Pasted picture'), canvas, canvas.width, canvas.height))
      return
    }
    const onDesign =
      piece.x !== undefined &&
      piece.y !== undefined &&
      intersectRect({ x: piece.x, y: piece.y, width: canvas.width, height: canvas.height }, { x: 0, y: 0, width: d.width, height: d.height })
    const x = onDesign ? piece.x! : Math.round((d.width - canvas.width) / 2)
    const y = onDesign ? piece.y! : Math.round((d.height - canvas.height) / 2)
    // A copy, so changing the pasted layer never changes what's on the clipboard.
    const copy = createCanvas(canvas.width, canvas.height)
    getContext2d(copy).drawImage(canvas, 0, 0)
    editor.change(t('Paste'), (doc) => ({ ...insertLayerAboveActive(doc, layerFromCanvas(t('Pasted'), copy, x, y)), selection: null }), {
      bytes: canvasBytes(copy),
    })
    setTool('move')
    inform(t('Pasted on a new layer. Drag it to put it where you want.'))
  }

  // What was copied here, pasted: whole things as they are, or part of a picture.
  function pasteClip(clip: Clip) {
    const { things, picture } = clip
    if (!things) return pastePiece(picture)
    if (!current()) {
      // With no design open, the things become a new design that fits right around them.
      const { canvas, x, y } = picture
      const page = createBlankDocument(t('Pasted picture'), Math.min(MAX_DOCUMENT_SIDE, canvas.width), Math.min(MAX_DOCUMENT_SIDE, canvas.height), 'white')
      showDocument(pasteThings(page, things, { dx: -x, dy: -y }).doc)
      return
    }
    setTool('move')
    const d = current()
    if (!d) return
    const { doc: next, ids } = pasteThings(d, things)
    editor.change(t('Paste'), () => next, { bytes: things.layers.reduce((sum, l) => sum + layerBytes(l), 0) })
    pickMany(ids)
    inform(t('Pasted. Drag it to put it where you want.'))
  }

  // Gets the fonts of words with their own looks ready.
  function loadWords({ text, spans }: PastedWords, base: TextStyle) {
    for (const { start, end, style } of spans) if (style.font || style.weight || style.italic) void loadFont({ ...base, ...style }, text.slice(start, end))
  }

  // Words copied anywhere else become words here that can be changed, and rows copied in a
  // spreadsheet become a table. Long words get smaller to fit the page.
  function pasteWords(incoming: string, html: string) {
    const d = current()
    let text = incoming.replace(/\r\n?/g, '\n').replace(/^\n+|\s+$/g, '')
    if (!d) return problem(t('Open or make a design first, then paste the words into it.'))
    const rows = readPastedRows(incoming, html)
    // A few words stay on their own line, big enough to see; more go in a box that wraps them.
    const wrap = text.length > 40 || text.includes('\n')
    const base = rows || wrap ? newTextStyle(d, 'body') : newTextStyle(d)
    // Bold words, headings and lists stay as they were copied.
    const looks = rows ? null : pastedWords(html, incoming, base)
    if (looks) {
      text = looks.text
      loadWords(looks, base)
      // Paragraphs of a page have room between them.
      if (/\n/.test(text)) base.paragraphSpace = 0.5
    }
    void loadFont(base, text)
    if (rows) {
      const rtl = rowsReadRtl(rows)
      const width = Math.round(d.width * 0.86)
      const make = (size: number) => {
        const table = newTable(rows.length, rows[0].length, { x: d.width / 2, y: 0 }, width, { ...base, size }, rtl, t('Table'))
        return fitTable({ ...table, cells: rows, columnWidths: columnShares(rows).map((share) => share * width) })
      }
      const table = shrinkToFit(base.size, make, (made) => made.box.height <= d.height * 0.92)
      const placed = { ...table, box: { ...table.box, cx: d.width / 2, cy: d.height / 2 } }
      setTool('move')
      editor.change(t('Paste'), (doc) => ({ ...insertLayerAboveActive(doc, placed), selection: null }))
      inform(t('Pasted as a table. Double-click a cell to change its words.'))
      return
    }
    const make = (size: number) => {
      const style = { ...base, size }
      const box = wrap ? { cx: d.width / 2, cy: d.height / 2, width: Math.round(d.width * 0.8), height: size, rotation: 0 } : newTextBox({ x: d.width / 2, y: d.height / 2 }, style)
      return fitText({ ...textObject(style, box, text, wrap), ...(looks ? { spans: looks.spans } : {}) })
    }
    const layer = shrinkToFit(base.size, make, ({ box }) => box.height <= d.height * 0.92 && box.width <= d.width * 0.92)
    // Words taller than the page start at its top, so the beginning can be read.
    const cy = Math.max(d.height / 2, Math.abs(layer.box.height) / 2 + d.height * 0.04)
    setTool('move')
    editor.change(t('Paste'), (doc) => ({ ...insertLayerAboveActive(doc, { ...layer, box: { ...layer.box, cx: d.width / 2, cy } }), selection: null }))
    inform(t('Pasted as words. Double-click them to change them.'))
  }

  // Something pasted: what was copied here, pictures and photos, words, or rows of a spreadsheet.
  async function pasteIncoming({ files, text, html }: Incoming) {
    const ownCopy = ownCopyCheck()
    settle()
    if (current() && isSvgCode(text)) {
      if (await placeSvg(text, t('Drawing'))) return
      return placePhoto(new globalThis.File([text], `${t('Drawing')}.svg`, { type: 'image/svg+xml' }))
    }
    if (current() && files.length === 1 && isSvg(files[0])) return placePhoto(files[0])
    const pictures: { canvas: HTMLCanvasElement; name: string }[] = []
    let trouble: unknown
    for (const file of files) {
      try {
        pictures.push({ canvas: await imageFileToCanvas(file), name: nameFromFile(file) })
      } catch (e) {
        trouble = e
      }
    }
    settle()
    // Pixel Studio's own copy remembers where it came from, so it goes back in place.
    const own = pictures.length < 2 ? ownCopy(pictures[0]?.canvas ?? null) : null
    if (own) return pasteClip(own)
    // Spreadsheets and Word also send a picture of the words; the words themselves are better. A
    // copied file sends its name along, which isn't something to paste.
    const names = files.map((f) => f.name)
    const words = text.trim() && !text.trim().split(/\s*\n\s*/).every((line) => names.some((name) => line.endsWith(name)))
    if (words) return pasteWords(text, html)
    if (pictures.length > 1) return placePictures(pictures)
    if (pictures.length === 1) return pastePiece({ canvas: pictures[0].canvas })
    if (trouble) return problem(errorMessage(trouble))
    const clip = getClipboard()
    if (clip) return pasteClip(clip)
    problem(t('Nothing to paste yet. Copy something in your design first, or copy a picture or words in another program and press {keys}.', { keys: shortcut('mod', 'V') }))
  }

  // What Copy and Cut take: the selected part of a picture, or all the picked things as they are.
  function takeCopy(): Clip | null {
    const d = current()
    if (!d) return null
    const ids = targets()
    if (d.selection || ids.length === 0) {
      const piece = selectedPiece()
      return piece && { picture: piece }
    }
    const layer = activeLayer(d)!
    if (ids.length === 1 && layer.kind === 'raster' && !selectedPiece()) return null
    const things = takeThings(d, ids)
    const picture = thingsPicture(d, things)
    return picture && { picture, things, text: thingsText(things), html: thingsPage(things) }
  }

  function moveBy(dx: number, dy: number, mergeKey?: string) {
    const layer = usableLayer(t('move it'))
    const d = current()
    if (!layer || !d) return
    // A selected part can be moved out of a locked picture, but the picture itself stays put.
    if (!d.selection && layer.locked) {
      problem(t('“{name}” is locked. Click its lock in the Layers panel to unlock it first.', { name: layer.name }))
      return
    }
    if (d.selection && !hasOwnPixels(layer)) {
      problem(t('Only pictures and paint can be moved part by part. To move the whole thing, clear the selection first.'))
      return
    }
    if (!d.selection) {
      editor.change(t('Move layer'), (doc) => startMove(doc)?.commit(doc, dx, dy) ?? doc, { mergeKey })
      return
    }
    // Nudging the same part again keeps going from where it was first picked up, so the gap it
    // left is filled once and nothing of the picture is lost along the way.
    const last = nudgeRef.current
    const going = last && last.layer === layer && last.selection === d.selection && last.fillGap === fillGap
    const session = going ? last.session : startMove(d, fillGap)
    if (!session) return
    const total = { dx: (going ? last.dx : 0) + dx, dy: (going ? last.dy : 0) + dy }
    const put = () => {
      editor.change(session.label, (doc) => session.commit(doc, total.dx, total.dy), { mergeKey, bytes: layerBytes(layer) })
      const now = current()
      const moved = now?.layers.find((l) => l.id === session.layerId)
      nudgeRef.current = moved && now?.selection ? { session, ...total, layer: moved, selection: now.selection, fillGap } : null
    }
    put()
    const { gap } = session
    if (!gap || gap.patch) return
    inform(t('AI is filling the gap…'))
    // Once the gap is filled, the part is put down again the same way, now with the gap filled in,
    // unless something else changed in the meantime.
    void gap.ready.then((patch) => {
      const latest = nudgeRef.current
      const now = current()
      if (!patch || latest?.session !== session || latest.dx !== total.dx || latest.dy !== total.dy) return
      if (now?.selection !== latest.selection || !now.layers.includes(latest.layer)) return
      setNotice(null)
      put()
    })
  }

  // Whole-design changes: the view refits so the whole result is in sight.
  // Size changes apply to every page, so all pages stay the same size; `onePage` keeps a change
  // (like a flip) to the page being worked on.
  function changeWholeDesign(label: string, update: (d: EditorDocument) => EditorDocument, onePage = false) {
    settle()
    const d = current()
    if (!d) return
    const bytes = onePage ? documentBytes(d) : pageDocuments(d).reduce((sum, page) => sum + documentBytes(page), 0)
    editor.change(label, onePage ? update : (doc) => changeEveryPage(doc, update), { bytes })
    const next = current()
    if (next) setViewport(fitted(next, false))
    if (!onePage && !pagesSameSize(d)) inform(t('Only the pages the size of this one changed. Pages of other sizes stay as they are.'))
  }

  const layers = {
    select: (layerId: string) => {
      settle()
      pickOne(layerId)
    },
    add: () => {
      settle()
      editor.change(t('New layer'), (d) => insertLayerAboveActive(d, createLayer(nextLayerName(d.layers), d.width, d.height)))
    },
    duplicate: () => {
      settle()
      const d = current()
      const ids = targets()
      if (!d || ids.length === 0) return
      const copies: string[] = []
      const copy = (layer: Layer) => {
        const made = duplicateLayer(loneNote(layer, d.layers.filter((l) => ids.includes(l.id))))
        copies.push(made.id)
        return made
      }
      const bytes = d.layers.reduce((sum, l) => (ids.includes(l.id) ? sum + layerBytes(l) : sum), 0)
      editor.change(ids.length > 1 ? t('Duplicate') : t('Duplicate layer'), (doc) => duplicateLayers(doc, ids, copy, (g) => ({ ...g, id: createId('group'), name: t('{name} copy', { name: g.name }) })), { bytes })
      if (copies.length > 1) pickMany(copies)
    },
    linkedCopy: () => {
      settle()
      const d = current()
      const ids = targets().filter((id) => {
        const layer = d?.layers.find((l) => l.id === id)
        return layer && canLink(layer)
      })
      if (!d || ids.length === 0) return problem(t('Only shapes and words can change together. Photos and drawings are copied with Duplicate.'))
      const copiesOf = new Map<string, string[]>()
      const copy = (layer: Layer) => {
        const made = duplicateLayer(layer)
        copiesOf.set(layer.id, [made.id])
        return made
      }
      editor.change(t('Linked copy'), (doc) => linkCopies(duplicateLayers(doc, ids, copy, (g) => ({ ...g, id: createId('group'), name: t('{name} copy', { name: g.name }) })), copiesOf))
      const copies = [...copiesOf.values()].flat()
      if (copies.length > 1) pickMany(copies)
      inform(t('Change the color, shape or words of one, and the other changes too.'))
    },
    unlinkCopies: () => {
      settle()
      editor.change(t('Stop changing together'), (doc) => unlink(doc, targets()))
    },
    remove: (only?: string[]) => {
      settle()
      const d = current()
      const ids = only ?? targets()
      if (!d || ids.length === 0) return
      const bytes = d.layers.reduce((sum, l) => (ids.includes(l.id) ? sum + layerBytes(l) : sum), 0)
      editor.change(ids.length > 1 ? t('Delete') : t('Delete layer'), (doc) => removeLayers(doc, ids), { bytes })
    },
    move: (direction: 1 | -1) => {
      settle()
      const ids = targets()
      editor.change(direction > 0 ? t('Bring forward') : t('Send backward'), (d) => moveLayersBy(d, ids, direction))
    },
    // Dragged in the Layers list and dropped above or below other layers.
    dragTo: (ids: string[], targetIds: string[], side: 'above' | 'below') => {
      settle()
      editor.change(t('Change the layer order'), (d) => moveLayersNextTo(d, ids, targetIds, side))
    },
    // Joins the picked layers, or the selected one and the layer below it, into one picture layer.
    join: () => {
      settle()
      const d = current()
      if (!d) return
      const ids = layersToJoin(d, targets())
      if (!Array.isArray(ids)) {
        inform(ids.reason)
        return
      }
      const joined = d.layers.filter((l) => ids.includes(l.id))
      // A whole group joined is named after the group; otherwise after the top layer.
      const group = joined[0].group
      const wholeGroup = group && joined.every((l) => l.group?.id === group.id) && d.layers.filter((l) => l.group?.id === group.id).length === joined.length
      const name = wholeGroup ? group.name : joined[joined.length - 1].name
      const bytes = joined.reduce((sum, l) => sum + layerBytes(l), 0)
      editor.change(t('Join into one layer'), (doc) => mergeLayers(doc, ids, name) ?? doc, { bytes })
      setPicked(null)
    },
    toEnd: (end: 'front' | 'back') => {
      settle()
      const ids = targets()
      editor.change(end === 'front' ? t('Bring to front') : t('Send to back'), (d) => moveLayersTo(d, ids, end))
    },
    // Picks the page, so the Color panel colors it.
    pickPage: () => {
      settle()
      pickOne('')
      setTool('move')
    },
    seeThrough: (seeThrough: boolean) =>
      editor.change(seeThrough ? t('See-through page') : t('Page color'), (d) => ({ ...d, background: seeThrough ? null : '#ffffff', pageGradient: null })),
    rename: (layerId: string, name: string) => editor.change(t('Rename layer'), (d) => updateLayer(d, layerId, { name })),
    // Changes the opacity of everything picked together with the layer.
    opacity: (layerId: string, opacity: number) => {
      const ids = picked?.includes(layerId) ? picked : [layerId]
      editor.change(t('Change how solid'), (d) => ids.reduce((doc, id) => updateLayer(doc, id, { opacity }), d), { mergeKey: `opacity:${ids.join()}` })
    },
    toggleVisibility: (layerId: string) => {
      settle()
      const layer = current()?.layers.find((l) => l.id === layerId)
      if (layer) editor.change(layer.visible ? t('Hide layer') : t('Show layer'), (d) => updateLayer(d, layerId, { visible: !layer.visible }))
    },
    toggleLock: (layerId: string) => {
      const layer = current()?.layers.find((l) => l.id === layerId)
      if (layer) editor.change(layer.locked ? t('Unlock layer') : t('Lock layer'), (d) => updateLayer(d, layerId, { locked: !layer.locked }))
    },
    editAdjust: (layerId: string) => {
      settle()
      editor.select(layerId)
      setTool('adjust')
    },
    editFade: (layerId: string) => {
      settle()
      editor.select(layerId)
      setTool('fade')
    },
    // Things kept together: picked, hidden and named as one.
    pickGroup: (groupId: string) => {
      settle()
      const d = current()
      if (!d) return
      if (tool !== 'move') setTool('move')
      pickMany(d.layers.filter((l) => l.group?.id === groupId).map((l) => l.id))
    },
    toggleGroupVisibility: (groupId: string) => {
      settle()
      const members = current()?.layers.filter((l) => l.group?.id === groupId) ?? []
      const visible = !members.some((l) => l.visible)
      editor.change(visible ? t('Show layer') : t('Hide layer'), (d) => members.reduce((doc, l) => updateLayer(doc, l.id, { visible }), d))
    },
    renameGroup: (groupId: string, name: string) =>
      editor.change(t('Rename layer'), (d) => ({ ...d, layers: d.layers.map((l) => (l.group?.id === groupId ? { ...l, group: { ...l.group, name } } : l)) })),
  }

  const pasteHint = t('Press {keys} to paste it as a new layer.', { keys: shortcut('mod', 'V') })

  type ExtraCommands = {
    nudge: (dx: number, dy: number) => void
    pasteIncoming: (incoming: Incoming) => void
    openFile: (file: File) => void
    deleteObject: () => void
    // Delete with the Pen: the last point drawn, the picked point, or else the picked shape.
    penDelete: () => void
    hasSelection: () => boolean
    // True while text is being typed, even if the typing box isn't focused (say, after picking a font).
    isTyping: () => boolean
    markWords: (mark: 'bold' | 'italic' | 'underline') => void
    // Enter and Esc while resizing or cropping.
    applyPending: () => boolean
    cancelPending: () => boolean
  }

  // On a narrow screen the panels are put away, so a choice made in one of them opens them.
  const openSettings = () => {
    if (!wide) setOpenPanel('settings')
  }

  const commands: AppCommands & ExtraCommands = {
    newDesign: () => {
      settle()
      // The dialog opens right away; its suggested name is corrected once the kept designs are read.
      setNewDesignName(nextNumberedName(t('My design'), [], designCount))
      setDialog('new')
      void savedNames().then((names) => setNewDesignName(nextNumberedName(t('My design'), names, designCount)))
    },
    saveAsLayout: () => void saveAsMyLayout(),
    readyLayouts: () => {
      settle()
      setLayoutsKind('all')
      setLayoutsStart(undefined)
      setDialog('layouts')
    },
    open: () => pickFile('open'),
    addPhoto: () => {
      if (current()) pickFile('place')
    },
    addText: (kind) => {
      if (current()) addText(kind)
    },
    addChart: () => openMade('chart'),
    addCalendar: () => {
      settle()
      if (current()) {
        setMadePicked(null)
        setDialog('calendar')
      }
    },
    addCode: (kind: CodeKind) => openMade(kind),
    changeMade: () => openMade('picked'),
    signs: () => {
      if (!current()) return
      if (!textEditRef.current && !pickedText) setTool('text')
      setSignsOpen(true)
      openSettings()
    },
    writeInside: () => writeInside(),
    addNote: addNoteHere,
    fixRedEyes: () => {
      setHealMode('eyes')
      setTool('heal')
    },
    addTable: () => {
      if (current()) addTable()
    },
    colorPage: () => {
      if (!current()) return
      layers.pickPage()
      openSettings()
    },
    print: () => {
      settle()
      const d = current()
      if (!d) return
      printDesign(d).catch((e) => problem(errorMessage(e)))
    },
    addScenes: () => {
      settle()
      if (current()) pickFile('scenes')
    },
    videoStudio: () => {
      settle()
      setVideoMode(!videoMode)
      if (!videoMode) setTool('move')
    },
    downloadVideo: () => {
      settle()
      if (!videoMode) setVideoMode(true)
      setPlayer({ from: 0, download: true })
    },
    readyShapes: () => {
      if (!current()) return
      setTool('shape')
      setReadyShapesAsked(true)
    },
    addObject: () => {
      settle()
      if (current()) setObjects(true)
    },
    addCharacter: () => {
      settle()
      if (!current()) return
      if (!videoMode) setVideoMode(true)
      setCharacters(true)
    },
    download: () => {
      settle()
      if (!current()) return
      setExportStart({ format: 'png' })
      setDialog('export')
    },
    downloadProject: () => {
      settle()
      if (!current()) return
      setExportStart({ format: 'project' })
      setDialog('export')
    },
    downloadPdf: () => {
      settle()
      if (!current()) return
      setExportStart({ format: 'pdf' })
      setDialog('export')
    },
    downloadSvg: () => {
      settle()
      if (!current()) return
      setExportStart({ format: 'svg' })
      setDialog('export')
    },
    downloadAs: (format) => {
      settle()
      if (!current()) return
      setExportStart({ format })
      setDialog('export')
    },
    downloadPicked: () => {
      settle()
      if (!current()) return
      setExportStart({ format: 'png', picked: true })
      setDialog('export')
    },
    sheets: (sheet) => {
      settle()
      if (!current()) return
      setExportStart({ format: 'pdf', sheet })
      setDialog('export')
    },
    copyAsPicture: () => void copyAsPicture(),
    fullScreen: () => {
      settle()
      if (current()) setDialog('show')
    },
    makeFromList: () => {
      settle()
      if (current()) setDialog('fromList')
    },
    fillWords: () => void openRefill(),
    pageIdeas: () => {
      settle()
      setDialog('pageIdeas')
    },
    changeManyPhotos: () => {
      settle()
      setDialog('batch')
    },
    addLink: () => {
      settle()
      const d = current()
      if (d && activeLayer(d)) setDialog('link')
    },
    renameDesign: () => {
      if (current()) setDialog('rename')
    },
    installApp: () => setDialog('install'),
    earlierVersions: () => setDialog('versions'),
    toggleGrid: () => setShowGrid(!showGrid),
    toggleRulers: () => setShowRulers(!showRulers),
    clearGuides: () => editor.change(t('Remove all guide lines'), (d) => withGuides(d, { x: [], y: [] })),
    close: () =>
      void leaveDesign(() => {
        editor.close()
        autosave.stop()
      }),
    // Undo waits until a stroke or a drag is finished, so it never takes away what is under the pointer.
    // While resizing or cropping, it first takes back the unapplied change.
    undo: () => {
      if (busyRef.current()) return
      // While drawing with the Pen, undo takes back the last point.
      if (tool === 'pen' && pen.removeLast()) return
      // While typing, undo takes back the last words or look first.
      if (stepTyping(stepBack)) return
      // Further back than the typing: what was typed becomes one step of the design, so redo still
      // brings the words back.
      const typed = textEditRef.current?.steps?.future.at(-1)
      if (typed) textEditRef.current = { ...textEditRef.current!, layer: typed.layer, cell: typed.cell }
      finishText()
      if (smart.preview) return smart.cancel()
      if (blurBackground.cancel()) return
      if (transformChanged) return cancelTransform()
      if (cropChanged) return setCropEdit(null)
      if (adjustChanged) return cancelAdjust()
      if (edgeChanged) return setEdgeEdit(null)
      if (straightenPhoto.pending) return straightenPhoto.cancel()
      if (cleanScan.pending) return cleanScan.cancel()
      if (corners.pending) return corners.cancel()
      if (repeat.pending) return repeat.cancel()
      if (steps.pending) return steps.cancel()
      if (collage.pending) return collage.cancel()
      if (trial) return trial.undo()
      editor.undo()
    },
    redo: () => {
      if (pen.drawing) return
      if (stepTyping(stepForward)) return
      if (busyRef.current() || smart.preview || blurBackground.controls || edgeChanged || transformChanged || cropChanged || adjustChanged || straightenPhoto.pending || cleanScan.pending || corners.pending || repeat.pending || steps.pending || collage.pending || trial) return
      finishText()
      editor.redo()
    },
    copy: () => {
      settle()
      const clip = takeCopy()
      if (!clip) return
      setClipboard(clip)
      inform(t('Copied. {hint}', { hint: pasteHint }))
    },
    cut: () => {
      settle()
      const d = current()
      // No area selected: the picked things themselves are copied and then taken off the design.
      const ids = targets()
      if (d && !d.selection && ids.length > 0) {
        const only = ids.length === 1 && activeLayer(d)
        if (only && only.locked) return problem(t('“{name}” is locked. Click its lock in the Layers panel to unlock it first.', { name: only.name }))
        const clip = takeCopy()
        if (!clip) return
        setClipboard(clip)
        editor.change(t('Cut'), (doc) => removeLayers(doc, ids), { bytes: d.layers.reduce((sum, l) => (ids.includes(l.id) ? sum + layerBytes(l) : sum), 0) })
        inform(t('Cut. {hint}', { hint: pasteHint }))
        return
      }
      if (!d?.selection) {
        problem(t('Select an area first, with the Select tool.'))
        return
      }
      const layer = paintableLayer(t('cut'))
      const area = editArea(d)
      const piece = layer && selectedPiece()
      if (!layer || !piece || !area) return
      setClipboard({ picture: piece })
      editor.paint(t('Cut'), layer.id, area, (ctx, l) => clearSelected(ctx, l, d))
      inform(t('Cut. {hint}', { hint: pasteHint }))
    },
    paste: () => {
      settle()
      if (clipboardIsOurs()) return pasteClip(getClipboard()!)
      // Something may have been copied in another program, which a Paste button has to ask for.
      void readSystemClipboard().then((incoming) => pasteIncoming(incoming ?? { files: [], text: '', html: '' }))
    },
    pasteIncoming: (incoming) => void pasteIncoming(incoming),
    openFile: (file) => void openFile(file),
    selectAll: () => {
      settle()
      const d = current()
      if (!d) return
      // With Arrange, everything on the design is picked, like the box you drag around things.
      const things = d.layers.filter((l) => l.visible && !l.locked).map((l) => l.id)
      if (tool === 'move' && things.length > 0) {
        if (d.selection) setSelection(t('Let go'), () => null)
        pickMany(things)
        return
      }
      setSelection(t('Select all'), (doc) => selectAll(doc.width, doc.height))
    },
    deselect: () => {
      settle()
      if (current()?.selection) setSelection(t('Let go'), () => null)
    },
    invert: () => {
      settle()
      if (current()) setSelection(t('Select everything else'), (d) => invertSelection(d.selection, d.width, d.height))
    },
    selectMainThing: () => {
      settle()
      selectMainThing()
    },
    selectSky: () => {
      settle()
      selectSky()
    },
    selectLayerShape: () => {
      settle()
      selectLayerShape()
    },
    fill: () => {
      settle()
      const d = current()
      const area = d && editArea(d)
      if (!d || !area) return
      // On a drawing or photo, it fills there; otherwise on a new drawing.
      const layer = drawingTarget()
      if (layer) editor.paint(t('Fill with color'), layer.id, area, (ctx, l) => fillSelected(ctx, l, d, color))
      else paintNewDrawing(t('Fill with color'), (ctx, l) => fillSelected(ctx, l, d, color))
      rememberColor(color)
    },
    deleteArea: () => {
      settle()
      const d = current()
      if (!d?.selection) {
        problem(t('Select an area first, with the Select tool. To remove a whole layer, use Delete layer.'))
        return
      }
      const layer = paintableLayer(t('delete'))
      const area = editArea(d)
      if (layer && area) editor.paint(t('Delete selected area'), layer.id, area, (ctx, l) => clearSelected(ctx, l, d))
    },
    copyLook: () => {
      settle()
      const d = current()
      const layer = d && activeLayer(d)
      if (!layer) return
      lookRef.current = lookOf(layer)
      inform(t('Look copied. Pick other things, then press {keys} (or Menu › Edit › Paste the look).', { keys: shortcut('mod', 'alt', 'V') }))
    },
    pasteLook: () => {
      settle()
      const d = current()
      const look = lookRef.current
      const ids = targets()
      if (!d || !look || ids.length === 0) return
      editor.change(t('Paste the look'), (doc) => ({ ...doc, layers: doc.layers.map((l) => (ids.includes(l.id) ? withLook(l, look) : l)) }))
    },
    pasteLookBlocked: () => (lookRef.current ? null : t('Copy a look first: pick something and press Copy the look.')),
    photoIdeas: () => {
      if (!settle()) return
      const layer = current() && activeLayer(current()!)
      if (hasOwnPixels(layer) && layer.visible && !isBlank(layer.canvas)) {
        setIdeasFor(layer.id)
        setDialog('ideas')
      } else pickFile('ideas')
    },
    cropPhoto: () => {
      settle()
      setCropEdit(null)
      setTool('crop')
      setCropPhotoOnly(true)
    },
    roundPhotos: (round: number | 'circle') => {
      const d = current()
      const photos = d?.layers.filter((l) => targets().includes(l.id) && canCropPhoto(l)).map((l) => l.id) ?? []
      if (!photos.length) return problem(t('Pick a photo first: click it on your design.'))
      settle()
      if (tool !== 'move') setTool('move')
      roundPhotos(photos, round)
    },
    swapPhoto: () => {
      settle()
      const d = current()
      const layer = d && activeLayer(d)
      if (layer && canSwapPhoto(layer)) pickFile({ swap: layer.id })
    },
    fillPage: () => {
      settle()
      const d = current()
      const layer = d && activeLayer(d)
      const box = layer?.kind === 'raster' ? arrangeBox(layer) : null
      if (!d || !layer || !box) return
      editor.change(t('Fill the page'), (doc) => {
        const next = replaceLayer(doc, { ...placeInBox(layer, fillPageBox(box, doc)), locked: true })
        return moveLayersTo(next, [layer.id], 'back')
      }, { bytes: layerBytes(layer) })
      inform(t('It is the background now, and locked so it stays put. Unlock it to move it.'))
    },
    toNewLayer: () => {
      settle()
      const d = current()
      const layer = d && activeLayer(d)
      const piece = selectedPiece()
      // With no part selected, Ctrl+J copies the whole picked thing (as other programs do).
      if (layer && !d.selection) return layers.duplicate()
      if (!layer || !piece) return
      editor.change(
        t('Copy to new layer'),
        (doc) => ({ ...insertLayerAboveActive(doc, layerFromCanvas(t('{name} copy', { name: layer.name }), piece.canvas, piece.x, piece.y)), selection: null }),
        { bytes: canvasBytes(piece.canvas) },
      )
    },
    center: () => {
      settle()
      if (lockedAmongMany(current())) return
      const many = manyIn(current())
      if (many) {
        const before = current()
        editor.change(t('Center on design'), (doc) => keepInSight(doc, centerTogether(doc, many), many))
        if (before && broughtForward(before, many)) return
        if (current() === before) inform(t('They are already in the middle.'))
        return
      }
      const layer = usableLayer(t('center it'))
      const d = current()
      if (!d || !layer) return
      const box = arrangeBox(layer)
      const bounds = d.selection ? selectionInfo(d.selection, d.width, d.height).bounds : box && polygonBounds(boxCorners(box))
      if (!bounds) {
        problem(t('“{name}” is empty, so there is nothing to center.', { name: layer.name }))
        return
      }
      const dx = Math.round((d.width - bounds.width) / 2 - bounds.x)
      const dy = Math.round((d.height - bounds.height) / 2 - bounds.y)
      if (dx === 0 && dy === 0) inform(t('It is already in the middle.'))
      else if (d.selection || layer.locked) moveBy(dx, dy)
      else {
        editor.change(t('Center on design'), (doc) => keepInSight(doc, startMove(doc)?.commit(doc, dx, dy) ?? doc, [layer.id]))
        broughtForward(d, [layer.id])
      }
    },
    nudge: (dx, dy) => {
      const many = manyIn(current())
      if (lockedAmongMany(current())) return
      if (many) editor.change(t('Move'), (d) => moveTogether(d, many, dx, dy), { mergeKey: 'nudge' })
      else moveBy(dx, dy, 'nudge')
    },
    hasSelection: () => !!current()?.selection,
    penDelete: () => {
      if (pen.removeLast() || pen.deletePoint()) return
      commands.deleteObject()
    },
    isTyping: () => textEditRef.current !== null,
    markWords,
    deleteObject: () => {
      if (lockedAmongMany(current())) return
      if (manyIn(current())) return layers.remove()
      const layer = usableLayer(t('delete it'))
      if (!layer) return
      if (layer.locked) {
        problem(t('“{name}” is locked. Click its lock in the Layers panel to unlock it first.', { name: layer.name }))
        return
      }
      layers.remove()
    },
    applyPending: () => {
      if (smart.preview) return smart.apply(), true
      if (tool === 'pen' && pen.finish()) return true
      if (transformChanged) return applyTransform(), true
      if (repeat.pending) return applyRepeat(), true
      if (pickedText && tool === 'move' && !doc?.selection && !picked) return editText(pickedText.id, 'all'), true
      if (tool === 'crop' && cropChanged) return finishCrop(), true
      if (adjustChanged) return applyAdjust(), true
      if (blurBackground.apply()) return true
      if (straightenPhoto.pending) return straightenPhoto.apply(), true
      if (cleanScan.pending) return cleanScan.apply(), true
      if (corners.pending) return corners.apply(), true
      if (steps.pending) return applySteps(), true
      if (collage.pending) return applyCollage(), true
      if (trial) return applyTrial(), true
      if (edgeShown) return applyEdge(), true
      return false
    },
    cancelPending: () => {
      if (textEditRef.current) return finishText(), true
      if (smart.preview) return smart.cancel(), true
      if (tool === 'pen' && pen.finish()) return true
      if (transformChanged) return cancelTransform(), true
      if (photoMoving) return setPhotoMoving(false), true
      if (repeat.pending) return repeat.cancel(), true
      if (steps.pending) return steps.cancel(), true
      if (collage.pending) return collage.cancel(), true
      if (trial) return trial.cancel(), true
      if (picked) return pickOne(''), true
      if (tool === 'crop' && cropChanged) return setCropEdit(null), true
      if (adjustChanged) return cancelAdjust(), true
      if (blurBackground.cancel()) return true
      if (straightenPhoto.pending) return straightenPhoto.cancel(), true
      if (cleanScan.pending) return cleanScan.cancel(), true
      if (corners.pending) return corners.cancel(), true
      if (edgeShown) return setEdgeEdit(null), true
      return false
    },
    fillPages: goOnOverPages,
    pageLayout: () => {
      settle()
      if (current()) setDialog('layout')
    },
    resizeDesign: () => {
      settle()
      if (current()) setDialog('resize')
    },
    otherSizes: () => {
      settle()
      if (current()) setDialog('sizes')
    },
    cropToSelection: () => {
      const d = current()
      const bounds = d?.selection && selectionInfo(d.selection, d.width, d.height).bounds
      if (!bounds) {
        problem(t('Select an area first, with the Select tool.'))
        return
      }
      settle()
      editor.change(t('Crop to selection'), (doc) => changeEveryPage({ ...doc, selection: null }, (page) => cropDocument(page, bounds)))
      setViewport((v) => ({ ...v, panX: v.panX + bounds.x * v.zoom, panY: v.panY + bounds.y * v.zoom }))
    },
    rotateDesign: (direction) => changeWholeDesign(direction > 0 ? t('Turn design right') : t('Turn design left'), (d) => rotateDocument(d, direction)),
    flipDesign: (axis) =>
      changeWholeDesign(axis === 'horizontal' ? t('Flip design left to right') : t('Flip design upside down'), (d) => flipDocument(d, axis), true),
    addPage: () => {
      settle()
      editor.change(t('Add page'), (d) => addPage(d))
      // Like a new design, the empty page starts on Arrange with its first steps showing.
      setTool('move')
    },
    // Facing pages side by side, like an open book (pro: Spreads), or one page at a time. Turning it
    // on fits both pages in view.
    spreads: () => {
      settle()
      const d = current()
      if (!d) return
      const on = !d.spreads
      editor.change(on ? t('See pages side by side') : t('See one page at a time'), (doc) => {
        const next = { ...doc }
        if (on) next.spreads = true
        else delete next.spreads
        return next
      })
      fitPages(on ? { ...d, spreads: true } : d, on)
    },
    pagesFromFile: () => pickFile('pages'),
    copyPage: () => {
      settle()
      const d = current()
      if (!d) return
      editor.change(t('Copy page'), (doc) => copyScene(doc), { bytes: documentBytes(d) })
    },
    everyPage: () => {
      settle()
      const d = current()
      const active = d && activeLayer(d)
      if (!d || !active) return
      const on = !active.everyPage
      editor.change(on ? t('Show on every page') : t('Only on this page'), (doc) => setOnEveryPage(doc, targets(), on))
      inform(on ? t('It’s on every page now. Change it on any page and it changes on all of them.') : t('It’s on this page only now.'))
    },
    pageNumbers: () => {
      settle()
      const d = current()
      if (!d) return
      const there = d.layers.find((l) => l.kind === 'text' && l.pageNumber)
      if (there) {
        // Already there: it's picked, with how it counts beside the design.
        setTool('move')
        pickOne(there.id)
        openSettings()
        return
      }
      const style: TextStyle = { ...newTextStyle(d), size: textSizeFor(d.width, d.height, 0.03), align: 'center' }
      const margin = d.layout?.margin ?? 0
      const y = margin > style.size * 2 ? d.height - margin / 2 : d.height - style.size * 1.5
      const fitted = fitText(textObject(style, newTextBox({ x: d.width / 2, y }, style), '1', false))
      const layer: TextLayer = { ...fitted, name: t('Page number'), pageNumber: true, everyPage: createId('every'), box: { ...fitted.box, cx: d.width / 2, cy: y } }
      editor.change(t('Add page numbers'), (doc) => ({ ...insertLayerAboveActive(doc, layer), selection: null }))
      setTool('move')
      inform(t('Page numbers are on every page. Move one or change its look, and all of them follow.'))
    },
    movePageTo: (from, to) => {
      settle()
      editor.change(t('Move page'), (d) => movePageTo(d, from, to))
    },
    deletePage: () => {
      settle()
      editor.change(t('Delete page'), (d) => removePage(d))
    },
    contentsList: () => {
      settle()
      const d = current()
      if (!d) return
      const headings = headingsOf(d)
      if (headings.length === 0) {
        problem(t('No headings found yet. Make the titles of your pages bigger than the other words, then try again.'))
        return
      }
      const text = contentsText(headings, numberingOf(d))
      if (findContents(d)) {
        editor.change(t('Update the contents list'), (doc) => updateContents(doc, (l) => fitText({ ...l, text, spans: undefined })))
        inform(t('The contents list is up to date.'))
        return
      }
      const style: TextStyle = { ...newTextStyle(d, 'body'), align: 'auto' }
      const width = Math.round(d.width * 0.6)
      const box = { cx: d.width / 2, cy: d.height / 2, width, height: style.size * style.lineHeight, rotation: 0 }
      const fitted = fitText(textObject(style, box, text, true))
      const layer: TextLayer = { ...fitted, name: t('Contents list'), contents: true, box: { ...fitted.box, cx: d.width / 2, cy: d.height / 2 } }
      editor.change(t('Add a contents list'), (doc) => ({ ...insertLayerAboveActive(doc, layer), selection: null }))
      setTool('move')
      inform(t('Here is the list of your headings and their pages. Add or change pages, then make it again to bring it up to date.'))
    },
    movePage: (direction) => {
      settle()
      editor.change(t('Move page'), (d) => movePage(d, direction))
    },
    goToPage: (direction) => {
      const d = current()
      if (d) turnTo(pageIndex(d) + direction)
    },
    layerAdd: layers.add,
    layerDuplicate: layers.duplicate,
    linkedCopy: layers.linkedCopy,
    unlinkCopies: layers.unlinkCopies,
    layerUp: () => layers.move(1),
    layerDown: () => layers.move(-1),
    layerToFront: () => layers.toEnd('front'),
    layerToBack: () => layers.toEnd('back'),
    layerJoin: layers.join,
    layerToggle: () => activeNow && layers.toggleVisibility(activeNow.id),
    layerDelete: () => layers.remove(),
    keepTogether: organize.keepTogether,
    wordsAlongShape,
    takeApart: organize.takeApart,
    tidyUp: organize.tidyUp,
    lineUp: organize.lineUp,
    spreadOut: organize.spreadOut,
    matchSize: organize.matchSize,
    pickLike: organize.pickLike,
    lock: organize.lock,
    unlockAll: organize.unlockAll,
    // Beside the design on a wide screen; a narrow screen has no column, so its panels open instead.
    choosePanels: () => (wide ? window.dispatchEvent(new Event(OPEN_YOUR_PANELS)) : setOpenPanel('settings')),
    zoomIn: () => doc && zoomBy(1),
    zoomOut: () => doc && zoomBy(-1),
    fit: () => doc && setViewport(fitted(doc)),
    actualSize: () => doc && setViewport(centeredViewport(doc.width, doc.height, workspace.width, workspace.height, 1)),
    search: () => setDialog('search'),
    help: () => setDialog('help'),
    lessons: () => setDialog('lessons'),
    lesson: (id) => {
      const found = LESSONS.find((one) => one.id === id)
      if (found) void startLesson(found)
    },
    biggerBrush: () => changeBrushSize(1),
    smallerBrush: () => changeBrushSize(-1),
    setTool,
    showLook: (lookId) => {
      const look = LOOKS.find((l) => l.id === lookId)
      if (!current() || !look) return
      setTool('adjust')
      setAdjustments(look.settings)
    },
    showAdjustPart: (part) => {
      if (!current()) return
      setTool('adjust')
      setAdjustFocus({ part, at: Date.now() })
      openSettings()
    },
    showEffects: () => {
      finishText()
      if (!current()) return
      if (tool !== 'move' && tool !== 'shape' && tool !== 'text') setTool('move')
      setEffectsOpen(true)
      openSettings()
      // Below the other panels it can be out of sight.
      requestAnimationFrame(() => document.querySelector('[data-tour="effects"]')?.scrollIntoView({ block: 'start' }))
    },
    removeBackground: () => {
      const layer = current() && activeLayer(current()!)
      if (hasOwnPixels(layer)) void removeBackground(layer.id)
    },
    matchPhotoColors: smart.matchDesign,
    tidyPage: smart.tidyPage,
    makeReadable: smart.makeReadable,
    blurBackground: () => {
      const layer = current() && activeLayer(current()!)
      if (layer?.kind !== 'raster') return
      setTool('move')
      void blurBackground.start(layer.id)
    },
    turnIntoShapes: () => traceShapes.open(current()?.activeLayerId ?? ''),
    straighten: () => {
      if (!settle()) return
      const layer = current() && activeLayer(current()!)
      if (layer) void straightenPhoto.start(layer.id)
    },
    cleanScan: () => {
      if (!settle()) return
      const layer = current() && activeLayer(current()!)
      if (layer) cleanScan.start(layer.id)
    },
    moveCorners: () => {
      if (!settle()) return
      const layer = current() && activeLayer(current()!)
      if (layer) corners.start(layer.id)
    },
    textWrap: () => {
      const d = current()
      const layer = d && activeLayer(d)
      if (!d || !canWrapText(layer)) return
      setTool('move')
      if (!layer?.textWrap) textWrapControls(d, layer!).onMode('shape')
    },
    upscale: () => {
      const layer = current() && activeLayer(current()!)
      if (hasOwnPixels(layer)) setPictureHelper({ kind: 'upscale', layerId: layer.id })
    },
    wordsIntoShapes: () => void wordsIntoShapes(),
    makeBrush: () => makeBrush(),
    collage: makeCollage,
    buildShape: () => {
      settle()
      const d = current()
      const ids = targets()
      const reason = d && combineProblem(d, ids)
      if (reason) return problem(reason)
      if (tool !== 'move') setTool('move')
      buildShape.start(ids)
    },
    logoTool: (what) => startLogo(what),
    logoFiles: () => saveLogo(),
    stepsBetween: () => {
      settle()
      const ids = targets()
      if (tool !== 'move') setTool('move')
      steps.start(ids)
    },
    makeCopies: () => {
      settle()
      const ids = targets()
      if (tool !== 'move') setTool('move')
      repeat.start(ids)
    },
    findAndChange: () => {
      settle()
      if (current()) setDialog('find')
    },
    findWords: () => {
      const layer = current() && activeLayer(current()!)
      if (hasOwnPixels(layer)) setPictureHelper({ kind: 'words', layerId: layer.id })
    },
  }

  const typingLabel = textEdit?.cell ? t('Edit table') : t('Edit text')
  // Undo first takes back what is being tried out and not kept yet; until then there is nothing to redo.
  const pendingLabel = pen.drawing ? t('Draw curve')
    : smart.preview ? smart.preview.label
    : blurBackground.controls ? t('Blur the background')
    : transformChanged ? t('Resize changes')
    : cropChanged ? t('Crop frame')
    : adjustChanged ? t('Adjustments')
    : edgeChanged ? t('Change selection edge')
    : straightenPhoto.pending ? t('Straighten')
    : cleanScan.pending ? t('Clean up a scan')
    : corners.pending ? t('Move the corners')
    : repeat.pending ? t('Make copies')
    : steps.pending ? t('Steps between')
    : collage.pending ? t('Photo collage')
    : trial ? trial.label
    : null
  const undoLabel = pendingLabel ?? (textEdit?.steps?.past.length ? typingLabel : editor.undoLabel)
  const redoLabel = pendingLabel ? null : textEdit?.steps?.future.length ? typingLabel : editor.redoLabel
  const actions = buildActions(
    {
      doc,
      undoLabel,
      redoLabel,
      view: { grid: showGrid, rulers: showRulers },
      organize: { keepTogether: keepTogetherBlocker(doc), alongShape: alongPair(doc) ? null : t('Pick one text and one shape together first: click one, then hold Shift and click the other.'), takeApart: pickedGroups(doc).length === 0 ? t('Pick something kept together first.') : null, picked },
    },
    commands,
  )

  // The quick bar shows next to what is picked with Arrange, unless something else is going on.
  const quickPicked = doc && tool === 'move' && !doc.selection && !pressing && !textEdit && !transformEdit && !cropEdit && !contextMenu && !collage.pending && !trial ? (manyIn(doc) ?? (activeLayer(doc) ? [doc.activeLayerId] : [])) : []
  const quickFrame = quickPicked.length && doc ? frameOf(doc.layers.filter((l) => quickPicked.includes(l.id) && l.visible)) : null
  // Around the frame that is drawn, so the bar never covers the handles of something tiny.
  const quickBounds = quickFrame ? polygonBounds(boxCorners(frameAround(quickFrame, viewport.zoom))) : null
  const quickAround = quickBounds
    ? { x: quickBounds.x * viewport.zoom + viewport.panX, y: quickBounds.y * viewport.zoom + viewport.panY, width: quickBounds.width * viewport.zoom, height: quickBounds.height * viewport.zoom }
    : null

  // The round handle is over the thing's own top, wherever that points; several things turn by their frame.
  const quickLayer = quickPicked.length === 1 ? doc?.layers.find((l) => l.id === quickPicked[0]) : undefined
  const quickBox = (quickLayer && arrangeBox(quickLayer)) || quickFrame
  const quickKnob = quickBox && rotationKnob(frameAround(quickBox, viewport.zoom), viewport.zoom)

  // The right-click menu: the everyday things to do with what was clicked, in short sections.
  // What people come to do, for the search box. Choosing one gets the right tool or window ready and
  // leaves the steps on the screen, to follow at their own pace.
  function goalActions(): Action[] {
    return GOALS.map((goal) => {
      const action = goal.action ? actions.find((a) => a.id === goal.action) : undefined
      const how = goalHow(goal)
      return {
        id: `goal-${goal.id}`,
        goal: true,
        leadsTo: goal.action,
        group: 'Tools',
        title: t(goal.goal),
        description: how,
        keywords: [...goal.keywords, goal.pro],
        needsDocument: action ? action.needsDocument : true,
        run: () => {
          if (goal.tool) setTool(goal.tool)
          else if (action && actionBlocker(action, !!doc) === null) {
            action.run()
            // A window that opens says what to do itself, and would cover the steps.
            if (action.title.endsWith('…')) return
          }
          setNotice({ message: how, tone: 'info', stays: true })
        },
      }
    })
  }
  const actionsById = (ids: string[]) => ids.map((id) => actions.find((a) => a.id === id)).filter((a): a is Action => !!a)
  // Choices that only fit some things (a photo, several things) are left out when they don't fit.
  const fitting = (ids: string[]) => actionsById(ids).filter((a) => !a.disabledReason)
  const contextSections: Action[][] = contextMenu?.thing
    ? [
        actionsById(['cut', 'copy', 'paste', 'layer-duplicate', 'layer-delete']),
        actionsById(['layer-front', 'layer-up', 'layer-down', 'layer-back']),
        [...fitting(['change-chart', 'change-code', 'keep-together', 'take-apart']), ...actionsById(['layer-join', 'lock'])],
        // A photo has no color to go by, so there it's everything of its kind.
        fitting(canPickLike(activeNow, 'color') ? ['pick-same-color', 'pick-same-font'] : ['pick-same-kind']),
        [...actionsById(['effects', 'add-link']), ...fitting(['crop-photo', 'swap-photo', 'fill-page', 'remove-background', 'select-shape', 'download-picked'])],
      ]
    : [[...actionsById(['paste', 'select-all']), ...fitting(['unlock-all'])], actionsById(['color-page', 'add-photo', 'add-table', 'add-chart', 'add-qr']), actionsById(['copy-picture', 'fit', 'full-screen'])]

  // Right-click on the design: picks what's under the pointer (with Arrange), or opens the page's menu.
  function openDesignMenu(event: ReactMouseEvent<HTMLElement>) {
    const d = current()
    const main = workspaceRef.current
    // Typing keeps the browser's own menu (spelling, paste); a crop or resize in progress keeps its own handles.
    if (!d || !main || (event.target as HTMLElement).closest('input, textarea, [contenteditable]') || crop || transform) return
    event.preventDefault()
    const rect = main.getBoundingClientRect()
    const point = { x: (event.clientX - rect.left - main.clientLeft - viewport.panX) / viewport.zoom, y: (event.clientY - rect.top - main.clientTop - viewport.panY) / viewport.zoom }
    // Something locked is picked too when nothing else is there, as with a click, so it can be unlocked.
    const hit = layerAt(d, point, 3 / viewport.zoom) ?? [...d.layers].reverse().find((l) => l.visible && l.locked && hitsLayer(l, point)) ?? null
    if (hit) {
      if (tool !== 'move') setTool('move')
      if (!targets().includes(hit.id)) {
        settle()
        pickMany(pickedWith(d, hit.id))
      }
    }
    setContextMenu({ x: event.clientX, y: event.clientY, thing: !!hit })
  }

  // Right-click on a row of the Layers list: picks it, like a click, and opens its menu.
  function openRowMenu(row: { kind: 'layer' | 'group'; id: string } | { kind: 'page' }, x: number, y: number) {
    if (row.kind === 'page') layers.pickPage()
    else if (row.kind === 'group') {
      const members = current()?.layers.filter((l) => l.group?.id === row.id).map((l) => l.id) ?? []
      if (!members.every((id) => targets().includes(id))) layers.pickGroup(row.id)
    } else if (!targets().includes(row.id)) layers.select(row.id)
    setContextMenu({ x, y, thing: row.kind !== 'page' })
  }

  // Keyboard and paste handlers live in effects, so they read the latest commands through refs.
  // A layout effect updates them together with the screen, so a key pressed right after a drag
  // acts on what is shown, not on the step before.
  const commandsRef = useRef(commands)
  const stateRef = useRef({ hasDoc: !!doc, dialogOpen: dialog !== null || pictureHelper !== null || player !== null || characters || objects, tool })
  useLayoutEffect(() => {
    commandsRef.current = commands
    stateRef.current = { hasDoc: !!doc, dialogOpen: dialog !== null || pictureHelper !== null || player !== null || characters || objects, tool }
  })

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { hasDoc, tool: currentTool } = stateRef.current
      const dialogOpen = stateRef.current.dialogOpen || windowOpen()
      if (event.key === 'Alt') {
        setAltHeld(true)
        // Stops some browsers from jumping to their own menu bar when Alt is let go (but never
        // while typing, where Alt can switch keyboard languages or make letters).
        if (hasDoc && !dialogOpen && !isTypingTarget(event.target)) event.preventDefault()
      }
      const mod = event.ctrlKey || event.metaKey
      if (dialogOpen) {
        // A window that is open stays, and still nobody gets to save or print this program.
        if (mod && !event.altKey && hasDoc && (event.code === 'KeyS' || event.code === 'KeyP')) event.preventDefault()
        return
      }
      // Letters, arrows, Enter, Space and Delete in an open menu never change the design behind it.
      if (!mod && !event.altKey && event.key !== 'F1' && event.key !== 'Escape' && inMenu(event.target)) return
      if (isTypingTarget(event.target)) {
        // Bold, slanted and underlined words work while typing them too.
        if (!worksWhileTyping(event) && !(commandsRef.current.isTyping() && isMark(event))) return
        // What was typed in a box, like the design's name, is kept before it's saved or printed.
        if (event.target instanceof HTMLInputElement && (event.code === 'KeyS' || event.code === 'KeyP')) event.target.blur()
      }
      const c = commandsRef.current
      // event.code names the physical key, so shortcuts work with any keyboard language.
      const code = event.code
      const plain = !mod && !event.altKey

      // While text is typed, letters go into it (the typing box sees to it), wherever the keyboard is.
      if (c.isTyping() && isLetterKey(event)) return

      // While a design is open, Space is the temporary Hand. Without one, Space presses buttons as usual.
      if (code === 'Space' && !mod && hasDoc) {
        if (isFocusedTick(event.target)) return
        event.preventDefault()
        setSpaceHeld(true)
        return
      }
      // Enter and Esc finish or undo an unapplied resize or crop. Enter keeps the frame on screen, even
      // while it is still held.
      if (plain && event.key === 'Enter' && !isFocusedButton(event.target) && c.applyPending()) return event.preventDefault()
      // Until a stroke or a drag on the design is let go, no other key changes the design under it.
      if (busyRef.current()) return event.preventDefault()
      if (event.key === 'Escape' && c.cancelPending()) return event.preventDefault()

      // Keys that change objects never act on the text being typed, even when the typing box lost
      // focus to a panel.
      if (c.isTyping() && (code === 'Delete' || code === 'Backspace' || ARROWS[event.key])) return

      let action: (() => unknown) | undefined
      const mark = isMark(event)
      if (mod && code === 'KeyK') action = c.search
      else if (mark && hasDoc) action = () => c.markWords(mark)
      else if (plain && event.key === '/') action = c.search
      else if (event.key === 'F1' || (plain && event.key === '?')) action = c.help
      else if (mod && event.altKey && code === 'KeyN') action = c.newDesign
      else if (mod && event.shiftKey && code === 'KeyO' && hasDoc) action = c.addPhoto
      else if (mod && !event.shiftKey && code === 'KeyO') action = c.open
      // Always stop the browser's own "save page" window; it would save this program, not the design.
      else if (mod && code === 'KeyS') action = c.download
      else if (mod && code === 'KeyZ' && event.shiftKey) action = c.redo
      else if (mod && code === 'KeyZ') action = c.undo
      else if (mod && code === 'KeyY') action = c.redo
      else if (mod && code === 'KeyA' && hasDoc) action = c.selectAll
      else if (mod && code === 'KeyD' && hasDoc) action = c.deselect
      else if (mod && event.altKey && !event.shiftKey && code === 'KeyC' && hasDoc) action = c.copyLook
      else if (mod && event.altKey && !event.shiftKey && code === 'KeyV' && hasDoc) action = c.pasteLook
      else if (mod && !event.shiftKey && !event.altKey && code === 'KeyP' && hasDoc) action = c.print
      else if (mod && !event.shiftKey && !event.altKey && code === 'Quote' && hasDoc) action = c.toggleGrid
      else if (mod && !event.shiftKey && code === 'KeyC' && hasDoc) action = c.copy
      else if (mod && code === 'KeyX' && hasDoc) action = c.cut
      else if (mod && code === 'KeyJ' && hasDoc) action = c.toNewLayer
      else if (mod && !event.shiftKey && code === 'KeyE' && hasDoc) action = c.layerJoin
      else if (mod && !event.shiftKey && code === 'KeyF' && hasDoc) action = c.findAndChange
      else if (mod && code === 'KeyG' && hasDoc) action = event.shiftKey ? c.takeApart : c.keepTogether
      else if (event.altKey && !mod && code === 'Backspace' && hasDoc) action = c.fill
      else if (plain && (code === 'Delete' || code === 'Backspace') && hasDoc && currentTool === 'pen') action = c.penDelete
      else if (plain && (code === 'Delete' || code === 'Backspace') && c.hasSelection()) action = c.deleteArea
      else if (plain && (code === 'Delete' || code === 'Backspace') && hasDoc && currentTool === 'move') action = c.deleteObject
      else if (code === 'Escape' && c.hasSelection()) action = c.deselect
      // A slider or list that used the arrow keys itself doesn't also move what's picked.
      else if (!mod && !event.altKey && ARROWS[event.key] && hasDoc && currentTool === 'move' && !event.defaultPrevented) {
        const step = event.shiftKey ? 10 : 1
        const [dx, dy] = ARROWS[event.key]
        action = () => c.nudge(dx * step, dy * step)
      } else if (mod && (code === 'Equal' || code === 'NumpadAdd') && hasDoc) action = c.zoomIn
      else if (mod && (code === 'Minus' || code === 'NumpadSubtract') && hasDoc) action = c.zoomOut
      else if (mod && event.altKey && (code === 'Digit0' || code === 'Numpad0') && hasDoc) action = c.actualSize
      else if (mod && (code === 'Digit0' || code === 'Numpad0') && hasDoc) action = c.fit
      else if (mod && code === 'BracketRight' && hasDoc) action = event.shiftKey ? c.layerToFront : c.layerUp
      else if (mod && code === 'BracketLeft' && hasDoc) action = event.shiftKey ? c.layerToBack : c.layerDown
      else if (plain && code === 'PageDown' && hasDoc) action = () => c.goToPage(1)
      else if (plain && code === 'PageUp' && hasDoc) action = () => c.goToPage(-1)
      else if (plain && code === 'BracketRight') action = c.biggerBrush
      else if (plain && code === 'BracketLeft') action = c.smallerBrush
      else if (plain && !event.shiftKey) {
        const found = TOOLS.find((t) => `Key${t.key}` === code)
        if (found) action = () => c.setTool(found.id)
      }

      if (action) {
        event.preventDefault()
        closeContextMenu()
        action()
      }
    }
    const onKeyUp = (event: KeyboardEvent) => {
      const { hasDoc } = stateRef.current
      const dialogOpen = stateRef.current.dialogOpen || windowOpen()
      if (event.key === 'Alt') {
        setAltHeld(false)
        if (hasDoc && !dialogOpen) event.preventDefault()
      }
      if (event.code === 'Space') {
        setSpaceHeld(false)
        // Stop Space from also pressing whichever button has focus.
        if (hasDoc && !dialogOpen && !isTypingTarget(event.target) && !isFocusedTick(event.target) && !inMenu(event.target)) event.preventDefault()
      }
    }
    // Ctrl+V arrives as a paste event, which also carries what was copied in other programs.
    const onPaste = (event: ClipboardEvent) => {
      if (stateRef.current.dialogOpen || windowOpen() || isTypingTarget(event.target)) return
      event.preventDefault()
      const { clipboardData } = event
      commandsRef.current.pasteIncoming({
        files: Array.from(clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/') || /\.(heic|heif|tiff?|psd)$/i.test(f.name)),
        text: clipboardData?.getData('text/plain') ?? '',
        html: clipboardData?.getData('text/html') ?? '',
      })
    }
    const reset = () => {
      setSpaceHeld(false)
      setAltHeld(false)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('paste', onPaste)
    window.addEventListener('blur', reset)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('paste', onPaste)
      window.removeEventListener('blur', reset)
    }
  }, [closeContextMenu])

  // The installed app can open pictures and projects double-clicked on the computer.
  useEffect(() => {
    const queue = (window as { launchQueue?: LaunchQueue }).launchQueue
    queue?.setConsumer((params) => {
      const handle = params.files?.[0]
      if (handle && 'getFile' in handle) void handle.getFile().then((file) => commandsRef.current.openFile(file))
    })
  }, [])

  function handleDragOver(event: DragEvent) {
    if (!hasFiles(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    setDropActive(true)
  }

  function handleDragLeave(event: DragEvent) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropActive(false)
  }

  function handleDrop(event: DragEvent) {
    if (!hasFiles(event)) return
    event.preventDefault()
    setDropActive(false)
    const files = Array.from(event.dataTransfer.files)
    if (files.length > 0) void dropFiles(files, event.clientX, event.clientY)
  }

  function changeCropShape(shape: CropShape) {
    if (!doc || !crop) return
    if (crop.photo) {
      const { layer, start } = crop.photo
      const ratio = cropRatio(shape, { width: start.width, height: start.height })
      setCrop(ratio ? smartPhotoFrame(layer, ratio, crop.box) : crop.box, shape)
      return
    }
    const ratio = cropRatio(shape, doc)
    // The biggest frame of the new shape that fits inside the current one, over the main thing.
    setCrop(ratio ? smartCropFrame(doc, ratio, crop.box) : crop.box, shape)
  }

  // The selection bar's Add more and Take away: they switch to Select (with the same shape as
  // before) and make the next drags add or take away; pressing again goes back to a new selection.
  function changeSelectionBy(mode: 'add' | 'subtract') {
    if (tool !== 'select') {
      setTool('select')
      setSelectionMode(mode)
    } else {
      setSelectionMode(selectionMode === mode ? 'replace' : mode)
    }
  }

  const paintSettings =
    tool === 'eraser'
      ? eraser.settings
      : tool === 'heal'
        ? { ...brush.settings, size: healSize }
        : tool === 'push'
        ? { ...brush.settings, size: pushSettings.size }
        : tool === 'clone'
          ? { ...COPY_BRUSH, ...copyBrush }
          : tool === 'fade'
            ? { ...brush.settings, size: fadeBrush.size }
            : brush.settings
  const hintTool: ToolId = spaceHeld ? 'hand' : altHeld && tool === 'brush' ? 'picker' : tool
  const hintExtra =
    doc?.selection && (hintTool === 'brush' || hintTool === 'eraser' || hintTool === 'adjust')
      ? t('Only the selected area changes.')
      : doc?.selection && hintTool === 'move' && activeNow?.kind === 'raster' && fillGap
        ? t('Drag the selected part to move it. On a photo, AI fills the gap it leaves.')
        : doc?.selection && hintTool === 'move'
        ? t('The selected part moves.')
        : photoMoveOn
          ? activeNow?.kind === 'text'
            ? t('Drag on the text to slide its photo.')
            : t('Drag on the shape to slide its photo.')
          : undefined

  const box: BoxEditing | null =
    tool === 'move' && transform
      ? {
          kind: 'transform',
          value: transform.box,
          keepProportions,
          edges: true,
          onChange: setTransformBox,
          onRelease: (final) => applyTransform(final),
        }
      : tool === 'crop' && crop
        ? {
            kind: 'crop',
            value: crop.box,
            keepProportions: crop.shape !== 'free',
            edges: crop.shape === 'free',
            onChange: (next) => setCrop(crop.photo ? frameInside(crop.photo.layer.box, next, crop.shape !== 'free') : tidyCropBox(next), crop.shape),
          }
        : null

  const override: LayerOverride | null =
    (crop?.photo ? { layerId: crop.photo.layer.id, layer: crop.photo.layer } : null) ??
    straightenPhoto.override ??
    cleanScan.override ??
    corners.override ??
    (textEdit?.cell
      ? { layerId: textEdit.cell.table.id, layer: { ...textEdit.cell.table, hiddenCell: { row: textEdit.cell.row, column: textEdit.cell.column } } }
      : textEdit && !textEdit.isNew
      ? { layerId: textEdit.layer.id, layer: { ...textEdit.layer, visible: false } }
      : fontPreviewLayer
      ? { layerId: fontPreviewLayer.id, layer: fontPreviewLayer }
      : fadePreviewLayer
      ? { layerId: fadePreviewLayer.id, layer: fadePreviewLayer }
      : tool === 'move' && transform && transformChanged
      ? { layerId: transform.session.layerId, parts: transformParts(transform.session, transform.box) }
      : adjustPreview && !comparing
        ? adjustPreview
        : blurBackground.override)

  // One chart or code picked, and nothing else.
  const pickedMade = doc && picked && activeNow?.group?.made && doc.layers.every((l) => (l.group?.id === activeNow.group!.id) === picked.includes(l.id)) ? activeNow.group.made.from.kind : null

  // The Arrange bar: the selected part, or the selected object, or why nothing can be arranged.
  const arrangeBar = ((): ArrangeBarControls => {
    const base = {
      keepProportions,
      onKeepProportions: setKeepProportions,
      center: commands.center,
      forward: () => layers.move(1),
      backward: () => layers.move(-1),
      remove: commands.deleteObject,
      unlock: () => activeNow && layers.toggleLock(activeNow.id),
      flip: () => {},
      rotate90: () => {},
      keepTogether: organize.keepTogether,
      takeApart: organize.takeApart,
      changeMade: pickedMade ? { kind: pickedMade, run: commands.changeMade } : undefined,
      tidyUp: organize.tidyUp,
      lineUp: organize.lineUp,
      spreadOut: organize.spreadOut,
      matchSize: organize.matchSize,
      kept: false,
      locked: false,
      blocked: null,
      target: null,
      fillGap,
      onFillGap: setFillGap,
      ppi: doc ? documentPpi(doc) : DEFAULT_PPI,
      blurSession: blurBackground.controls,
      makeCopies: commands.makeCopies,
      stepsBetween: doc && picked && stepPair(doc, picked) ? commands.stepsBetween : undefined,
    }
    const degrees = (box: TransformBox) => Math.round((normalizeAngle(box.rotation) * 180) / Math.PI)
    // Its size and top-left corner before turning, as shown in the boxes.
    const readBox = (box: TransformBox) => ({ width: Math.abs(box.width), height: Math.abs(box.height), x: box.cx - Math.abs(box.width) / 2, y: box.cy - Math.abs(box.height) / 2 })
    const describeTyped = (change: BoxChange) => (change.angle !== undefined ? t('Turn') : change.width !== undefined || change.height !== undefined ? t('Resize') : t('Move'))
    // Only Arrange shows this bar, and finding a picture's edges means reading its pixels.
    if (tool !== 'move') return base
    if (!doc) return { ...base, blocked: t('Click anything on your design to pick it.') }
    if (!activeNow) return { ...base, blocked: t('The page is picked: choose its color in the Color panel. Click anything on your design to pick it.') }
    if (doc.selection) {
      if (!transform) {
        const blocked =
          activeNow.kind !== 'raster'
            ? activeNow.kind === 'text'
              ? t('Text moves as a whole. Press {keys} to clear the selection, then drag it.', { keys: shortcut('mod', 'D') })
              : t('Shapes move as a whole. Press {keys} to clear the selection, then drag it.', { keys: shortcut('mod', 'D') })
            : t('There is nothing in the selected area on “{name}”.', { name: activeNow.name })
        return { ...base, blocked }
      }
      const part = transform.box
      return {
        ...base,
        target: { kind: 'part', name: activeNow.name, ...readBox(part), angle: degrees(part), place: (change) => applyTransform(changeBox(part, change, keepProportions)) },
        flip: (axis) => applyTransform(flipBox(part, axis)),
        rotate90: (direction) => applyTransform(rotateBox90(part, direction)),
      }
    }
    const frame = picked && frameOf(doc.layers.filter((l) => picked.includes(l.id) && l.visible))
    if (picked && frame) {
      const groups = pickedGroups(doc)
      // Exactly one thing kept together is picked, so it's called by its name.
      const one = groups.length === 1 && thingCount(doc, picked) === 1
      const name = one ? (doc.layers.find((l) => l.group?.id === groups[0])?.group?.name ?? '') : t('{count} things', { count: thingCount(doc, picked) })
      const placeAll = (to: TransformBox, label: string) => placeMany(picked, frame, to, label)
      return {
        ...base,
        kept: groups.length > 0,
        target: { kind: one ? 'group' : 'many', name, ...readBox(frame), angle: 0, place: (change) => placeAll(changeBox(frame, change, keepProportions), describeTyped(change)) },
        flip: (axis) => placeAll(flipBox(frame, axis), axis === 'horizontal' ? t('Flip left to right') : t('Flip upside down')),
        rotate90: (direction) => placeAll(rotateBox90(frame, direction), direction > 0 ? t('Turn right') : t('Turn left')),
        combine: (mode) => combineShapes(picked, mode),
        combineBlocked: combineProblem(doc, picked),
        buildShape: commands.buildShape,
        splitCrossing: () => splitWhereCrossing(picked),
        alongShape: alongPair(doc) ? wordsAlongShape : undefined,
        logo: logoTools(picked),
        round: roundControls(doc.layers.filter((l) => picked.includes(l.id) && l.visible)),
      }
    }
    if (!activeNow.visible) return { ...base, blocked: t('“{name}” is hidden. Click its light bulb in the Layers panel to show it.', { name: activeNow.name }) }
    const photoTools =
      hasOwnPixels(activeNow)
        ? {
            removeBackground: () => void removeBackground(activeNow.id),
            blurBackground: () => void blurBackground.start(activeNow.id),
            turnIntoShapes: () => traceShapes.open(activeNow.id),
            straighten: commands.straighten,
            moveCorners: commands.moveCorners,
            cleanScan: commands.cleanScan,
            upscale: () => setPictureHelper({ kind: 'upscale', layerId: activeNow.id }),
            findWords: () => setPictureHelper({ kind: 'words', layerId: activeNow.id }),
            swapPhoto: canSwapPhoto(activeNow) ? commands.swapPhoto : undefined,
          }
        : {}
    if (activeNow.locked) return { ...base, ...photoTools, photoName: activeNow.kind === 'raster' ? activeNow.name : undefined, locked: true, blocked: t("“{name}” is locked, so it doesn't move by accident.", { name: activeNow.name }) }
    const objectBox = arrangeBox(activeNow)
    if (!objectBox) return { ...base, blocked: t('There is nothing on “{name}” yet. Paint something, or click something else on your design to pick it.', { name: activeNow.name }) }
    return {
      ...base,
      target: {
        kind: 'object',
        name: activeNow.name,
        ...readBox(objectBox),
        angle: degrees(objectBox),
        place: (change) => placeLayer(activeNow.id, changeBox(objectBox, change, keepProportions), describeTyped(change)),
      },
      flip: (axis) => placeLayer(activeNow.id, flipBox(objectBox, axis), axis === 'horizontal' ? t('Flip left to right') : t('Flip upside down')),
      rotate90: (direction) => placeLayer(activeNow.id, rotateBox90(objectBox, direction), direction > 0 ? t('Turn right') : t('Turn left')),
      ...photoTools,
      cropPhoto: canCropPhoto(activeNow) ? commands.cropPhoto : undefined,
      swapPhoto: canSwapPhoto(activeNow) ? commands.swapPhoto : undefined,
      round: roundControls([activeNow]),
      logo: logoTools([activeNow.id]),
      fillPage: activeNow.kind === 'raster' && !activeNow.character ? commands.fillPage : undefined,
      putInside: activeNow.kind === 'raster' && insideTarget(doc, activeNow) ? { name: insideTarget(doc, activeNow)!.name, put: () => putInside(activeNow.id) } : undefined,
      textWrap: canWrapText(activeNow) ? textWrapControls(doc, activeNow) : undefined,
    }
  })()

  // Whether text flows around a picture or shape, and how.
  function textWrapControls(doc: EditorDocument, layer: Layer): TextWrapControls {
    const value = layer.textWrap ?? null
    const set = (wrap: TextWrap | null, label: string, mergeKey?: string) =>
      editor.change(label, (d) => ({ ...d, layers: d.layers.map((l) => (l.id === layer.id ? { ...l, textWrap: wrap } : l)) }), { mergeKey })
    return {
      value,
      onMode: (mode) => {
        if ((value?.mode ?? null) === mode) return
        set(mode ? { ...(value ?? defaultTextWrap(doc)), mode } : null, mode ? t('Text around it') : t('Text around it off'))
      },
      onGap: (gap) => value && gap !== value.gap && set({ ...value, gap }, t('Space around'), `wrap-gap-${layer.id}`),
      maxGap: Math.max(10, Math.round(Math.min(doc.width, doc.height) * 0.1)),
      ppi: documentPpi(doc),
    }
  }

  function keepShown() {
    if (repeat.pending) applyRepeat()
    if (steps.pending) applySteps()
  }
  const allThere = (ids: string[]) => ids.every((id) => doc?.layers.some((l) => l.id === id))
  // What was dragged, when shown copies were dragged along: they and their original, now kept.
  function keepShownOf(ids: string[]): string[] {
    const there = allThere(ids)
    keepShown()
    const d = current()
    return there || !d ? ids : pickedWith(d, d.activeLayerId)
  }

  const arrangeControls: ArrangeControls | null =
    tool === 'move' && doc && !doc.selection && !collage.pending && !trial
      ? {
          keepProportions,
          picked,
          // Copies or steps being shown are kept before something else is picked or moved. A press on
          // one of the shown copies, which aren't in the design yet, leaves them as they are.
          onPick: (id) => {
            keepShown()
            pickOne(id)
          },
          onPickMany: (ids) => {
            if (!allThere(ids)) return
            keepShown()
            pickMany(ids)
          },
          onToggle: (id) => {
            if (!allThere([id])) return
            keepShown()
            togglePicked(id)
          },
          onPlace: (id, to, label) => {
            keepShown()
            placeLayer(id, to, label)
          },
          onPlaceMany: (ids, from, to, label) => placeMany(keepShownOf(ids), from, to, label),
          onCopy: (ids, from, to) => copyPlaced(keepShownOf(ids), from, to),
        }
      : null

  const shapeDrawing: ShapeDrawing | null =
    tool === 'shape' && doc
      ? {
          draft: (b) => newShape(b, []),
          ratio: shapeDefaults.ready ? readyShapeRatio(shapeDefaults.ready) : 1,
          onDraw: drawNewShape,
          onPick: (layerId) => {
            editor.select(layerId)
            setTool('move')
          },
        }
      : null

  const textTool: TextTool | null = tool === 'text' && doc ? { onNew: newTextAt, onEdit: editText, onEditTable: editTable } : null
  const textEditing: TextEditing | null = textEdit
    ? {
        layer: textEdit.layer,
        caret: textEdit.caret,
        onChange: (text, spans) => {
          const cell = textEditRef.current?.cell
          const key = typingKey(textEditRef.current?.layer.text ?? '', text)
          if (cell) return setTextEdit(typeInCell(withCell(cell.table, cell.row, cell.column, text), cell.row, cell.column, textEdit.caret, cell.original), key)
          updateTextEdit((layer) => {
            // An empty last point keeps its look only until something is typed there.
            const { emptyEnd: _, ...typed } = layer
            const elsewhere = layer.text.endsWith('\n') && text.endsWith('\n') && !text.startsWith(layer.text) && !layer.text.startsWith(text)
            const changed = changeText(elsewhere ? layer : typed, { text, spans })
            return textEdit.isNew && doc ? keepOnPage(changed, doc.width) : changed
          }, key)
        },
        onSelect: (start, end) => setTextPick({ start, end }),
        onDone: finishText,
        onUndo: commands.undo,
        // Nothing to bring back leaves the typing going.
        onRedo: () => void stepTyping(stepForward),
        restore: textEdit.restore,
        onPress: textEdit.cell
          ? (point) => {
              const table = textEditRef.current?.cell?.table
              if (!table || !cellAt(table, point)) return false
              editTable(table.id, point)
              return true
            }
          : undefined,
        onTab: textEdit.cell ? (back) => nextCell(back ? -1 : 1) : undefined,
        onListKey: textEdit.cell
          ? undefined
          : (key, start, end) => {
              const next = textEditRef.current && listKey(textEditRef.current.layer, key, start, end)
              if (next) updateTextEdit(() => fitText(next), null)
              return !!next
            },
        onPlace: textEdit.cell ? undefined : (layer) => updateTextEdit(() => layer, 'place'),
        onPaste: textEdit.cell
          ? undefined
          : (words, start, end) => {
              const edit = textEditRef.current
              if (!edit || !textEditing) return
              loadWords(words, edit.layer.style)
              const { text, spans, at } = putWords(edit.layer, start, end, words)
              textEditing.onChange(text, spans)
              // The cursor goes after the words that came in.
              const next = { ...textEditRef.current!, restore: { start: at, end: at } }
              textEditRef.current = next
              setTextEditState(next)
            },
      }
    : null
  // How the picked words look, for the Text and Color panels (a setting they don't share keeps the
  // whole text's).
  const pickedWords = textEdit && textPick && textPick.end > textPick.start ? textPick : null
  const textShown: TextStyle | null = tableTarget
    ? tableTarget.style
    : textTarget
    ? pickedWords
      ? wordsLook(textTarget, pickedWords)
      : textEdit && !textEdit.cell && textPick
      ? { ...textTarget.style, list: paragraphAt(textTarget, Math.min(textPick.start, textTarget.text.length)).list ?? null }
      : textTarget.style
    : null

  // The color the Color panel shows and changes: the text's, a shape's, the page's (when it's
  // picked with Arrange), or the painting color.
  // With a gradient on the letters (and no words picked), the Color panel colors its chosen stop.
  const textGradient = textPanelOn && !pickedWords ? ((textShown ?? textDefaults).gradient ?? null) : null
  const textColor = textPanelOn ? (textGradient ? textGradient.stops[Math.min(gradientStop, textGradient.stops.length - 1)].color : (textShown?.color ?? textDefaults.color)) : null
  const pageColorOn = !!doc && !activeNow && tool === 'move' && !textEdit
  // What the panels are for right now, in one word: names the button that opens them on a narrow screen.
  // The scene being worked on in the video studio, and its panel.
  const videoScene = videoMode && doc ? videoTimeline(doc)[pageIndex(doc)] : null
  const videoPanel = doc && videoScene && (
    <VideoPanel
      doc={doc}
      layer={activeNow ?? null}
      scene={videoScene}
      resting={!!player}
      onMotion={(change, label, mergeKey) => {
        const id = activeNow?.id
        if (!id) return
        editor.change(label, (d) => ({ ...d, layers: d.layers.map((l) => (l.id === id ? withMotion(l, change) : l)) }), mergeKey ? { mergeKey } : undefined)
      }}
      onScene={(change, label, mergeKey) => editor.change(label, (d) => withScene(d, videoScene.page.id, change), mergeKey ? { mergeKey } : undefined)}
      onCut={(at) => {
        settle()
        const before = current()
        editor.change(t('Cut the scene in two'), (d) => cutScene(d, at))
        if (current() !== before) inform(t('There are two scenes now. The second one is open.'))
      }}
      onEverywhere={() => {
        const change = videoScene.scene.change ?? null
        editor.change(t('Same change before every scene'), (d) => changeEverywhere(d, change))
        inform(t('Every scene changes this way now.'))
      }}
      onScenePanel={() => editor.select('')}
      onPlay={() => setPlayer({ from: videoScene.start })}
      onDownload={() => setPlayer({ from: 0, download: true })}
    />
  )
  // How things look is chosen in the video studio too, on the other tab; painting, adjusting and the
  // other tools always show their own settings.
  const videoLook = videoTab === 'look' || tool !== 'move' || !!textEdit
  const videoTabs = videoScene && (
    <VideoTabs
      look={videoLook}
      onPick={(look) => {
        if (!look) {
          settle()
          setTool('move')
        }
        setVideoTab(look ? 'look' : 'moves')
      }}
    />
  )
  const soundPanel = doc && videoScene && (
    <SoundPanel doc={doc} length={videoLength(doc)} at={videoScene.start} onChange={(label, fn, mergeKey) => editor.change(label, fn, mergeKey ? { mergeKey } : undefined)} />
  )
  const clipNow = isClip(activeNow) ? activeNow : null
  const clipPanel = doc && videoScene && clipNow && (
    <ClipPanel
      key={clipNow.id}
      layer={clipNow}
      sceneSeconds={videoScene.scene.seconds}
      onClip={(change, label, mergeKey) => {
        const id = clipNow.id
        editor.change(label, (d) => ({ ...d, layers: d.layers.map((l) => (l.id === id && isClip(l) ? withClip(l, change) : l)) }), mergeKey ? { mergeKey } : undefined)
      }}
      onFitScene={() => editor.change(t('Scene length'), (d) => withScene(d, videoScene.page.id, { seconds: sceneForClip(clipNow) }))}
      onSoundApart={() => soundApart(clipNow)}
    />
  )
  const characterNow = activeNow?.kind === 'raster' && activeNow.character ? activeNow : null
  const characterPanel = doc && videoScene && characterNow && (
    <CharacterPanel
      doc={doc}
      layer={characterNow}
      pageId={videoScene.page.id}
      onCharacter={(change, label, mergeKey) => {
        const id = characterNow.id
        editor.change(label, (d) => ({ ...d, layers: d.layers.map((l) => (l.id === id && l.kind === 'raster' ? withCharacter(l, change) : l)) }), mergeKey ? { mergeKey } : undefined)
      }}
      onChange={(label, fn, mergeKey) => editor.change(label, fn, mergeKey ? { mergeKey } : undefined)}
    />
  )
  // A picked photo (locked ones too: nothing in its panel moves it by accident).
  const pickedPhoto = tool === 'move' && !picked && !textEdit && !doc?.selection && !blurBackground.controls && !adjustOn && hasOwnPixels(activeNow) && canSwapPhoto(activeNow) ? activeNow : null
  const [settingsName, settingsIcon]: [string, LucideIcon] =
    videoMode && doc && !videoLook ? [t('Video'), Clapperboard]
    : adjustOn ? [t('Adjust'), SlidersHorizontal]
    : tableTarget ? [t('Table'), Table2]
    : textPanelOn ? [t('Text'), Type]
    : pageColorOn ? [t('Page'), File]
    : pickedPhoto ? [t('Photo'), ImageIcon]
    : shapeShown ? [t('Shape'), Shapes]
    : tool === 'fade' ? [t('Fade'), Eclipse]
    : [t('Color'), Palette]
  const effectColorShown = effectTarget ? effectColorOf(effectsLayer?.effects, effectTarget) : null
  // With several things picked, the Shape and Text panels change all the shapes or texts among them.
  const pickedShapes = picked && doc ? doc.layers.filter((l) => picked.includes(l.id) && l.kind === 'shape').length : 0
  // Capitals or small letters for the picked texts (pro: Change Case).
  const changeLetterCase = (kind: LetterCase) => {
    const ids = picked?.length ? picked : pickedText ? [pickedText.id] : []
    editor.change(t('Change letters'), (d) => changeCaseOf(d, ids, kind))
  }
  const pickedTexts = picked && doc ? doc.layers.filter((l) => picked.includes(l.id) && l.kind === 'text').length : 0
  // Text that runs off the bottom of its page can go on over new ones.
  const carryOnPages = doc && !tableTarget && pickedText && !textEdit && pickedTexts <= 1 && runsOffPage(doc, pickedText) ? goOnOverPages : undefined
  // With several things picked, it colors every shape and text among them.
  const manyColored = picked && doc && !textEdit ? [...doc.layers].reverse().filter((l) => picked.includes(l.id) && (l.kind === 'shape' || l.kind === 'text')) : []
  const manyColor = manyColored.length > 0 ? colorOfThing(manyColored[0], shapeTarget, color) : null
  const pageGradient = pageColorOn && doc?.background ? (doc.pageGradient ?? null) : null
  const pageShownColor = pageGradient ? pageGradient.stops[Math.min(gradientStop, pageGradient.stops.length - 1)].color : (doc?.background ?? '#ffffff')
  // Dots on the design for turning a straight gradient: on the picked shape, or on the picked page.
  const gradientHandles = ((): { box: TransformBox; gradient: Gradient; onChange: typeof changeGradient } | null => {
    if (!doc || tool !== 'move' || textEdit || transformChanged || adjustOn) return null
    if (editingShape && !(picked && picked.length > 1) && editingShape.fill.kind === 'gradient' && editingShape.fill.gradient.type === 'linear' && !isLineShape(editingShape.geometry)) {
      return { box: editingShape.box, gradient: editingShape.fill.gradient, onChange: changeGradient }
    }
    if (pickedText && !(picked && picked.length > 1) && pickedText.style.gradient?.type === 'linear') {
      return { box: pickedText.box, gradient: pickedText.style.gradient, onChange: changeTextGradient }
    }
    if (pageGradient && pageGradient.type === 'linear') {
      return { box: { cx: doc.width / 2, cy: doc.height / 2, width: doc.width, height: doc.height, rotation: 0 }, gradient: pageGradient, onChange: changePageGradient }
    }
    return null
  })()
  // A table's chosen part: its words, heading row, stripes, lines or background.
  const typedCell = textEdit?.cell ?? null
  const tablePartShown: TablePart = tablePart === 'cell' ? (typedCell ? 'cell' : 'words') : tableTarget && tablePartColor(tableTarget, tablePart) !== null ? tablePart : 'words'
  const tableColor = tablePartShown === 'cell' && typedCell ? (typedCell.table.cellColors?.[typedCell.row]?.[typedCell.column] ?? '#ffffff') : tableTarget ? tablePartColor(tableTarget, tablePartShown) : null
  const panelColor = effectColorShown ?? tableColor ?? textColor ?? shapeColor ?? manyColor ?? (pageColorOn ? pageShownColor : null)
  const onPanelColor: (hex: string) => void =
    effectColorShown !== null
      ? colorEffect
      : tableColor !== null
      ? (hex: string) => {
          rememberColor(hex)
          changeTable(t('Table color'), (table, cell) => (tablePartShown === 'cell' && cell ? colorCell(table, cell.row, cell.column, hex) : colorTablePart(table, tablePartShown, hex)), `table-color-${tablePartShown}`)
        }
      : manyColor !== null
      ? colorMany
      : textColor !== null
      ? (hex: string) => {
          rememberColor(hex)
          if (textGradient) {
            const index = Math.min(gradientStop, textGradient.stops.length - 1)
            changeTextGradient({ ...textGradient, stops: textGradient.stops.map((s, i) => (i === index ? { ...s, color: hex } : s)) }, t('Gradient color'), `text-gradient-color-${index}`)
          } else changeTextStyle({ color: hex }, t('Text color'), 'text-color')
        }
      : shapeColor !== null
        ? colorShape
        : pageColorOn
          ? (hex: string) => {
              rememberColor(hex)
              if (pageGradient) {
                const index = Math.min(gradientStop, pageGradient.stops.length - 1)
                changePageGradient({ ...pageGradient, stops: pageGradient.stops.map((s, i) => (i === index ? { ...s, color: hex } : s)) }, t('Gradient color'), `page-gradient-color-${index}`)
              } else editor.change(t('Page color'), (d) => ({ ...d, background: hex }), { mergeKey: 'page-color' })
            }
          : setColor
  panelColorRef.current = onPanelColor
  // Changing a color everywhere: the Color panel shows it, and every pick changes it in the whole design.
  const recolorOn = recolor && doc && doc.id === recolor.before.id && doc.activeLayerId === recolor.activeLayerId && tool === recolor.tool && !textEdit ? recolor : null
  // The Color panel steps aside where a color would do nothing: with photos picked, or a tool that
  // doesn't use one. On a narrow screen panels only open when asked for, so there it stays.
  const colorUseful = panelColor !== null || !!recolorOn || !(pickedPhoto || (wide && (COLORLESS_TOOLS.has(tool) || (tool === 'move' && !!picked))))
  const recolorLabel = t('Change color everywhere')
  function recolorTo(hex: string) {
    if (!recolorOn) return
    const { before, from, key } = recolorOn
    editor.change(recolorLabel, (d) => goToPage(recolorEverywhere(before, from, hex), pageIndex(d)), { mergeKey: key, mergeAlways: true })
    setRecolor({ ...recolorOn, now: hex, changed: true })
  }
  const designColorsShown: DesignColors | undefined = doc
    ? {
        colors: designColors(doc),
        uses: (hex) => colorUses(doc, hex),
        onKeep: (hex) => editor.change(t('Keep color'), (d) => keepColor(d, hex)),
        onForget: (hex) => editor.change(t('Stop keeping color'), (d) => forgetColor(d, hex)),
        changing: recolorOn ? recolorOn.now : null,
        onStartChange: (hex) => {
          const d = current()
          if (d) setRecolor({ from: hex, now: hex, before: d, key: createId('recolor'), activeLayerId: d.activeLayerId, tool, changed: false })
        },
        onDone: () => setRecolor(null),
        onPutBack: () => {
          if (recolorOn?.changed && editor.undoLabel === recolorLabel) editor.undo()
          setRecolor(null)
        },
      }
    : undefined

  return (
    <div className="flex h-full select-none flex-col" onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
      <TopBar
        actions={actions}
        documentName={doc?.name ?? null}
        saveStatus={autosave.status}
        saveProblem={autosave.problem}
        onRename={commands.renameDesign}
        undoLabel={undoLabel}
        redoLabel={redoLabel}
        onUndo={commands.undo}
        onRedo={commands.redo}
        onSearch={commands.search}
        onHelp={commands.help}
        onDownload={videoMode ? () => setPlayer({ from: 0, download: true }) : commands.download}
        video={{ on: videoMode, toggle: commands.videoStudio }}
      />

      {/* Before a design is open there is nothing to use the tools on, so only the start screen shows. */}
      {doc && <ToolOptions
        tool={tool}
        brush={brush.settings}
        brushPresetId={brush.presetId}
        eraser={eraser.settings}
        eraserPresetId={eraser.presetId}
        color={color}
        onBrushChange={(settings, presetId) => setBrush({ settings, presetId })}
        onEraserChange={(settings, presetId) => setEraser({ settings, presetId })}
        selectionShape={selectionShape}
        selectionMode={selectionMode}
        onSelectionShapeChange={(shape) => {
          setSelectionShape(shape)
          setNotice((n) => (n?.tone === 'problem' ? null : n))
        }}
        onSelectionModeChange={setSelectionMode}
        selection={{
          hasSelection: !!doc?.selection,
          selectAll: commands.selectAll,
          deselect: commands.deselect,
          invert: commands.invert,
          mainThing: commands.selectMainThing,
          sky: commands.selectSky,
          fill: commands.fill,
          remove: commands.deleteArea,
          toNewLayer: commands.toNewLayer,
          center: commands.center,
        }}
        arrange={arrangeBar}
        shapeType={shapeDefaults.ready ? null : shapeDefaults.geometry.type}
        readyShape={shapeDefaults.ready}
        readyShapesAsked={readyShapesAsked}
        onReadyShapesOpened={() => setReadyShapesAsked(false)}
        onReadyShape={(ready) => setShapeDefaults((d) => ({ ...d, ready }))}
        pen={{
          drawing: pen.drawing,
          pointCount: pen.pointCount,
          canClose: pen.canClose,
          selectedPoint: pen.selectedPoint,
          finish: pen.finish,
          close: pen.close,
          removeLast: pen.removeLast,
          setSmooth: (smooth) => pen.selectedPoint && pen.selectedPoint.smooth !== smooth && pen.toggleSmooth(),
          deletePoint: pen.deletePoint,
          roundCorner: pen.roundCorner,
        }}
        onShapeTypeChange={(type) => setShapeDefaults((d) => ({ ...d, ready: null, geometry: { ...d.geometry, type } }))}
        drawSteady={drawSteady}
        onDrawSteady={setDrawSteady}
        onAddText={commands.addText}
        onAddTable={commands.addTable}
        onAddChart={commands.addChart}
        onAddCalendar={commands.addCalendar}
        onAddCode={() => commands.addCode('qr')}
        crop={{
          width: crop ? cropRect(crop.box).width : 0,
          height: crop ? cropRect(crop.box).height : 0,
          ppi: doc ? documentPpi(doc) : DEFAULT_PPI,
          shape: crop?.shape ?? 'free',
          onShape: changeCropShape,
          changed: cropChanged,
          apply: finishCrop,
          reset: () => setCropEdit(null),
          photo: crop?.photo ? crop.photo.layer.name : null,
          choosePhoto: cropTarget
            ? (only) => {
                setCropEdit(null)
                setCropPhotoOnly(only)
              }
            : undefined,
          showWhole:
            crop?.photo && !isIdentity(crop.box, { ...crop.photo.layer.box, width: Math.abs(crop.photo.layer.box.width), height: Math.abs(crop.photo.layer.box.height) })
              ? () => crop.photo && setCrop(frameInside(crop.photo.layer.box, crop.photo.layer.box, false), 'free')
              : undefined,
        }}
        adjust={{
          target: doc && activeNow ? (doc.selection ? t('Changes the selected part of “{name}”', { name: activeNow.name }) : t('Changes “{name}”', { name: activeNow.name })) : null,
          blocked: adjustBlocked,
          changed: adjustChanged,
          comparing,
          onCompare: setComparing,
          apply: applyAdjust,
          cancel: cancelAdjust,
        }}
        fillTolerance={fillTolerance}
        onFillToleranceChange={setFillTolerance}
        healSize={healSize}
        onHealSizeChange={setHealSize}
        healMode={healMode}
        onHealModeChange={setHealMode}
        push={pushSettings}
        onPushChange={setPushSettings}
        onMakeBrush={doc && activeLayer(doc) ? makeBrush : undefined}
        fade={{ brush: fadeBrush, mode: fadeMode, onBrush: setFadeBrush, onMode: setFadeMode }}
        copy={{
          brush: copyBrush,
          onBrushChange: setCopyBrush,
          aligned: copyAligned,
          onAlignedChange: (aligned) => {
            setCopyAligned(aligned)
            setCopyFrom((from) => from && { ...from, offset: null })
          },
          picked: !!copySource,
          pickAgain: () => setCopyFrom(null),
        }}
        colorSelect={{
          tolerance: colorTolerance,
          onToleranceChange: setColorTolerance,
          touching: colorTouching,
          onTouchingChange: setColorTouching,
        }}
        edge={{
          editing: edgeShown && { soften: edgeShown.soften, grow: edgeShown.grow },
          start: () => doc?.selection && setEdgeEdit({ base: doc.selection, soften: 0, grow: 0 }),
          change: (change) => setEdgeEdit((edit) => edit && { ...edit, ...change }),
          apply: applyEdge,
          cancel: () => setEdgeEdit(null),
        }}
      />}

      {/* On a phone the tools sit in a row under the design; on wider screens, in a column beside it. */}
      <div className="flex min-h-0 flex-1 flex-col-reverse gap-2 px-2 pb-2 side:flex-row side:gap-3 side:px-3 side:pb-3 low:gap-2 low:px-2 low:pb-2">
        {doc && <ToolDock tool={tool} onToolChange={setTool} onAddPhoto={commands.addPhoto} />}

        <main
          ref={workspaceRef}
          onContextMenu={openDesignMenu}
          onPointerDownCapture={(event) => !(event.target as HTMLElement).closest('[data-quickbar]') && setPressing(true)}
          // Typing past the edge makes the browser scroll to the cursor. The view moves there instead,
          // so the buttons over the design stay where they are and the design is drawn all the way.
          onScroll={(event) => {
            const main = event.currentTarget
            const { scrollLeft, scrollTop } = main
            if (event.target !== main || (!scrollLeft && !scrollTop)) return
            main.scrollLeft = 0
            main.scrollTop = 0
            setViewport((v) => panBy(v, -scrollLeft, -scrollTop))
          }}
          // The start screen sits on the bright room itself; the table with its dots appears with a design.
          className={`relative min-h-0 min-w-0 flex-1 overflow-hidden ${doc ? 'touch-none rounded-card border border-line bg-workspace shadow-card' : ''}`}
          style={doc ? DOT_BACKGROUND : undefined}
        >
          {doc ? (
            <>
              <CanvasView
                onGoToPage={(index) => {
                  settle()
                  editor.goToPage(index)
                }}
                grid={showGrid}
                doc={smart.shown ?? repeat.shown ?? steps.shown ?? collage.shown ?? trial?.shown ?? shownDoc ?? doc}
                revision={editor.revision}
                viewport={viewport}
                onViewportChange={setViewport}
                onCursorChange={setPointerSpot}
                width={workspace.width}
                height={workspace.height}
                tool={tool}
                spaceHeld={spaceHeld}
                altHeld={altHeld}
                brush={paintSettings}
                color={color}
                selectionShape={selectionShape}
                selectionMode={selectionMode}
                onStroke={handleStroke}
                fade={
                  tool === 'fade'
                    ? {
                        brush: fadeBrush,
                        mode: fadeMode,
                        onStroke: (layerId, hide, mode) => changeHide(layerId, hide, mode === 'hide' ? t('Fade part') : t('Bring back part')),
                      }
                    : null
                }
                onHeal={healArea}
                onNewDrawing={newDrawingForStroke}
                onStrokeCancelled={() => editor.cancelDrawing()}
                onCut={cutShapes}
                onEraseShape={eraseShapePart}
                busyRef={busyRef}
                onPickColor={handlePickColor}
                onMove={handleMove}
                fillGap={fillGap}
                onSelect={handleSelect}
                onMagicSelect={(target, mode) => void magicSelect(target, mode)}
                onColorSelect={colorSelect}
                onPaintSelect={paintSelect}
                selectionPreview={edgePreview}
                push={pushSettings}
                clone={
                  tool === 'clone'
                    ? {
                        source: copySource && { layerId: copySource.layerId, point: copySource.point },
                        offset: copySource?.offset ?? null,
                        aligned: copyAligned,
                        onSource: (layerId, point) => {
                          setCopyFrom({ docId: doc.id, layerId, point, offset: null })
                          setNotice({ message: t('Got it. Now paint where the copy should go.'), tone: 'info' })
                        },
                        onOffset: (offset) => setCopyFrom((from) => from && { ...from, offset }),
                      }
                    : null
                }
                onBlocked={problem}
                override={override}
                box={corners.pending || trial ? null : box}
                onFill={handleFill}
                onCompareChange={(on) => setComparing(on && adjustChanged)}
                arrange={corners.pending || trial ? null : arrangeControls}
                shapes={shapeDrawing}
                pen={tool === 'pen' ? pen : null}
                draw={tool === 'draw' ? { color: shapeDefaults.line.color, width: shapeDefaults.line.width, onDrawn: drawnLine } : null}
                onEditShape={editPoints}
                onCropPhoto={(id) => {
                  pickOne(id)
                  commands.cropPhoto()
                }}
                photoMove={
                  photoMoveOn
                    ? { onMove: (_id, x, y) => setPhotoFill({ x, y }, t('Move photo')) }
                    : null
                }
                textTool={textTool}
                textEditing={textEditing}
                columnLines={tableTarget && !tableTarget.locked && !transformEdit ? { table: tableTarget, onWidths: (columnWidths, drag) => changeTable(t('Column widths'), (table) => fitTable({ ...table, columnWidths }), drag) } : null}
                onEditText={editText}
                onEditTable={editTable}
                onWriteInside={writeInside}
              />
              {quickAround && (
                <QuickBar
                  one={quickPicked.length === 1 || (activeNow?.kind === 'shape' && !!wordsInside(doc, activeNow))}
                  photos={quickPicked.length > 1 && doc.layers.every((l) => !quickPicked.includes(l.id) || isCollagePhoto(l))}
                  around={quickAround}
                  knob={quickKnob && { x: quickKnob.x * viewport.zoom + viewport.panX, y: quickKnob.y * viewport.zoom + viewport.panY }}
                  topRoom={panelButtons === 'above' ? 116 : 68}
                  // With several pages, their little pictures make the row at the bottom taller.
                  bottomRoom={allPages(doc).length > 1 && !videoMode ? 84 : 56}
                  width={workspace.width}
                  height={workspace.height}
                  actions={actions}
                  onMore={(x, y) => setContextMenu({ x, y, thing: true })}
                  onFillPages={carryOnPages}
                />
              )}
              {showRulers && <Rulers doc={doc} viewport={viewport} width={workspace.width} height={workspace.height} />}
              {(showRulers || hasGuides(doc.guides)) && (
                <GuideLines
                  doc={doc}
                  viewport={viewport}
                  width={workspace.width}
                  height={workspace.height}
                  rulers={showRulers}
                  canMove={tool === 'move' && !textEdit}
                  onChange={(guides, label) => editor.change(label, (d) => withGuides(d, guides))}
                />
              )}
              {gradientHandles && <GradientHandles {...gradientHandles} viewport={viewport} />}
              {straightenPhoto.panel && <StraightenPanel state={straightenPhoto.panel} />}
              {cleanScan.panel && <CleanScanPanel state={cleanScan.panel} />}
              {repeat.panel && <RepeatPanel state={{ ...repeat.panel, apply: applyRepeat }} />}
              {steps.panel && <StepsPanel state={{ ...steps.panel, apply: applySteps }} />}
              {collage.panel && <CollagePanel state={{ ...collage.panel, apply: applyCollage }} />}
              {buildShape.canvas && <BuildPieces state={buildShape.canvas} viewport={viewport} />}
              {buildShape.panel && <BuildShapePanel state={{ ...buildShape.panel, apply: applyTrial }} />}
              {wholeLogo.panel && <WholeLogoPanel state={{ ...wholeLogo.panel, apply: applyTrial }} />}
              {corners.dots && <CornerHandles state={corners.dots} viewport={viewport} />}
              {corners.panel && <CornersPanel state={corners.panel} />}
              {doc.layers.length === 0 && tool === 'move' && !textEdit && !lesson ? (
                <StartHere
                  onAddWords={() => addText('heading')}
                  onAddPhoto={commands.addPhoto}
                  onAddShape={() => setTool('shape')}
                  onDraw={() => setTool('brush')}
                />
              ) : (
                // The Straighten card takes the hint's place while it's open.
                smart.preview ? (
                  <SmartPreviewBar preview={smart.preview} onApply={smart.apply} onCancel={smart.cancel} />
                ) : (
                  !topCard && (
                    <ToolHint
                      tool={hintTool}
                      hint={hintTool === 'heal' && healMode === 'eyes' ? t('Click on an eye that came out red from the flash, and it turns dark again.') : undefined}
                      extra={hintExtra}
                      panelButtons={panelButtons}
                      // A lesson says what to do itself, in the same place.
                      lesson={!!lesson}
                      below={
                        // While the edge is being tried out, its own Apply and Cancel are the way out.
                        doc.selection && !edgeShown ? (
                          <SelectionBar
                            adding={tool === 'select' && selectionMode === 'add'}
                            takingAway={tool === 'select' && selectionMode === 'subtract'}
                            onAdd={() => changeSelectionBy('add')}
                            onTakeAway={() => changeSelectionBy('subtract')}
                            onLetGo={commands.deselect}
                            next={
                              tool === 'select'
                                ? { move: () => setTool('move'), adjust: () => setTool('adjust'), fill: commands.fill, toNewLayer: commands.toNewLayer, remove: commands.deleteArea }
                                : undefined
                            }
                          />
                        ) : undefined
                      }
                    />
                  )
                )
              )}
              {!wide && !openPanel && !cardOpen && <PanelButtons settingsName={settingsName} settingsIcon={settingsIcon} onOpen={setOpenPanel} />}
              <ZoomControls
                zoom={viewport.zoom}
                onZoomIn={commands.zoomIn}
                onZoomOut={commands.zoomOut}
                onActualSize={commands.actualSize}
                onFit={commands.fit}
              />
              <DesignInfo doc={doc} />
              {!videoMode && <PagesBar
                doc={doc}
                revision={editor.revision}
                onGoTo={turnTo}
                onAdd={commands.addPage}
                onFillWords={doc.refill ? commands.fillWords : undefined}
                onOtherSizes={commands.otherSizes}
                onCopy={commands.copyPage}
                onFromFile={commands.pagesFromFile}
                onMove={commands.movePage}
                onMoveTo={commands.movePageTo}
                onDelete={commands.deletePage}
                everyPage={{
                  label: activeLayer(doc)?.everyPage ? t('Only on this page') : t('Show on every page'),
                  disabled: !activeLayer(doc) || !canBeOnEveryPage(activeLayer(doc)!),
                  run: commands.everyPage,
                }}
                pageNumbers={{ label: hasPageNumbers(doc) ? t('Page number options') : t('Add page numbers'), run: commands.pageNumbers }}
                contentsList={{ label: findContents(doc) ? t('Update the contents list') : t('Add a contents list'), run: commands.contentsList }}
                spreads={{ on: !!doc.spreads, run: commands.spreads }}
              />}
            </>
          ) : (
            <WelcomeScreen
              onPreset={createFromPreset}
              onCustom={commands.newDesign}
              onOpen={commands.open}
              onOpenDesign={openSaved}
              onBooklet={commands.pageIdeas}
              onNextDesign={(design) => openSaved(design).then(() => (current()?.id === design.id ? openRefill('new') : undefined))}
              onInstall={app.installed ? undefined : commands.installApp}
              onLesson={commands.lesson}
              onLessons={commands.lessons}
              onIdeas={() => pickFile('ideas')}
              onLayouts={(kind, layoutId) => {
                setLayoutsKind(kind)
                setLayoutsStart(layoutId)
                setDialog('layouts')
              }}
            />
          )}
          {dropActive && (
            <div className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-xl border-2 border-dashed border-accent bg-accent-soft/80">
              <p className="text-[15px] font-medium text-accent">
                {doc ? t('Drop a picture to add it, or drop it onto a shape or words to fill them') : t('Drop your picture or project to open it')}
              </p>
            </div>
          )}
        </main>

        {doc && (
          <SidePanels
            wide={wide}
            phone={phone}
            open={openPanel}
            onOpen={setOpenPanel}
            settingsName={settingsName}
            settingsIcon={settingsIcon}
            panels={{
              settings: videoMode && videoScene && !videoLook ? (
                <>
                  {videoTabs}
                  {characterPanel}
                  {clipPanel}
                  {videoPanel}
                  {soundPanel}
                </>
              ) : (
                <>
                {videoTabs}
                {tableTarget && !adjustOn && (
                  <TablePanel
                    table={tableTarget}
                    cell={textEdit?.cell ? { row: textEdit.cell.row, column: textEdit.cell.column } : null}
                    colorPart={tablePartShown}
                    onColorPart={(part) => {
                      setEffectColor(null)
                      setTablePart(part)
                    }}
                    onAddRow={() => changeTable(t('Add a row'), (table, cell) => addRow(table, cell ? rowAfter(table, cell) : table.cells.length))}
                    onRemoveRow={() => changeTable(t('Remove a row'), (table, cell) => removeRow(table, cell ? cell.row : table.cells.length - 1))}
                    onAddColumn={() => changeTable(t('Add a column'), (table, cell) => addColumn(table, cell ? columnAfter(table, cell) : table.columnWidths.length))}
                    onRemoveColumn={() => changeTable(t('Remove a column'), (table, cell) => removeColumn(table, cell ? cell.column : table.columnWidths.length - 1))}
                    onMoveRow={(step) => changeCell(t('Move a row'), t('That row can’t go there: it’s at the end already, or cells are joined across it. Split those first.'), (table, row) => moveRow(table, row, step), { row: step, column: 0 })}
                    onMoveColumn={(step) => changeCell(t('Move a column'), t('That column can’t go there: it’s at the end already, or cells are joined across it. Split those first.'), (table, _, column) => moveColumn(table, column, step), { row: 0, column: step })}
                    onJoin={(way) => changeCell(t('Join cells'), t('There is no cell there that lines up with this one.'), (table, row, column) => joinCell(table, row, column, way))}
                    onSplit={() => changeCell(t('Split a cell'), '', splitCell)}
                    onShareWidth={(how) => changeTable(t('Column widths'), (table) => shareColumns(table, how === 'even' ? table.columnWidths.map(() => 1) : columnShares(table.cells.map((row, r) => row.map((words, c) => (cellSpan(table, r, c).columns > 1 ? '' : words))))))}
                    onNoCellColor={() => changeCell(t('No cell color'), '', (table, row, column) => colorCell(table, row, column, null))}
                    onHeading={(on) => changeTable(t('Heading row'), (table) => fitTable({ ...table, header: on ? TABLE_HEADING : null }))}
                    onStripes={(on) => changeTable(t('Stripes'), (table) => ({ ...table, stripes: on ? TABLE_STRIPES : null }))}
                    onLines={(kind) => changeTable(t('Lines'), (table) => ({ ...table, lines: { ...table.lines, kind } }))}
                    onLineWidth={(width) => changeTable(t('Line thickness'), (table) => ({ ...table, lines: { ...table.lines, width } }), 'table-lines')}
                    onPadding={(padding) => changeTable(t('Space in cells'), (table) => fitTable({ ...table, padding }), 'table-padding')}
                    onRowHeight={(height) => changeTable(t('Row height'), (table) => withRowHeight(table, height), 'table-row-height')}
                    onPlace={(place) =>
                      changeTable(t('Where the words sit'), (table) => {
                        const { place: _, ...rest } = table
                        return place ? { ...rest, place } : rest
                      })
                    }
                    onRtl={(rtl) => changeTable(t('Right to left'), (table) => fitTable({ ...table, rtl }))}
                    onNoBackground={() => changeTable(t('No background color'), (table) => ({ ...table, background: null }))}
                  />
                )}
                {textPanelOn && !adjustOn && doc && (
                  <TextPanel
                    table={!!tableTarget}
                    title={tableTarget ? t('Words in the table') : pickedTexts > 1 && !textEdit ? t('{count} texts', { count: pickedTexts }) : textTarget ? textTarget.name || t('Text') : t('New text')}
                    style={textShown ?? { ...textDefaults, size: textDefaults.size ?? textSizeFor(doc.width, doc.height, 0.08) }}
                    scope={textEdit ? (pickedWords ? 'words' : 'all') : null}
                    pair={textEdit && !textEdit.cell ? pairControl : null}
                    wrap={textTarget?.wrap ?? false}
                    hasRtl={tableTarget ? hasRtlLetters(tableTarget.cells.flat().join('')) : !!textTarget && hasRtlLetters(textTarget.text)}
                    sample={fontSample(textTarget?.text ?? '')}
                    resolvedAlign={textTarget ? resolveAlign(textTarget.style.align, textLayout(textTarget).direction) : 'left'}
                    onFont={(id) => void changeFont(id)}
                    onPreviewFont={previewFont}
                    onStyle={changeTextStyle}
                    signs={(tableTarget && !textEdit) || pickedText?.pageNumber ? undefined : { open: signsOpen, onOpenChange: setSignsOpen, onPick: putSign }}
                    onWrap={changeWrap}
                    onFillKind={changeTextFillKind}
                    onChoosePhoto={pickedText && pickedTexts <= 1 && !pickedText.pageNumber ? () => pickFile({ into: pickedText.id }) : undefined}
                    photo={textEdit ? null : photoControls(pickedText)}
                    onGradient={changeTextGradient}
                    gradientStop={gradientStop}
                    onGradientStop={setGradientStop}
                    flow={textTarget?.flow && doc ? { box: textTarget.flow.index + 1, boxes: storyBoxes(doc, textTarget).length } : null}
                    onIntoShapes={pickedText && pickedTexts <= 1 && canBeShapes(pickedText) && !tableTarget ? () => void wordsIntoShapes() : undefined}
                    onNote={!tableTarget && textTarget && canHaveNotes(textTarget) && pickedTexts <= 1 && (textEdit || pickedText) ? addNoteHere : undefined}
                    pageNumbers={
                      textTarget?.noteOf && pickedTexts <= 1 ? (
                        <NoteOptions
                          note={textTarget.noteOf}
                          onChange={(patch) => {
                            finishText()
                            editor.change(t('Notes at the bottom'), (d) => changeNotes(d, (note) => JSON.parse(JSON.stringify({ ...note, ...patch }))))
                          }}
                        />
                      ) : pickedText?.pageNumber && pickedTexts <= 1 ? (
                        <PageNumberOptions
                          numbering={pickedText.numbering ?? {}}
                          onChange={(patch, mergeKey) => {
                            const next = { ...pickedText.numbering, ...patch }
                            for (const key of Object.keys(next) as (keyof PageNumbering)[]) if (next[key] === undefined) delete next[key]
                            editor.change(t('Page numbers'), (d) => ({ ...d, layers: d.layers.map((l) => (l.id === pickedText.id && l.kind === 'text' ? { ...l, numbering: next } : l)) }), { mergeKey: mergeKey && `numbering-${mergeKey}` })
                          }}
                        />
                      ) : undefined
                    }
                    points={pointControls()}
                    onLetterCase={pickedText && !tableTarget && !pickedText.pageNumber && hasCase(pickedText.flow?.full ?? pickedText.text) ? changeLetterCase : undefined}
                    onContinue={!tableTarget && pickedText && !pickedText.everyPage && !textEdit && pickedTexts <= 1 && !pickedText.along && !pickedText.style.bend ? continueInAnotherBox : undefined}
                    onFillPages={carryOnPages}
                    along={textTarget?.along ? { at: textTarget.along.at, flip: textTarget.along.flip } : null}
                    onAlong={changeAlong}
                    onStraighten={textTarget && pickedTexts <= 1 ? straightenText : undefined}
                    onAlongShape={alongPair(doc) ? wordsAlongShape : undefined}
                    styles={textStyleControls}
                    note={smart.readable && pickedTexts <= 1 && <ReadableNote {...smart.readable} onFix={smart.applyFix} onHover={smart.hoverFix} />}
                  />
                )}
                {pickedPhoto && (
                  <PhotoPanel
                    name={pickedPhoto.name}
                    // On a narrow screen the panel lies over the design, so it steps aside to show what happens.
                    tools={photoToolsFor(arrangeBar, pickedPhoto.name).map((one) => ({ ...one, run: () => (setOpenPanel(null), one.run()) }))}
                    onIdeas={pickedPhoto.visible ? () => (setOpenPanel(null), commands.photoIdeas()) : undefined}
                    onAdjust={pickedPhoto.visible ? () => setTool('adjust') : undefined}
                    colors={!colorUseful && <PhotoColors colors={smart.palette} fromPicked={smart.paletteFromPicked} current={color} onPick={onPanelColor} onMatch={smart.matchDesign} />}
                  />
                )}
                {pageColorOn && !adjustOn && doc && (
                  <PagePanel
                    gradient={pageGradient}
                    onFillKind={changePageFillKind}
                    onGradient={changePageGradient}
                    gradientStop={gradientStop}
                    onGradientStop={setGradientStop}
                  />
                )}
                {shapeShown && !adjustOn && (
                  <ShapePanel
                    title={pickedShapes > 1 ? t('{count} shapes', { count: pickedShapes }) : editingShape ? editingShape.name : t('New shapes')}
                    editing={editingShape !== null}
                    geometry={shapeShown.geometry}
                    fill={shapeShown.fill}
                    outline={shapeShown.outline}
                    colorTarget={shapeTarget}
                    onColorTarget={(target) => {
                      setEffectColor(null)
                      setColorTarget(target)
                    }}
                    onGeometry={changeGeometry}
                    onWarp={changeWarp}
                    onNoFill={() => changeShape(t('No fill'), () => ({ fill: { kind: 'none' } }), (d) => ({ ...d, fill: null, gradient: null }))}
                    onNoOutline={() => changeShape(t('No outline'), () => ({ outline: null }), (d) => ({ ...d, outline: null }))}
                    onOutlineWidth={changeOutlineWidth}
                    onOutlineDash={changeOutlineDash}
                    onOutline={(patch, label) => changeOutline(patch, label)}
                    onOutlineKind={changeOutlineKind}
                    onOutlineGradient={(gradient, label, mergeKey) => changeOutline({ gradient }, label, mergeKey ?? `outline-gradient-${label}`)}
                    onOutlineStop={(index) => {
                      setEffectColor(null)
                      setColorTarget('outline')
                      setGradientStop(index)
                    }}
                    onFillKind={changeFillKind}
                    onGradient={changeGradient}
                    onPattern={changePattern}
                    side={Math.max(Math.abs(shapeShown.box.width), Math.abs(shapeShown.box.height))}
                    gradientStop={gradientStop}
                    onGradientStop={(index) => {
                      setEffectColor(null)
                      setColorTarget('fill')
                      setGradientStop(index)
                    }}
                    onEditPoints={editingShape && pickedShapes < 2 && !(tool === 'pen' && editingShape.geometry.type === 'path' && !isBent(editingShape.geometry)) ? () => editPoints(editingShape.id) : undefined}
                    onChoosePhoto={editingShape && pickedShapes < 2 ? () => pickFile({ into: editingShape.id }) : undefined}
                    join={doc && joinable(doc, targets()) ? (targets().length > 1 ? 'join' : 'close') : null}
                    onJoin={() => joinLineEnds(targets())}
                    onLineIntoShape={editingShape && pickedShapes < 2 && editingShape.outline && editingShape.outline.width > 0 ? () => lineIntoShape(editingShape.id) : undefined}
                    onGrow={editingShape && pickedShapes < 2 && canFill(editingShape.geometry) ? (amount, key) => growOrShrink(editingShape.id, amount, key) : undefined}
                    photo={photoControls(editingShape)}
                  />
                )}
                {tool === 'fade' && doc && !adjustOn && (
                  <FadePanel
                    name={fadeLayer ? fadeLayer.name : null}
                    faded={!!fadeLayer?.hide}
                    onFade={fadeSide}
                    onPreview={setFadePreview}
                    onShowAll={() => fadeLayer && changeHide(fadeLayer.id, null, t('Show all of it again'))}
                  />
                )}
                {/* Adjusting a photo takes the Color panel's place. */}
                {adjustOn && doc && (
                  <AdjustPanel
                    settings={adjustments}
                    thumbnails={lookPictures}
                    histogram={adjustHistogram}
                    blocked={adjustBlocked}
                    onChange={setAdjustments}
                    onAutoLight={() => autoAdjust(autoLight)}
                    onAutoColor={() => autoAdjust(autoColor)}
                    match={matchPart}
                    focus={adjustFocus}
                  />
                )}
                </>
              ),
              color: !adjustOn && !(tool === 'fade' && doc) && colorUseful && (
                  <ColorPanel
                    color={recolorOn ? recolorOn.now : (panelColor ?? color)}
                    recent={recentColors}
                    onChange={recolorOn ? recolorTo : onPanelColor}
                    onPickFromDesign={() => setTool('picker')}
                    design={designColorsShown}
                    photoColors={<PhotoColors colors={smart.palette} fromPicked={smart.paletteFromPicked} current={panelColor ?? color} onPick={onPanelColor} onMatch={smart.matchDesign} />}
                  />
              ),
              effects: effectsLayer && (
                  <EffectsPanel
                    title={effectsLayer.name}
                    open={effectsOpen}
                    onOpen={(open) => {
                      if (!open) setEffectColor(null)
                      setEffectsOpen(open)
                    }}
                    effects={effectsLayer.effects ?? null}
                    blend={effectsLayer.blend ?? 'normal'}
                    unit={unit}
                    thumbnails={effectPictures}
                    colorTarget={effectTarget}
                    onColorTarget={(kind) => setEffectColor(kind && { layerId: effectsLayer.id, kind })}
                    onLook={(look) => {
                      setEffectColor(null)
                      const effects = look.effects(unit)
                      changeEffects(effects, effectsLabel(effects, unit))
                    }}
                    onChange={changeEffects}
                    onBlend={changeBlend}
                  />
              ),
            }}
            // The rows of the timeline name everything in the scene and pick it, so in a column beside
            // the design the moves and sounds get all the room. The list itself is on the other tab.
            layers={wide && videoMode && videoScene && !videoLook ? null : (
              <LayersPanel
                doc={doc}
                revision={editor.revision}
                picked={picked}
                onSelect={layers.select}
                onToggle={togglePicked}
                onPickGroup={layers.pickGroup}
                onToggleGroupVisibility={layers.toggleGroupVisibility}
                onRenameGroup={layers.renameGroup}
                onToggleVisibility={layers.toggleVisibility}
                onToggleLock={layers.toggleLock}
                onEditAdjust={(id) => (layers.editAdjust(id), openSettings())}
                onEditFade={(id) => (layers.editFade(id), openSettings())}
                onOnlyThisPage={(id) => editor.change(t('Only on this page'), (d) => setOnEveryPage(d, [id], false))}
                onUnlink={(id) => editor.change(t('Stop changing together'), (d) => unlink(d, [id]))}
                onRename={layers.rename}
                onOpacity={layers.opacity}
                onAdd={layers.add}
                onDuplicate={layers.duplicate}
                onMove={layers.move}
                onDragTo={layers.dragTo}
                onRowMenu={openRowMenu}
                onJoin={layers.join}
                onDelete={() => layers.remove()}
                onDeleteRow={(ids) => layers.remove(ids)}
                onPickPage={layers.pickPage}
                onSeeThrough={layers.seeThrough}
              />
            )}
          />
        )}
      </div>

      {doc && videoMode && videoScene && (
        <div id="video-timeline" className="shrink-0 px-2 pb-2 side:px-3 side:pb-3">
          <VideoTimeline
            doc={doc}
            revision={editor.revision}
            onGoTo={(index) => {
              settle()
              editor.goToPage(index)
              // Nothing picked, so the scene itself is what the Video panel sets.
              editor.select('')
            }}
            onAddScene={commands.addPage}
            onAddObject={commands.addObject}
            onAddCharacter={commands.addCharacter}
            onReadyScene={(kind) => {
              settle()
              const d = current()
              if (!d) return
              const made = readyScene(kind, { width: d.width, height: d.height }, newTextStyle(d))
              editor.change(t('Add a ready scene'), (doc) => addScenes(doc, [made]))
            }}
            onCopyScene={commands.copyPage}
            onAddMedia={commands.addScenes}
            onMoveScene={commands.movePageTo}
            onDeleteScene={commands.deletePage}
            onPick={(id) => editor.select(id)}
            onMotion={(id, change, label, mergeKey) => editor.change(label, (d) => ({ ...d, layers: d.layers.map((l) => (l.id === id ? withMotion(l, change) : l)) }), { mergeKey })}
            onPlay={(from) => setPlayer({ from })}
            onSound={(id, change, label, mergeKey) => editor.change(label, (d) => withSound(d, id, change), { mergeKey })}
          />
        </div>
      )}
      {doc && player && <VideoPlayer doc={doc} from={player.from} download={player.download} onClose={() => setPlayer(null)} />}
      {doc && characters && (
        <CharacterPicker
          onClose={() => setCharacters(false)}
          onPick={(preset) => {
            setCharacters(false)
            settle()
            setTool('move')
            const d = current()
            if (!d) return
            // He takes a voice nobody on the page speaks with yet.
            const taken = new Set(d.layers.map((l) => (l.kind === 'raster' ? l.character?.voice : null)))
            const free = d.video?.sounds?.find((s) => s.kind === 'voice' && !taken.has(s.piece ?? s.id))
            const voice = free ? (free.piece ?? free.id) : null
            const name = presetName(preset)
            const layer = characterLayer(CHARACTER_PRESETS[preset], name, { width: d.width, height: d.height }, voice)
            editor.change(t('Add {name}', { name }), (doc) => ({ ...insertLayerAboveActive(doc, layer), selection: null }))
          }}
        />
      )}
      {doc && objects && (
        <ObjectLibrary
          onClose={() => setObjects(false)}
          onPick={(data, id, name) => {
            setObjects(false)
            const side = Math.round(Math.min(doc.width, doc.height) / 3)
            const shape = iconShape(data, id, name, { x: doc.width / 2, y: doc.height / 2 }, side, shapeDefaults.fill ?? DEFAULT_SHAPES.fill!)
            if (!shape) return
            settle()
            setTool('move')
            editor.change(t('Add {name}', { name }), (d) => ({ ...insertLayerAboveActive(d, shape), selection: null }))
          }}
        />
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept={`${OPEN_FILES},.${EXPORT_FORMATS.project.extension}`}
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? [])
          event.target.value = ''
          if (files.length > 0) handlePickedFiles(files)
        }}
      />

      {dialog === 'new' && (
        <NewDocumentDialog
          defaultName={newDesignName}
          onCreate={(options) => {
            setDesignCount((count) => count + 1)
            createDocument(options)
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'ideas' && doc && (() => {
        const photo = doc.layers.find((l) => l.id === ideasFor)
        return photo?.kind === 'raster' ? <IdeasDialog photo={photo} onUse={(idea, colors) => void applyIdea(idea, colors, photo.id)} onClose={() => setDialog(null)} /> : null
      })()}
      {dialog === 'layouts' && (
        <LayoutsDialog
          kind={layoutsKind}
          layoutId={layoutsStart}
          onUse={(layout, colors) => void startFromLayout(layout, colors)}
          onUseMine={(layout) => void startFromMyLayout(layout)}
          onSaveCurrent={doc ? saveAsMyLayout : undefined}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'export' && doc && (
        <ExportDialog
          doc={doc}
          initialFormat={exportStart.format}
          initialSheet={exportStart.sheet}
          picked={pickedToSave}
          startWithPicked={exportStart.picked}
          onExport={download}
          onShare={(options) => void share(options)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'chart' && doc && (
        <ChartDialog
          doc={doc}
          chart={madePicked?.made?.from.kind === 'chart' ? { ...madePicked.made.from.chart, ...chartColorsNow(doc, madePicked) } : undefined}
          area={madeArea(doc, 'chart')}
          style={madeStyle(doc)}
          onMake={(chart) => keepMade({ kind: 'chart', chart }, (area) => chartLayers(chart, area, madeStyle(doc)), t('Chart'), madePicked ? t('Change the chart') : t('Add a chart'))}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'calendar' && doc && <CalendarDialog doc={doc} style={madeStyle(doc)} onMake={(plan) => void addCalendar(plan)} onClose={() => setDialog(null)} />}
      {dialog === 'code' && doc && (
        <CodeDialog
          doc={doc}
          code={madePicked?.made?.from.kind === 'code' ? madePicked.made.from : undefined}
          startWith={codeStart}
          place={(kind) => madeArea(doc, kind)}
          style={madeStyle(doc)}
          onMake={(code, build) =>
            keepMade({ kind: 'code', ...code }, build, code.code === 'qr' ? t('QR code') : t('Barcode'), madePicked ? t('Change the code') : code.code === 'qr' ? t('Add a QR code') : t('Add a barcode'))
          }
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'show' && doc && <FullScreenShow doc={doc} onClose={() => setDialog(null)} />}
      {dialog === 'rename' && doc && (
        <RenameDialog
          name={doc.name}
          onClose={() => setDialog(null)}
          onRename={(name) => {
            setDialog(null)
            editor.rename(name)
          }}
        />
      )}
      {dialog === 'search' && <CommandPalette actions={actions} goals={goalActions()} hasDocument={!!doc} onClose={() => setDialog(null)} />}
      {traceShapes.dialog}
      {dialog === 'versions' && doc && <VersionsDialog designId={doc.id} onRestore={(version) => void restoreVersion(version)} onClose={() => setDialog(null)} />}
      {dialog === 'install' && (
        <InstallDialog
          installed={app.installed}
          canInstall={app.canInstall}
          onInstall={() => {
            setDialog(null)
            void app.install()
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {lesson && doc && (
        <LessonPlayer
          key={lesson.go}
          lesson={lesson.lesson}
          watch={lesson.watch}
          host={lessonHost}
          next={lessonAfter(lesson.lesson)}
          onNext={() => {
            const next = lessonAfter(lesson.lesson)
            if (next) void startLesson(next)
          }}
          onAll={() => {
            setLesson(null)
            setDialog('lessons')
          }}
          onClose={() => setLesson(null)}
        />
      )}
      {dialog === 'lessons' && <LessonsDialog onStart={(next, watch) => void startLesson(next, watch)} onClose={() => setDialog(null)} />}
      {dialog === 'help' && <HelpGuide actions={actions} hasDocument={!!doc} onPickTool={setTool} onClose={() => setDialog(null)} onLessons={commands.lessons} onLesson={commands.lesson} />}
      {dialog === 'find' && doc && (
        <FindDialog
          doc={doc}
          onClose={() => setDialog(null)}
          onChange={(find, replacement, options) => {
            setDialog(null)
            let count = 0
            editor.change(t('Change words'), (d) => {
              const result = replaceEverywhere(d, find, replacement, options)
              count = result.count
              return result.doc
            })
            inform(count === 1 ? t('Changed in 1 place.') : t('Changed in {count} places.', { count }))
          }}
        />
      )}
      {dialog === 'layout' && doc && (
        <PageLayoutDialog
          doc={doc}
          onPreview={setLayoutPreview}
          onClose={() => setDialog(null)}
          onApply={(layout) => {
            setDialog(null)
            setLayoutPreview(null)
            editor.change(t('Margins and columns'), (d) => {
              const next = { ...d }
              if (hasLayout(layout)) next.layout = layout
              else delete next.layout
              return next
            })
          }}
        />
      )}
      {dialog === 'link' && activeNow && (
        <LinkDialog
          link={activeNow.link}
          onClose={() => setDialog(null)}
          onDone={(link) => {
            setDialog(null)
            const id = activeNow.id
            editor.change(link ? t('Add a link') : t('Take the link off'), (d) => ({ ...d, layers: d.layers.map((l) => (l.id === id ? (link ? { ...l, link } : { ...l, link: undefined }) : l)) }))
            inform(link ? t('Linked. It opens when clicked in the downloaded PDF.') : t('The link is off.'))
          }}
        />
      )}
      {dialog === 'pageIdeas' && <BookletDialog doc={doc} free={!!doc && pageIsFree(doc)} textStyle={{ ...DEFAULT_TEXT_STYLE, ...textDefaults, size: 40 }} onMake={(plan) => void makeBooklet(plan)} onClose={() => setDialog(null)} />}
      {dialog === 'refill' && doc && <RefillDialog doc={doc} into={refillNew.into} newName={refillNew.name} onKeepLayout={() => void saveAsMyLayout()} onFill={(into, choices, name) => void fillIn(into, choices, name)} onClose={() => setDialog(null)} />}
      {dialog === 'fromList' && doc && <FromListDialog doc={doc} pickedId={doc.activeLayerId} onMake={makeFromList} onClose={() => setDialog(null)} />}
      {dialog === 'batch' && (
        <BatchDialog
          lookFrom={activeNow?.kind === 'raster' ? activeNow : null}
          designShape={doc ? doc.width / doc.height : 1}
          decode={imageFileToCanvas}
          cutOut={cutOutForBatch}
          onStart={(files, recipe) => void changeManyPhotos(files, recipe)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'logo' && doc && (
        <LogoFilesDialog
          doc={doc}
          ids={logoIds}
          onProblem={problem}
          onClose={() => setDialog(null)}
          onDone={(zip, name) => {
            setDialog(null)
            downloadBlob(zip, `${sanitizeFileName(name) || 'logo'}.zip`)
            inform(t('Your logo files are saved. They are in one zip file, usually in your Downloads folder.'))
          }}
        />
      )}
      {dialog === 'sizes' && doc && (
        <SizesDialog
          doc={doc}
          onClose={() => setDialog(null)}
          onMake={(sizes) => {
            setDialog(null)
            settle()
            const d = current()
            if (!d) return
            editor.change(t('Make other sizes'), (next) => makeOtherSizes(next, sizes), { bytes: documentBytes(d) * sizes.length })
            setTool('move')
            inform(
              sizes.length > 1
                ? t('Made {count} new pages, one for each size. Change each one as you like; a PDF download has them all.', { count: sizes.length })
                : t('Made a new page at that size. Change it as you like; a PDF download has every page.'),
            )
          }}
        />
      )}
      {dialog === 'resize' && doc && (
        <ResizeDialog
          width={doc.width}
          height={doc.height}
          ppi={documentPpi(doc)}
          onClose={() => setDialog(null)}
          onResize={(width, height, ppi) => {
            setDialog(null)
            changeWholeDesign(t('Resize design'), (d) => ({ ...resizeDocument(d, width, height), ppi }))
          }}
        />
      )}
      {dialog === 'discard' && (
        <Dialog
          title={t("Throw away your changes?")}
          subtitle={t('{problem} If you continue, they will be lost. To keep them, choose Keep editing and then Download.', { problem: autosave.problem ?? t("Your latest changes couldn't be kept in this browser.") })}
          submitLabel={t("Throw away changes")}
          cancelLabel={t("Keep editing")}
          danger
          onSubmit={() => {
            const action = pendingDiscardRef.current
            pendingDiscardRef.current = null
            setDialog(null)
            action?.()
          }}
          onClose={() => {
            pendingDiscardRef.current = null
            setDialog(null)
          }}
        />
      )}
      {pictureHelper && doc && (() => {
        const layer = doc.layers.find((l) => l.id === pictureHelper.layerId)
        return layer?.kind === 'raster' ? (
          <PictureHelper kind={pictureHelper.kind} doc={doc} layer={layer} change={editor.change} inform={inform} problem={problem} onClose={() => setPictureHelper(null)} />
        ) : null
      })()}

      {/* A lesson says enough by itself, and a note would cover what it points at. */}
      {notice && !(lesson && notice.tone === 'info') && <Toast notice={notice} above={videoMode && !player ? 'video-timeline' : undefined} onDismiss={() => setNotice(null)} />}
      {contextMenu && doc && <ContextMenu x={contextMenu.x} y={contextMenu.y} sections={contextSections} hasDocument onClose={closeContextMenu} />}
    </div>
  )
}

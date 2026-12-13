import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CanvasLayer, IconBox, IconBoxEdgeDock, WidgetKind, WidgetWindowConfig } from '@shared/types'
import { useAppState } from '@renderer/hooks/useAppState'
import { CalendarWidget } from '@renderer/views/widgets/CalendarWidget'
import { QuadrantWidget } from '@renderer/views/widgets/QuadrantWidget'
import { TaskOverviewWidget } from '@renderer/views/widgets/TaskOverviewWidget'
import { StickyNoteWidget } from '@renderer/views/widgets/StickyNoteWidget'
import { CountdownWidget } from '@renderer/views/widgets/CountdownWidget'
import { WorktimeWidget } from '@renderer/views/widgets/WorktimeWidget'
import { HabitWidget } from '@renderer/views/widgets/HabitWidget'
import { ClockWidget } from '@renderer/views/widgets/ClockWidget'
import { PomodoroWidget } from '@renderer/views/widgets/PomodoroWidget'
import { SystemMonitorWidget } from '@renderer/views/widgets/SystemMonitorWidget'
import { LaunchpadWidget } from '@renderer/views/widgets/LaunchpadWidget'
import { YearProgressWidget } from '@renderer/views/widgets/YearProgressWidget'
import { DailyFocusWidget } from '@renderer/views/widgets/DailyFocusWidget'
import { IconBoxWidget } from '@renderer/views/widgets/IconBoxWidget'
import { EdgeCapsuleOverlay, type CapsuleShapeBox } from '@renderer/views/popups/EdgeCapsulePopup'

const TOP_GUARD_PX = 48
const SNAP_THRESHOLD = 10
const SNAP_GAP = 12
const SCREEN_MARGIN = 16
const EDGE_DOCK_THRESHOLD = 14
const EDGE_TAB_W = 32
const EDGE_TAB_H = 128
const EDGE_TOP_H = 42

interface ActiveTransformMeta {
  widgetId: string
  widgetKind: WidgetKind
  boxId?: string
  origEdgeDock?: IconBoxEdgeDock | null
  expandedW: number
  expandedH: number
  moved: boolean
  mode: 'move' | 'resize'
  startClientX: number
  startClientY: number
  origX: number
  origY: number
  origW: number
  origH: number
  curX: number
  curY: number
  curW: number
  curH: number
}

function getClampedBox(
  cfg: WidgetWindowConfig,
  viewport: { w: number; h: number }
): { x: number; y: number; w: number; h: number } {
  const minW = cfg.kind === 'iconbox' ? 28 : 240
  const w = Math.max(minW, Math.min(cfg.width, viewport.w))
  const minH = cfg.kind === 'iconbox' ? 40 : 150
  const h = Math.max(minH, Math.min(cfg.height, viewport.h))
  const rawX = cfg.x ?? 40
  const rawY = cfg.y ?? 40
  const x = Math.max(0, Math.min(rawX, Math.max(0, viewport.w - Math.min(w, 120))))
  const y = Math.max(0, Math.min(rawY, Math.max(0, viewport.h - Math.min(h, 80))))
  return { x, y, w, h }
}

function resolveIconBoxBox(
  cfg: WidgetWindowConfig,
  iconBox: IconBox | undefined,
  viewport: { w: number; h: number },
  isPeeking: boolean
): { x: number; y: number; w: number; h: number } {
  if (!iconBox?.edgeDock) {
    return getClampedBox(cfg, viewport)
  }
  const expW = Math.max(240, Math.min(iconBox.expandedWidth || 340, viewport.w))
  const expH = Math.max(160, Math.min(iconBox.expandedHeight || 260, viewport.h))
  if (iconBox.edgeDock === 'top') {
    const x = Math.round(Math.max(0, Math.min(cfg.x ?? 40, Math.max(0, viewport.w - expW))))
    return { x, y: 0, w: expW, h: isPeeking ? expH : EDGE_TOP_H }
  }
  if (iconBox.edgeDock === 'left') {
    const h = isPeeking ? expH : EDGE_TAB_H
    const y = Math.round(Math.max(0, Math.min(cfg.y ?? 40, Math.max(0, viewport.h - h))))
    return { x: 0, y, w: isPeeking ? expW : EDGE_TAB_W, h }
  }
  const h = isPeeking ? expH : EDGE_TAB_H
  const w = isPeeking ? expW : EDGE_TAB_W
  const y = Math.round(Math.max(0, Math.min(cfg.y ?? 40, Math.max(0, viewport.h - h))))
  return { x: Math.max(0, viewport.w - w), y, w, h }
}

function detectEdgeDockCandidate(
  x: number,
  y: number,
  w: number,
  viewport: { w: number; h: number }
): IconBoxEdgeDock | null {
  const candidates: Array<{ edge: IconBoxEdgeDock; dist: number }> = []
  if (y <= EDGE_DOCK_THRESHOLD) candidates.push({ edge: 'top', dist: Math.max(0, y) })
  if (x <= EDGE_DOCK_THRESHOLD) candidates.push({ edge: 'left', dist: Math.max(0, x) })
  const rightDist = viewport.w - (x + w)
  if (rightDist <= EDGE_DOCK_THRESHOLD) {
    candidates.push({ edge: 'right', dist: Math.max(0, rightDist) })
  }
  if (candidates.length === 0) return null
  candidates.sort((a, b) => a.dist - b.dist)
  return candidates[0].edge
}

interface WidgetItemProps {
  cfg: WidgetWindowConfig
  box: { x: number; y: number; w: number; h: number }
  isEdgePeeking?: boolean
  dragEdgeHint?: IconBoxEdgeDock | null
  animateEdgeBounds?: boolean
  setItemEl: (widgetId: string, el: HTMLDivElement | null) => void
  onStartMove: (e: React.PointerEvent, cfg: WidgetWindowConfig) => void
  onStartResize: (e: React.PointerEvent, cfg: WidgetWindowConfig) => void
  onEdgePeekChange?: (widgetId: string, peeking: boolean) => void
  onUndockEdge?: (widgetId: string, boxId: string) => void
}

const CanvasWidgetItem: React.FC<WidgetItemProps> = React.memo(
  ({
    cfg,
    box,
    isEdgePeeking = false,
    dragEdgeHint = null,
    animateEdgeBounds = false,
    setItemEl,
    onStartMove,
    onStartResize,
    onEdgePeekChange,
    onUndockEdge
  }) => {
    const handleMove = useCallback(
      (e: React.PointerEvent) => onStartMove(e, cfg),
      [cfg, onStartMove]
    )
    const handleResize = useCallback(
      (e: React.PointerEvent) => onStartResize(e, cfg),
      [cfg, onStartResize]
    )
    const handlePeekChange = useCallback(
      (peeking: boolean) => onEdgePeekChange?.(cfg.id, peeking),
      [cfg.id, onEdgePeekChange]
    )
    const handleUndock = useCallback(() => {
      if (cfg.boxId) onUndockEdge?.(cfg.id, cfg.boxId)
    }, [cfg.id, cfg.boxId, onUndockEdge])

    const renderInner = () => {
      switch (cfg.kind) {
        case 'calendar':
          return <CalendarWidget widgetId={cfg.id} onStartMove={handleMove} onStartResize={handleResize} />
        case 'quadrant':
          return <QuadrantWidget widgetId={cfg.id} onStartMove={handleMove} onStartResize={handleResize} />
        case 'tasks':
          return <TaskOverviewWidget widgetId={cfg.id} onStartMove={handleMove} onStartResize={handleResize} />
        case 'sticky':
          return (
            <StickyNoteWidget
              widgetId={cfg.id}
              noteId={cfg.noteId}
              onStartMove={handleMove}
              onStartResize={handleResize}
            />
          )
        case 'iconbox':
          return (
            <IconBoxWidget
              widgetId={cfg.id}
              boxId={cfg.boxId}
              isEdgePeeking={isEdgePeeking}
              dragEdgeHint={dragEdgeHint}
              onStartMove={handleMove}
              onStartResize={handleResize}
              onEdgePeekChange={handlePeekChange}
              onUndockEdge={handleUndock}
            />
          )
        case 'countdown':
          return <CountdownWidget widgetId={cfg.id} onStartMove={handleMove} onStartResize={handleResize} />
        case 'worktime':
          return <WorktimeWidget widgetId={cfg.id} onStartMove={handleMove} onStartResize={handleResize} />
        case 'habit':
          return <HabitWidget widgetId={cfg.id} onStartMove={handleMove} onStartResize={handleResize} />
        case 'clock':
          return <ClockWidget widgetId={cfg.id} onStartMove={handleMove} onStartResize={handleResize} />
        case 'pomodoro':
          return <PomodoroWidget widgetId={cfg.id} onStartMove={handleMove} onStartResize={handleResize} />
        case 'sysmon':
          return <SystemMonitorWidget widgetId={cfg.id} onStartMove={handleMove} onStartResize={handleResize} />
        case 'launchpad':
          return <LaunchpadWidget widgetId={cfg.id} onStartMove={handleMove} onStartResize={handleResize} />
        case 'yearprogress':
          return <YearProgressWidget widgetId={cfg.id} onStartMove={handleMove} onStartResize={handleResize} />
        case 'dailyfocus':
          return <DailyFocusWidget widgetId={cfg.id} onStartMove={handleMove} onStartResize={handleResize} />
      }
    }

    return (
      <div
        ref={(el) => setItemEl(cfg.id, el)}
        style={{
          left: `${box.x}px`,
          top: `${box.y}px`,
          width: `${box.w}px`,
          height: `${box.h}px`,
          zIndex: isEdgePeeking ? 35 : 20
        }}
        className={`absolute ${animateEdgeBounds ? 'iconbox-edge-transition' : ''}`}
      >
        {renderInner()}
      </div>
    )
  }
)

export const DesktopCanvas: React.FC<{ layer?: CanvasLayer }> = ({ layer = 'bottom' }) => {
  const { state, runtime } = useAppState()
  const [viewport, setViewport] = useState(() => ({
    w: window.innerWidth || 1920,
    h: Math.max(400, (window.innerHeight || 1080) - TOP_GUARD_PX)
  }))
  const [isInteracting, setIsInteracting] = useState(false)
  const [isCapsuleDragging, setIsCapsuleDragging] = useState(false)
  const [capsuleRect, setCapsuleRect] = useState<CapsuleShapeBox | null>(null)
  const [optimisticBoxes, setOptimisticBoxes] = useState<
    Record<string, { x: number; y: number; w: number; h: number }>
  >({})
  const [peekingBoxes, setPeekingBoxes] = useState<Record<string, boolean>>({})
  const [edgeShapeHold, setEdgeShapeHold] = useState<
    Record<string, { x: number; y: number; w: number; h: number }>
  >({})
  const [dragEdgeHint, setDragEdgeHint] = useState<{
    widgetId: string
    edge: IconBoxEdgeDock
  } | null>(null)

  useEffect(() => {
    setOptimisticBoxes((prev) => (Object.keys(prev).length === 0 ? prev : {}))
  }, [state?.widgets])

  const widgetElsRef = useRef<Map<string, HTMLDivElement>>(new Map())
  const activeTransformRef = useRef<ActiveTransformMeta | null>(null)
  const transformRafRef = useRef<number | null>(null)
  const latestPointerRef = useRef<{ x: number; y: number } | null>(null)
  const lastCursorRef = useRef<{ x: number; y: number } | null>(null)
  const lastInteractiveHitRef = useRef<boolean | null>(null)
  const lastShapeKeyRef = useRef<string>('')
  const edgeHoldTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  const dragEdgeHintRef = useRef<{ widgetId: string; edge: IconBoxEdgeDock } | null>(null)

  useEffect(() => {
    return () => {
      for (const timer of Object.values(edgeHoldTimersRef.current)) {
        clearTimeout(timer)
      }
      edgeHoldTimersRef.current = {}
    }
  }, [])

  const setItemEl = useCallback((widgetId: string, el: HTMLDivElement | null) => {
    if (el) {
      widgetElsRef.current.set(widgetId, el)
    } else {
      widgetElsRef.current.delete(widgetId)
    }
  }, [])

  useEffect(() => {
    const onResize = () => {
      setViewport({
        w: window.innerWidth || 1920,
        h: Math.max(400, (window.innerHeight || 1080) - TOP_GUARD_PX)
      })
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const quickHidden = Boolean(state?.settings.desktopQuickHidden)

  const iconBoxById = useMemo(() => {
    const map: Record<string, IconBox> = {}
    for (const box of state?.iconBoxes || []) {
      map[box.id] = box
    }
    return map
  }, [state?.iconBoxes])

  const resolveWidgetBox = useCallback(
    (cfg: WidgetWindowConfig, overridePeeking?: boolean) => {
      if (cfg.kind === 'iconbox' && cfg.boxId) {
        const box = iconBoxById[cfg.boxId]
        const peeking = overridePeeking ?? Boolean(peekingBoxes[cfg.id])
        return resolveIconBoxBox(cfg, box, viewport, peeking)
      }
      return getClampedBox(cfg, viewport)
    },
    [iconBoxById, peekingBoxes, viewport]
  )

  const visibleWidgets = useMemo(
    () =>
      state && !quickHidden
        ? Object.values(state.widgets).filter(
            (w) =>
              w.enabled &&
              !(state.settings.presentationMode && w.hideInPresentation) &&
              (layer === 'top' ? Boolean(w.alwaysOnTop) : !w.alwaysOnTop)
          )
        : [],
    [state, layer, quickHidden]
  )

  // 跨 bottom / top 双图层收集全部可见组件边界作为智能磁吸对齐目标
  const snapTargets = useMemo(() => {
    if (!state || quickHidden) return []
    return Object.values(state.widgets)
      .filter((w) => w.enabled && !(state.settings.presentationMode && w.hideInPresentation))
      .map((w) => ({ id: w.id, box: resolveWidgetBox(w) }))
  }, [state, quickHidden, resolveWidgetBox])

  const showCapsuleHere = Boolean(
    state?.capsule.enabled &&
      !quickHidden &&
      !(state.settings.presentationMode && state.capsule.hideInPresentation) &&
      (layer === 'top' ? state.capsule.alwaysOnTop : !state.capsule.alwaysOnTop)
  )

  // 动态计算并下发当前图层精确 Win32 setShape（统一预留 3px 透明防裁切安全边，且严格钳制 y >= TOP_GUARD_PX）
  const shapeRects = useMemo(() => {
    if (isInteracting || isCapsuleDragging) {
      return [{ x: 0, y: TOP_GUARD_PX, width: viewport.w, height: viewport.h }]
    }
    const SHAPE_PAD = 3
    const padRect = (rx: number, ry: number, rw: number, rh: number) => {
      const x0 = Math.max(0, Math.floor(rx) - SHAPE_PAD)
      const y0 = Math.max(TOP_GUARD_PX, TOP_GUARD_PX + Math.floor(ry) - SHAPE_PAD)
      const x1 = Math.min(viewport.w, Math.ceil(rx + rw) + SHAPE_PAD)
      const y1 = Math.min(TOP_GUARD_PX + viewport.h, TOP_GUARD_PX + Math.ceil(ry + rh) + SHAPE_PAD)
      return {
        x: x0,
        y: y0,
        width: Math.max(1, x1 - x0),
        height: Math.max(1, y1 - y0)
      }
    }

    const rects = visibleWidgets.map((cfg) => {
      const box = edgeShapeHold[cfg.id] ?? optimisticBoxes[cfg.id] ?? resolveWidgetBox(cfg)
      return padRect(box.x, box.y, box.w, box.h)
    })
    if (showCapsuleHere && capsuleRect && capsuleRect.w > 0 && capsuleRect.h > 0) {
      rects.push(padRect(capsuleRect.x, capsuleRect.y, capsuleRect.w, capsuleRect.h))
    }
    return rects
  }, [
    isInteracting,
    isCapsuleDragging,
    visibleWidgets,
    edgeShapeHold,
    optimisticBoxes,
    resolveWidgetBox,
    viewport,
    showCapsuleHere,
    capsuleRect
  ])

  const shapeKey = useMemo(
    () => shapeRects.map((r) => `${r.x},${r.y},${r.width},${r.height}`).join(';'),
    [shapeRects]
  )

  useEffect(() => {
    if (!state || lastShapeKeyRef.current === shapeKey) return
    lastShapeKeyRef.current = shapeKey
    window.deskflow.setLayerShape(layer, shapeRects)
  }, [state, layer, shapeKey, shapeRects])

  const sendLayerInteractive = useCallback(
    (hit: boolean) => {
      if (lastInteractiveHitRef.current === hit) return
      lastInteractiveHitRef.current = hit
      window.deskflow.setLayerInteractive(layer, hit)
    },
    [layer]
  )

  const anyClickThroughHere = useMemo(
    () => visibleWidgets.some((cfg) => cfg.clickThrough && !runtime.altTempUnlockActive),
    [visibleWidgets, runtime.altTempUnlockActive]
  )

  const evaluateHitAt = useCallback(
    (clientX: number, clientY: number) => {
      if (!anyClickThroughHere) return
      if (activeTransformRef.current || isCapsuleDragging) {
        sendLayerInteractive(true)
        return
      }
      const localY = clientY - TOP_GUARD_PX
      if (
        showCapsuleHere &&
        capsuleRect &&
        clientX >= capsuleRect.x &&
        clientX <= capsuleRect.x + capsuleRect.w &&
        localY >= capsuleRect.y &&
        localY <= capsuleRect.y + capsuleRect.h
      ) {
        sendLayerInteractive(true)
        return
      }
      const hit = visibleWidgets.some((cfg) => {
        if (cfg.clickThrough && !runtime.altTempUnlockActive) return false
        const box = optimisticBoxes[cfg.id] ?? resolveWidgetBox(cfg)
        return (
          clientX >= box.x &&
          clientX <= box.x + box.w &&
          localY >= box.y &&
          localY <= box.y + box.h
        )
      })
      sendLayerInteractive(hit)
    },
    [
      anyClickThroughHere,
      visibleWidgets,
      runtime.altTempUnlockActive,
      optimisticBoxes,
      resolveWidgetBox,
      showCapsuleHere,
      capsuleRect,
      isCapsuleDragging,
      sendLayerInteractive
    ]
  )

  useEffect(() => {
    if (!anyClickThroughHere) {
      sendLayerInteractive(true)
      return
    }
    if (lastCursorRef.current) {
      evaluateHitAt(lastCursorRef.current.x, lastCursorRef.current.y)
    } else if (!activeTransformRef.current) {
      sendLayerInteractive(false)
    }
  }, [anyClickThroughHere, evaluateHitAt, sendLayerInteractive])

  const syncDragEdgeHint = useCallback((widgetId: string, edge: IconBoxEdgeDock | null) => {
    const prev = dragEdgeHintRef.current
    if (!edge) {
      if (prev === null) return
      dragEdgeHintRef.current = null
      setDragEdgeHint(null)
      return
    }
    if (prev && prev.widgetId === widgetId && prev.edge === edge) return
    const next = { widgetId, edge }
    dragEdgeHintRef.current = next
    setDragEdgeHint(next)
  }, [])

  const finishActiveTransform = useCallback(() => {
    const cur = activeTransformRef.current
    if (!cur) return
    activeTransformRef.current = null
    latestPointerRef.current = null
    if (transformRafRef.current !== null) {
      cancelAnimationFrame(transformRafRef.current)
      transformRafRef.current = null
    }
    syncDragEdgeHint(cur.widgetId, null)

    if (!cur.moved) {
      setIsInteracting(false)
      return
    }

    const el = widgetElsRef.current.get(cur.widgetId)

    if (cur.mode === 'move' && cur.widgetKind === 'iconbox' && cur.boxId) {
      const nextEdgeDock = detectEdgeDockCandidate(cur.curX, cur.curY, cur.curW, viewport)
      if (nextEdgeDock) {
        const dockedBox =
          nextEdgeDock === 'top'
            ? {
                x: Math.round(Math.max(0, Math.min(cur.curX, Math.max(0, viewport.w - cur.curW)))),
                y: 0,
                w: cur.curW,
                h: EDGE_TOP_H
              }
            : {
                x: nextEdgeDock === 'left' ? 0 : Math.max(0, viewport.w - EDGE_TAB_W),
                y: Math.round(Math.max(0, Math.min(cur.curY, Math.max(0, viewport.h - EDGE_TAB_H)))),
                w: EDGE_TAB_W,
                h: EDGE_TAB_H
              }

        if (el) {
          el.style.left = `${dockedBox.x}px`
          el.style.top = `${dockedBox.y}px`
          el.style.width = `${dockedBox.w}px`
          el.style.height = `${dockedBox.h}px`
          el.style.transform = ''
          el.style.willChange = ''
          el.style.zIndex = '20'
        }

        setPeekingBoxes((prev) => {
          if (!prev[cur.widgetId]) return prev
          const copy = { ...prev }
          delete copy[cur.widgetId]
          return copy
        })
        setOptimisticBoxes({ [cur.widgetId]: dockedBox })
        setIsInteracting(false)
        window.deskflow.updateWidget(cur.widgetId, {
          x: dockedBox.x,
          y: dockedBox.y,
          width: dockedBox.w,
          height: dockedBox.h
        })
        window.deskflow.updateIconBox(cur.boxId, {
          edgeDock: nextEdgeDock,
          collapsed: false,
          expandedWidth: Math.max(240, cur.curW),
          expandedHeight: Math.max(160, cur.curH)
        })
        return
      }

      if (cur.origEdgeDock) {
        if (el) {
          el.style.left = `${cur.curX}px`
          el.style.top = `${cur.curY}px`
          el.style.width = `${cur.curW}px`
          el.style.height = `${cur.curH}px`
          el.style.transform = ''
          el.style.willChange = ''
          el.style.zIndex = '20'
        }
        setOptimisticBoxes({
          [cur.widgetId]: { x: cur.curX, y: cur.curY, w: cur.curW, h: cur.curH }
        })
        setIsInteracting(false)
        window.deskflow.updateWidget(cur.widgetId, {
          x: cur.curX,
          y: cur.curY,
          width: cur.curW,
          height: cur.curH
        })
        window.deskflow.updateIconBox(cur.boxId, {
          edgeDock: null,
          collapsed: false,
          expandedWidth: Math.max(240, cur.curW),
          expandedHeight: Math.max(160, cur.curH)
        })
        return
      }
    }

    if (el) {
      el.style.left = `${cur.curX}px`
      el.style.top = `${cur.curY}px`
      el.style.width = `${cur.curW}px`
      el.style.height = `${cur.curH}px`
      el.style.transform = ''
      el.style.willChange = ''
      el.style.zIndex = '20'
    }

    setOptimisticBoxes({
      [cur.widgetId]: { x: cur.curX, y: cur.curY, w: cur.curW, h: cur.curH }
    })
    setIsInteracting(false)
    window.deskflow.updateWidget(cur.widgetId, {
      x: cur.curX,
      y: cur.curY,
      width: cur.curW,
      height: cur.curH
    })
    if (cur.mode === 'resize' && cur.widgetKind === 'iconbox' && cur.boxId) {
      window.deskflow.updateIconBox(cur.boxId, {
        expandedWidth: Math.max(240, cur.curW),
        expandedHeight: Math.max(160, cur.curH)
      })
    }
  }, [syncDragEdgeHint, viewport])

  // 零 React 重渲染 rAF GPU 硬件位移/缩放引擎 + 隐形轻微磁吸阻尼对齐（无参考线）
  useEffect(() => {
    const applyTransformFrame = () => {
      transformRafRef.current = null
      const cur = activeTransformRef.current
      const pt = latestPointerRef.current
      if (!cur || !pt) return

      const el = widgetElsRef.current.get(cur.widgetId)
      if (!el) return

      const dx = pt.x - cur.startClientX
      const dy = pt.y - cur.startClientY

      if (!cur.moved) {
        if (Math.hypot(dx, dy) <= 4) return
        cur.moved = true
        if (cur.mode === 'move' && cur.widgetKind === 'iconbox' && cur.origEdgeDock) {
          cur.origW = cur.expandedW
          cur.origH = cur.expandedH
          cur.curW = cur.expandedW
          cur.curH = cur.expandedH
          if (cur.origEdgeDock === 'right') {
            cur.origX = Math.max(0, viewport.w - cur.expandedW)
          } else if (cur.origEdgeDock === 'left') {
            cur.origX = 0
          }
          cur.origY = Math.round(Math.max(0, Math.min(cur.origY, Math.max(0, viewport.h - cur.expandedH))))
          el.style.left = `${cur.origX}px`
          el.style.top = `${cur.origY}px`
          el.style.width = `${cur.origW}px`
          el.style.height = `${cur.origH}px`
        }
      }

      if (cur.mode === 'move') {
        const maxX = Math.max(0, viewport.w - Math.min(cur.origW, 120))
        const maxY = Math.max(0, viewport.h - Math.min(cur.origH, 80))
        let nextX = Math.max(0, Math.min(Math.round(cur.origX + dx), maxX))
        let nextY = Math.max(0, Math.min(Math.round(cur.origY + dy), maxY))

        const edgeCandidate =
          cur.widgetKind === 'iconbox'
            ? detectEdgeDockCandidate(nextX, nextY, cur.origW, viewport)
            : null

        if (edgeCandidate) {
          if (edgeCandidate === 'top') nextY = 0
          if (edgeCandidate === 'left') nextX = 0
          if (edgeCandidate === 'right') nextX = Math.max(0, viewport.w - cur.origW)
          syncDragEdgeHint(cur.widgetId, edgeCandidate)
        } else {
          if (cur.widgetKind === 'iconbox') {
            syncDragEdgeHint(cur.widgetId, null)
          }

          let bestAbsDx = SNAP_THRESHOLD + 1
          let bestX = nextX
          const tryX = (candX: number) => {
            if (candX < 0 || candX > maxX) return
            const delta = Math.abs(nextX - candX)
            if (delta < bestAbsDx) {
              bestAbsDx = delta
              bestX = candX
            }
          }

          tryX(0)
          if (cur.widgetKind !== 'iconbox') tryX(SCREEN_MARGIN)
          if (viewport.w - cur.origW >= 0) {
            tryX(viewport.w - cur.origW)
            if (cur.widgetKind !== 'iconbox') tryX(viewport.w - SCREEN_MARGIN - cur.origW)
          }
          tryX(Math.round(viewport.w / 2 - cur.origW / 2))

          for (const t of snapTargets) {
            if (t.id === cur.widgetId) continue
            const ob = t.box
            tryX(ob.x)
            tryX(ob.x + ob.w - cur.origW)
            tryX(Math.round(ob.x + ob.w / 2 - cur.origW / 2))
            tryX(ob.x + ob.w)
            tryX(ob.x - cur.origW)
            if (Math.max(nextY, ob.y) < Math.min(nextY + cur.origH, ob.y + ob.h) + 80) {
              tryX(ob.x + ob.w + SNAP_GAP)
              tryX(ob.x - SNAP_GAP - cur.origW)
            }
          }
          nextX = bestX

          let bestAbsDy = SNAP_THRESHOLD + 1
          let bestY = nextY
          const tryY = (candY: number) => {
            if (candY < 0 || candY > maxY) return
            const delta = Math.abs(nextY - candY)
            if (delta < bestAbsDy) {
              bestAbsDy = delta
              bestY = candY
            }
          }

          tryY(0)
          if (cur.widgetKind !== 'iconbox') tryY(12)
          if (viewport.h - cur.origH >= 0) {
            tryY(viewport.h - SCREEN_MARGIN - cur.origH)
          }
          tryY(Math.round(viewport.h / 2 - cur.origH / 2))

          for (const t of snapTargets) {
            if (t.id === cur.widgetId) continue
            const ob = t.box
            tryY(ob.y)
            tryY(ob.y + ob.h - cur.origH)
            tryY(Math.round(ob.y + ob.h / 2 - cur.origH / 2))
            tryY(ob.y + ob.h)
            tryY(ob.y - cur.origH)
            if (Math.max(nextX, ob.x) < Math.min(nextX + cur.origW, ob.x + ob.w) + 80) {
              tryY(ob.y + ob.h + SNAP_GAP)
              tryY(ob.y - SNAP_GAP - cur.origH)
            }
          }
          nextY = bestY
        }

        cur.curX = nextX
        cur.curY = nextY
        el.style.transform = `translate3d(${nextX - cur.origX}px, ${nextY - cur.origY}px, 0)`
        el.style.zIndex = '40'
      } else {
        const maxW = Math.max(240, viewport.w - cur.origX)
        const maxH = Math.max(150, viewport.h - cur.origY)
        let nextW = Math.round(Math.min(maxW, Math.max(240, cur.origW + dx)))
        let nextH = Math.round(Math.min(maxH, Math.max(150, cur.origH + dy)))

        const rawRight = cur.origX + nextW
        let bestResizeDx = SNAP_THRESHOLD + 1
        let snappedRight = rawRight
        const tryRight = (edgeX: number) => {
          const wCand = edgeX - cur.origX
          if (wCand < 240 || wCand > maxW) return
          const delta = Math.abs(rawRight - edgeX)
          if (delta < bestResizeDx) {
            bestResizeDx = delta
            snappedRight = edgeX
          }
        }
        tryRight(viewport.w - SCREEN_MARGIN)

        const rawBottom = cur.origY + nextH
        let bestResizeDy = SNAP_THRESHOLD + 1
        let snappedBottom = rawBottom
        const tryBottom = (edgeY: number) => {
          const hCand = edgeY - cur.origY
          if (hCand < 150 || hCand > maxH) return
          const delta = Math.abs(rawBottom - edgeY)
          if (delta < bestResizeDy) {
            bestResizeDy = delta
            snappedBottom = edgeY
          }
        }
        tryBottom(viewport.h - SCREEN_MARGIN)

        for (const t of snapTargets) {
          if (t.id === cur.widgetId) continue
          const ob = t.box
          tryRight(ob.x + ob.w)
          tryRight(ob.x)
          tryRight(ob.x - SNAP_GAP)
          tryBottom(ob.y + ob.h)
          tryBottom(ob.y)
          tryBottom(ob.y - SNAP_GAP)
        }

        nextW = snappedRight - cur.origX
        nextH = snappedBottom - cur.origY
        cur.curW = nextW
        cur.curH = nextH
        el.style.width = `${nextW}px`
        el.style.height = `${nextH}px`
        el.style.zIndex = '40'
      }
    }

    const onPointerMove = (e: PointerEvent) => {
      lastCursorRef.current = { x: e.clientX, y: e.clientY }
      if (activeTransformRef.current) {
        if ((e.buttons & 1) === 0) {
          finishActiveTransform()
          return
        }
        latestPointerRef.current = { x: e.clientX, y: e.clientY }
        if (transformRafRef.current === null) {
          transformRafRef.current = requestAnimationFrame(applyTransformFrame)
        }
        return
      }
      evaluateHitAt(e.clientX, e.clientY)
    }

    const onMouseLeave = () => {
      if (!activeTransformRef.current && !isCapsuleDragging) {
        sendLayerInteractive(false)
      }
    }

    const onCancelInteractions = () => {
      finishActiveTransform()
      setIsCapsuleDragging(false)
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', finishActiveTransform)
    window.addEventListener('pointercancel', finishActiveTransform)
    window.addEventListener('lostpointercapture', finishActiveTransform)
    window.addEventListener('blur', finishActiveTransform)
    document.addEventListener('mouseleave', onMouseLeave)
    const unsubCancel = window.deskflow.onCancelInteractions(onCancelInteractions)

    return () => {
      if (transformRafRef.current !== null) cancelAnimationFrame(transformRafRef.current)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', finishActiveTransform)
      window.removeEventListener('pointercancel', finishActiveTransform)
      window.removeEventListener('lostpointercapture', finishActiveTransform)
      window.removeEventListener('blur', finishActiveTransform)
      document.removeEventListener('mouseleave', onMouseLeave)
      unsubCancel()
    }
  }, [
    evaluateHitAt,
    finishActiveTransform,
    isCapsuleDragging,
    sendLayerInteractive,
    snapTargets,
    syncDragEdgeHint,
    viewport
  ])

  const handleEdgePeekChange = useCallback(
    (widgetId: string, nextPeeking: boolean) => {
      const existingTimer = edgeHoldTimersRef.current[widgetId]
      if (existingTimer) {
        clearTimeout(existingTimer)
        delete edgeHoldTimersRef.current[widgetId]
      }
      if (nextPeeking) {
        setEdgeShapeHold((prev) => {
          if (!prev[widgetId]) return prev
          const copy = { ...prev }
          delete copy[widgetId]
          return copy
        })
        setPeekingBoxes((prev) => (prev[widgetId] ? prev : { ...prev, [widgetId]: true }))
      } else {
        const cfg = state?.widgets[widgetId]
        const box = cfg?.boxId ? iconBoxById[cfg.boxId] : undefined
        if (cfg && box?.edgeDock) {
          const heldBox = resolveIconBoxBox(cfg, box, viewport, true)
          setEdgeShapeHold((prev) => ({ ...prev, [widgetId]: heldBox }))
          edgeHoldTimersRef.current[widgetId] = setTimeout(() => {
            delete edgeHoldTimersRef.current[widgetId]
            setEdgeShapeHold((prev) => {
              if (!prev[widgetId]) return prev
              const copy = { ...prev }
              delete copy[widgetId]
              return copy
            })
          }, 290)
        }
        setPeekingBoxes((prev) => {
          if (!prev[widgetId]) return prev
          const copy = { ...prev }
          delete copy[widgetId]
          return copy
        })
      }
    },
    [state?.widgets, iconBoxById, viewport]
  )

  const handleUndockEdge = useCallback(
    (widgetId: string, boxId: string) => {
      const cfg = state?.widgets[widgetId]
      const box = iconBoxById[boxId]
      if (!cfg || !box) return

      const existingTimer = edgeHoldTimersRef.current[widgetId]
      if (existingTimer) {
        clearTimeout(existingTimer)
        delete edgeHoldTimersRef.current[widgetId]
      }
      setEdgeShapeHold((prev) => {
        if (!prev[widgetId]) return prev
        const copy = { ...prev }
        delete copy[widgetId]
        return copy
      })
      setPeekingBoxes((prev) => {
        if (!prev[widgetId]) return prev
        const copy = { ...prev }
        delete copy[widgetId]
        return copy
      })

      const expW = Math.max(240, Math.min(box.expandedWidth || 340, viewport.w))
      const expH = Math.max(160, Math.min(box.expandedHeight || 260, viewport.h))
      let nextX = Math.round(Math.max(0, Math.min(cfg.x ?? 40, Math.max(0, viewport.w - expW))))
      let nextY = Math.round(Math.max(0, Math.min(cfg.y ?? 40, Math.max(0, viewport.h - expH))))
      if (box.edgeDock === 'top') nextY = 20
      if (box.edgeDock === 'left') nextX = 20
      if (box.edgeDock === 'right') nextX = Math.max(20, viewport.w - expW - 20)

      setOptimisticBoxes({
        [widgetId]: { x: nextX, y: nextY, w: expW, h: expH }
      })
      window.deskflow.updateWidget(widgetId, {
        x: nextX,
        y: nextY,
        width: expW,
        height: expH
      })
      window.deskflow.updateIconBox(boxId, {
        edgeDock: null,
        collapsed: false,
        expandedWidth: expW,
        expandedHeight: expH
      })
    },
    [state?.widgets, iconBoxById, viewport]
  )

  const startTransform = useCallback(
    (e: React.PointerEvent, cfg: WidgetWindowConfig, mode: 'move' | 'resize') => {
      if (e.button !== 0) return
      e.preventDefault()
      e.stopPropagation()
      try {
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      } catch {
        // ignore if synthetic
      }
      const boxMeta = cfg.kind === 'iconbox' && cfg.boxId ? iconBoxById[cfg.boxId] : undefined
      const box = resolveWidgetBox(cfg)
      const expandedW = Math.max(240, Math.min(boxMeta?.expandedWidth || cfg.width || 340, viewport.w))
      const expandedH = Math.max(
        160,
        Math.min(boxMeta?.expandedHeight || (cfg.height > 80 ? cfg.height : 260), viewport.h)
      )

      const targetEl = widgetElsRef.current.get(cfg.id)
      if (targetEl) targetEl.style.willChange = 'transform'
      sendLayerInteractive(true)
      activeTransformRef.current = {
        widgetId: cfg.id,
        widgetKind: cfg.kind,
        boxId: cfg.boxId,
        origEdgeDock: boxMeta?.edgeDock ?? null,
        expandedW,
        expandedH,
        moved: false,
        mode,
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: box.x,
        origY: box.y,
        origW: box.w,
        origH: box.h,
        curX: box.x,
        curY: box.y,
        curW: box.w,
        curH: box.h
      }
      setIsInteracting(true)
    },
    [iconBoxById, resolveWidgetBox, sendLayerInteractive, viewport.h, viewport.w]
  )

  const handleStartMove = useCallback(
    (e: React.PointerEvent, cfg: WidgetWindowConfig) => startTransform(e, cfg, 'move'),
    [startTransform]
  )
  const handleStartResize = useCallback(
    (e: React.PointerEvent, cfg: WidgetWindowConfig) => startTransform(e, cfg, 'resize'),
    [startTransform]
  )

  if (!state) return null

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-transparent select-none">
      <div
        style={{ top: `${TOP_GUARD_PX}px`, height: `${viewport.h}px` }}
        className="absolute right-0 left-0 overflow-hidden bg-transparent"
      >
        {visibleWidgets.map((cfg) => (
          <CanvasWidgetItem
            key={cfg.id}
            cfg={cfg}
            box={optimisticBoxes[cfg.id] ?? resolveWidgetBox(cfg)}
            isEdgePeeking={Boolean(peekingBoxes[cfg.id])}
            dragEdgeHint={dragEdgeHint?.widgetId === cfg.id ? dragEdgeHint.edge : null}
            animateEdgeBounds={cfg.kind === 'iconbox' && !isInteracting}
            setItemEl={setItemEl}
            onStartMove={handleStartMove}
            onStartResize={handleStartResize}
            onEdgePeekChange={handleEdgePeekChange}
            onUndockEdge={handleUndockEdge}
          />
        ))}

        {showCapsuleHere && (
          <EdgeCapsuleOverlay
            layer={layer}
            viewport={viewport}
            onRectChange={setCapsuleRect}
            onDragStateChange={setIsCapsuleDragging}
          />
        )}
      </div>
    </div>
  )
}

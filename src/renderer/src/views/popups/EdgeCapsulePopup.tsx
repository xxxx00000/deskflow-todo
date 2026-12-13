import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CornerDownLeft,
  GripVertical,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Pin,
  PinOff,
  Plus,
  Sparkles,
  StickyNote,
  Trash2,
  X
} from 'lucide-react'
import { toDateStr } from '@shared/calendarUtils'
import { hexToRgbTuple, type CanvasLayer, type StickyTheme } from '@shared/types'
import { useAppState } from '@renderer/hooks/useAppState'
import { ActionIconButton } from '@renderer/components/ActionIconButton'

const STICKY_DOT_COLORS: Record<StickyTheme, string> = {
  yellow: '#fbbf24',
  mint: '#34d399',
  sky: '#38bdf8',
  pink: '#f472b6',
  slate: '#94a3b8'
}

export interface CapsuleShapeBox {
  x: number
  y: number
  w: number
  h: number
}

interface Props {
  layer: CanvasLayer
  viewport: { w: number; h: number }
  onRectChange: (rect: CapsuleShapeBox | null) => void
  onDragStateChange: (dragging: boolean) => void
}

const HANDLE_W = 24
const DRAWER_EXPANDED_W = 256
const FLOAT_COLLAPSED_W = 204
const FLOAT_EXPANDED_W = 256
const EDGE_SNAP_PX = 28

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

export const EdgeCapsuleOverlay: React.FC<Props> = ({
  layer,
  viewport,
  onRectChange,
  onDragStateChange
}) => {
  const { state, theme } = useAppState()
  const [expanded, setExpanded] = useState(false)
  const [drawerMounted, setDrawerMounted] = useState(false)
  const [animEntered, setAnimEntered] = useState(false)
  const [floatHoldShape, setFloatHoldShape] = useState(false)
  const [inputMode, setInputMode] = useState<'none' | 'task' | 'sticky'>('none')
  const [inputText, setInputText] = useState('')
  const [toast, setToast] = useState('')
  const [isDragging, setIsDragging] = useState(false)

  const drawerContentRef = useRef<HTMLDivElement | null>(null)
  const floatShellRef = useRef<HTMLDivElement | null>(null)
  const floatBodyInnerRef = useRef<HTMLDivElement | null>(null)
  const snapBadgeRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const expandTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const collapseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const closeUnmountTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const enterRafRef = useRef<number | null>(null)
  const floatShapeShrinkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const measuredHeightRef = useRef(210)
  const lastReportedKeyRef = useRef('')
  const [measuredVersion, setMeasuredVersion] = useState(0)
  const [optimisticCap, setOptimisticCap] = useState<{
    dockMode: 'left' | 'right' | 'float'
    yRatio?: number
    floatX?: number
    floatY?: number
  } | null>(null)

  const reportRectDedup = useCallback(
    (box: CapsuleShapeBox | null) => {
      const nextKey = box ? `${box.x},${box.y},${box.w},${box.h}` : 'null'
      if (lastReportedKeyRef.current === nextKey) return
      lastReportedKeyRef.current = nextKey
      onRectChange(box)
    },
    [onRectChange]
  )

  const dragMetaRef = useRef<{
    tracking: boolean
    started: boolean
    pointerId: number
    downClientX: number
    downClientY: number
    originClientX: number
    originClientY: number
    baseX: number
    baseY: number
    curDx: number
    curDy: number
    onTap?: () => void
  } | null>(null)
  const dragRafRef = useRef<number | null>(null)
  const latestMoveRef = useRef<{ cx: number; cy: number } | null>(null)

  const capsule = state?.capsule
  const dockMode = optimisticCap?.dockMode ?? capsule?.dockMode ?? 'right'

  useEffect(() => {
    setOptimisticCap((prev) => (prev === null ? prev : null))
  }, [capsule?.dockMode, capsule?.yRatio, capsule?.floatX, capsule?.floatY])

  const clearHoverTimers = useCallback(() => {
    if (expandTimerRef.current) {
      clearTimeout(expandTimerRef.current)
      expandTimerRef.current = null
    }
    if (collapseTimerRef.current) {
      clearTimeout(collapseTimerRef.current)
      collapseTimerRef.current = null
    }
  }, [])

  // 贴边胶囊优雅弹入/收回生命周期（支持悬停中途逆转，关闭动画播完后再卸载并收缩裁剪区）
  useEffect(() => {
    if (dockMode === 'float' || isDragging) {
      if (closeUnmountTimerRef.current) {
        clearTimeout(closeUnmountTimerRef.current)
        closeUnmountTimerRef.current = null
      }
      if (enterRafRef.current !== null) {
        cancelAnimationFrame(enterRafRef.current)
        enterRafRef.current = null
      }
      setDrawerMounted(false)
      setAnimEntered(false)
      return
    }

    if (expanded) {
      if (closeUnmountTimerRef.current) {
        clearTimeout(closeUnmountTimerRef.current)
        closeUnmountTimerRef.current = null
      }
      setDrawerMounted(true)
      if (enterRafRef.current !== null) cancelAnimationFrame(enterRafRef.current)
      let innerRaf = 0
      enterRafRef.current = requestAnimationFrame(() => {
        innerRaf = requestAnimationFrame(() => {
          setAnimEntered(true)
          enterRafRef.current = null
        })
      })
      return () => {
        if (enterRafRef.current !== null) {
          cancelAnimationFrame(enterRafRef.current)
          enterRafRef.current = null
        }
        if (innerRaf) cancelAnimationFrame(innerRaf)
      }
    }

    if (drawerMounted) {
      if (enterRafRef.current !== null) {
        cancelAnimationFrame(enterRafRef.current)
        enterRafRef.current = null
      }
      setAnimEntered(false)
      closeUnmountTimerRef.current = setTimeout(() => {
        closeUnmountTimerRef.current = null
        setDrawerMounted(false)
      }, 260)
      return () => {
        if (closeUnmountTimerRef.current) {
          clearTimeout(closeUnmountTimerRef.current)
          closeUnmountTimerRef.current = null
        }
      }
    }
    return undefined
  }, [expanded, dockMode, isDragging, drawerMounted])

  // 悬浮模式收起时延后收缩裁剪区，避免展开/收起过渡期间底部或右侧被瞬时切边
  useEffect(() => {
    if (dockMode !== 'float' || isDragging) {
      if (floatShapeShrinkTimerRef.current) {
        clearTimeout(floatShapeShrinkTimerRef.current)
        floatShapeShrinkTimerRef.current = null
      }
      setFloatHoldShape(false)
      return
    }

    if (expanded) {
      if (floatShapeShrinkTimerRef.current) {
        clearTimeout(floatShapeShrinkTimerRef.current)
        floatShapeShrinkTimerRef.current = null
      }
      setFloatHoldShape(true)
      return
    }

    floatShapeShrinkTimerRef.current = setTimeout(() => {
      floatShapeShrinkTimerRef.current = null
      setFloatHoldShape(false)
    }, 290)

    return () => {
      if (floatShapeShrinkTimerRef.current) {
        clearTimeout(floatShapeShrinkTimerRef.current)
        floatShapeShrinkTimerRef.current = null
      }
    }
  }, [dockMode, expanded, isDragging])

  // 使用 ResizeObserver 精确测量含边框的完整 offsetHeight，保障展开/输入/列表变化时裁剪区严格对齐
  useEffect(() => {
    const targetEl =
      dockMode === 'float' || isDragging ? floatShellRef.current : drawerContentRef.current
    if (!targetEl) return
    const syncHeight = () => {
      const h = Math.ceil(targetEl.offsetHeight)
      if (h > 30 && Math.abs(h - measuredHeightRef.current) > 0) {
        measuredHeightRef.current = h
        setMeasuredVersion((v) => v + 1)
      }
    }
    syncHeight()
    const ro = new ResizeObserver(syncHeight)
    ro.observe(targetEl)
    return () => ro.disconnect()
  }, [dockMode, expanded, drawerMounted, isDragging])

  // 网格行高展开动画（250ms）结束后再强制对齐一次容器实际高度
  useEffect(() => {
    const timer = setTimeout(() => {
      const targetEl =
        dockMode === 'float' || isDragging ? floatShellRef.current : drawerContentRef.current
      if (!targetEl) return
      const h = Math.ceil(targetEl.offsetHeight)
      if (h > 30 && h !== measuredHeightRef.current) {
        measuredHeightRef.current = h
        setMeasuredVersion((v) => v + 1)
      }
    }, 290)
    return () => clearTimeout(timer)
  }, [dockMode, expanded, drawerMounted, inputMode, isDragging])

  const getDockedY = useCallback(() => {
    const ratio = optimisticCap?.yRatio ?? capsule?.yRatio ?? 0.36
    return Math.round(clamp(viewport.h * ratio, 12, Math.max(12, viewport.h - 220)))
  }, [optimisticCap?.yRatio, capsule?.yRatio, viewport.h])

  const getFloatAnchor = useCallback(() => {
    const fx = optimisticCap?.floatX ?? capsule?.floatX ?? Math.round(viewport.w * 0.72)
    const fy = optimisticCap?.floatY ?? capsule?.floatY ?? Math.round(viewport.h * 0.28)
    const w = expanded || floatHoldShape ? FLOAT_EXPANDED_W : FLOAT_COLLAPSED_W
    return {
      x: Math.round(clamp(fx, 4, Math.max(4, viewport.w - w - 4))),
      y: Math.round(clamp(fy, 4, Math.max(4, viewport.h - 54)))
    }
  }, [optimisticCap?.floatX, optimisticCap?.floatY, capsule?.floatX, capsule?.floatY, expanded, floatHoldShape, viewport.w, viewport.h])

  const hasCapsule = Boolean(capsule)

  const capsuleNotes = (state?.stickyNotes || [])
    .filter((n) =>
      Boolean(
        n.fromCapsule ||
          n.minimizedToCapsule ||
          n.title === '胶囊速记' ||
          n.title === '胶囊置顶速记' ||
          n.title === '置顶便利贴'
      )
    )
    .sort((a, b) => {
      const aMin = Boolean(a.minimizedToCapsule || !state?.widgets[`sticky:${a.id}`]?.enabled)
      const bMin = Boolean(b.minimizedToCapsule || !state?.widgets[`sticky:${b.id}`]?.enabled)
      if (aMin !== bMin) return aMin ? -1 : 1
      return b.updatedAt.localeCompare(a.updatedAt)
    })

  const minimizedNotes = capsuleNotes.filter((n) =>
    Boolean(n.minimizedToCapsule || !state?.widgets[`sticky:${n.id}`]?.enabled)
  )

  // 同步当前胶囊精确外接矩形到 DesktopCanvas（DesktopCanvas 会统一叠加 3px 透明安全留白）
  useLayoutEffect(() => {
    if (!hasCapsule) {
      reportRectDedup(null)
      return
    }
    if (isDragging) {
      reportRectDedup({ x: 0, y: 0, w: viewport.w, h: viewport.h })
      return
    }

    const computeCurrentBox = (): CapsuleShapeBox => {
      if (dockMode === 'float') {
        const anchor = getFloatAnchor()
        const measuredH = floatShellRef.current ? Math.ceil(floatShellRef.current.offsetHeight) : 44
        const bodyScrollH =
          expanded && floatBodyInnerRef.current ? Math.ceil(floatBodyInnerRef.current.scrollHeight) : 0
        const targetExpandedH = expanded ? Math.max(measuredH, 46 + bodyScrollH) : measuredH
        const w = expanded || floatHoldShape ? FLOAT_EXPANDED_W : FLOAT_COLLAPSED_W
        const h = Math.max(42, targetExpandedH, floatHoldShape ? measuredHeightRef.current : 42)
        return { x: anchor.x, y: anchor.y, w, h }
      }
      const dy = getDockedY()
      if (expanded || drawerMounted) {
        const cardH = Math.max(
          92,
          drawerContentRef.current ? Math.ceil(drawerContentRef.current.offsetHeight) : measuredHeightRef.current
        )
        const clampedY = Math.round(clamp(dy, 8, Math.max(8, viewport.h - cardH - 8)))
        const clipTop = Math.min(Math.max(4, dy), clampedY)
        const clipBottom = Math.max(clampedY + cardH + 4, dy + 78)
        const overshootPad = 12
        return {
          x: dockMode === 'right' ? Math.max(0, viewport.w - DRAWER_EXPANDED_W - overshootPad) : 0,
          y: clipTop,
          w: DRAWER_EXPANDED_W + overshootPad,
          h: Math.max(78, clipBottom - clipTop)
        }
      }
      return {
        x: dockMode === 'right' ? Math.max(0, viewport.w - HANDLE_W) : 0,
        y: Math.max(4, dy),
        w: HANDLE_W,
        h: 78
      }
    }

    reportRectDedup(computeCurrentBox())
  }, [
    hasCapsule,
    dockMode,
    capsule?.yRatio,
    capsule?.floatX,
    capsule?.floatY,
    expanded,
    drawerMounted,
    floatHoldShape,
    isDragging,
    inputMode,
    toast,
    capsuleNotes.length,
    minimizedNotes.length,
    measuredVersion,
    viewport,
    getDockedY,
    getFloatAnchor,
    reportRectDedup
  ])

  useEffect(() => {
    return () => {
      clearHoverTimers()
      if (closeUnmountTimerRef.current) clearTimeout(closeUnmountTimerRef.current)
      if (floatShapeShrinkTimerRef.current) clearTimeout(floatShapeShrinkTimerRef.current)
      if (enterRafRef.current !== null) cancelAnimationFrame(enterRafRef.current)
      if (dragRafRef.current !== null) cancelAnimationFrame(dragRafRef.current)
    }
  }, [clearHoverTimers])

  // 全局 rAF 零重渲染 GPU 跟手拖动引擎
  useEffect(() => {
    const updateSnapBadge = (clientX: number) => {
      const badge = snapBadgeRef.current
      if (!badge) return
      if (clientX <= EDGE_SNAP_PX) {
        badge.textContent = '← 松手贴靠左边缘隐藏'
        badge.style.borderColor = theme.accentHex
      } else if (clientX >= viewport.w - EDGE_SNAP_PX) {
        badge.textContent = '松手贴靠右边缘隐藏 →'
        badge.style.borderColor = theme.accentHex
      } else {
        badge.textContent = '✦ 松手在此处自由悬浮'
        badge.style.borderColor = 'rgba(148, 163, 184, 0.35)'
      }
    }

    const onPointerMove = (e: PointerEvent) => {
      const dm = dragMetaRef.current
      if (!dm || !dm.tracking || e.pointerId !== dm.pointerId) return

      if (!dm.started) {
        const dist = Math.hypot(e.clientX - dm.downClientX, e.clientY - dm.downClientY)
        if (dist <= 4) return
        dm.started = true
        dm.originClientX = e.clientX
        dm.originClientY = e.clientY
        clearHoverTimers()
        if (dockMode === 'float') {
          const anchor = getFloatAnchor()
          dm.baseX = anchor.x
          dm.baseY = anchor.y
        } else {
          const dy = getDockedY()
          dm.baseY = clamp(dy, 4, Math.max(4, viewport.h - 60))
          if (expanded) {
            dm.baseX = dockMode === 'right' ? Math.max(4, viewport.w - FLOAT_EXPANDED_W - 14) : 4
          } else {
            dm.baseX = Math.round(clamp(e.clientX - FLOAT_COLLAPSED_W / 2, 4, viewport.w - FLOAT_COLLAPSED_W - 4))
            dm.baseY = Math.round(clamp(e.clientY - 48 - 20, 4, viewport.h - 48))
          }
        }
        onDragStateChange(true)
        setIsDragging(true)
      }

      latestMoveRef.current = { cx: e.clientX, cy: e.clientY }
      if (dragRafRef.current === null) {
        dragRafRef.current = requestAnimationFrame(() => {
          dragRafRef.current = null
          const cur = dragMetaRef.current
          const pt = latestMoveRef.current
          if (!cur || !cur.started || !pt) return

          const rawNextX = cur.baseX + (pt.cx - cur.originClientX)
          const rawNextY = cur.baseY + (pt.cy - cur.originClientY)
          const shellW = expanded ? FLOAT_EXPANDED_W : FLOAT_COLLAPSED_W
          const nextX = Math.round(clamp(rawNextX, 4, Math.max(4, viewport.w - shellW - 4)))
          const nextY = Math.round(clamp(rawNextY, 4, Math.max(4, viewport.h - 50)))

          cur.curDx = nextX - cur.baseX
          cur.curDy = nextY - cur.baseY

          const el = floatShellRef.current
          if (el) {
            el.style.transform = `translate3d(${cur.curDx}px, ${cur.curDy}px, 0)`
          }
          updateSnapBadge(pt.cx)
        })
      }
    }

    const onPointerUp = (e: PointerEvent) => {
      const dm = dragMetaRef.current
      if (!dm || !dm.tracking || e.pointerId !== dm.pointerId) return
      dragMetaRef.current = null
      if (dragRafRef.current !== null) {
        cancelAnimationFrame(dragRafRef.current)
        dragRafRef.current = null
      }

      if (dm.started) {
        const finalX = dm.baseX + dm.curDx
        const finalY = dm.baseY + dm.curDy
        const el = floatShellRef.current
        if (el) {
          el.style.transform = ''
        }
        const yRatio = Number(clamp(finalY / Math.max(1, viewport.h), 0.04, 0.85).toFixed(4))
        const dropPatch =
          e.clientX <= EDGE_SNAP_PX
            ? { dockMode: 'left' as const, side: 'left' as const, yRatio }
            : e.clientX >= viewport.w - EDGE_SNAP_PX
              ? { dockMode: 'right' as const, side: 'right' as const, yRatio }
              : {
                  dockMode: 'float' as const,
                  floatX: Math.round(finalX),
                  floatY: Math.round(finalY)
                }

        setOptimisticCap(dropPatch)
        setIsDragging(false)
        onDragStateChange(false)
        window.deskflow.updateCapsule(dropPatch)
      } else if (dm.onTap) {
        dm.onTap()
      }
    }

    const abortDrag = () => {
      if (!dragMetaRef.current) return
      dragMetaRef.current = null
      if (dragRafRef.current !== null) {
        cancelAnimationFrame(dragRafRef.current)
        dragRafRef.current = null
      }
      if (floatShellRef.current) {
        floatShellRef.current.style.transform = ''
      }
      setIsDragging(false)
      onDragStateChange(false)
    }

    const onPointerMoveSafe = (e: PointerEvent) => {
      const dm = dragMetaRef.current
      if (dm && dm.tracking && (e.buttons & 1) === 0) {
        onPointerUp(e)
        return
      }
      onPointerMove(e)
    }

    window.addEventListener('pointermove', onPointerMoveSafe)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    window.addEventListener('blur', abortDrag)
    const unsubCancel = window.deskflow.onCancelInteractions(abortDrag)
    return () => {
      window.removeEventListener('pointermove', onPointerMoveSafe)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      window.removeEventListener('blur', abortDrag)
      unsubCancel()
    }
  }, [
    clearHoverTimers,
    dockMode,
    expanded,
    getDockedY,
    getFloatAnchor,
    onDragStateChange,
    theme.accentHex,
    viewport.h,
    viewport.w
  ])

  if (!state || !capsule) return null

  const surfaceRgb = hexToRgbTuple(theme.surfaceHex)
  const accentRgb = hexToRgbTuple(theme.accentHex)
  const isLight = theme.isLight

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2000)
  }

  const openInput = async (mode: 'task' | 'sticky') => {
    clearHoverTimers()
    setExpanded(true)
    setInputMode(mode)
    await window.deskflow.focusLayerWindow(layer)
    setTimeout(() => inputRef.current?.focus(), 60)
  }

  const createCapsuleSticky = async (content = '') => {
    const clean = content.trim()
    await window.deskflow.createStickyNote({
      title: clean ? '胶囊速记' : '桌面便签',
      content: clean,
      alwaysOnTop: Boolean(capsule.alwaysOnTop),
      fromCapsule: true,
      minimizedToCapsule: false
    })
    showToast(clean ? '✓ 已生成速记便签' : '✓ 已新建便签')
  }

  const restoreCapsuleSticky = async (noteId: string) => {
    await window.deskflow.updateStickyNote(noteId, {
      fromCapsule: true,
      minimizedToCapsule: false
    })
    const targetLayer = state.widgets[`sticky:${noteId}`]?.alwaysOnTop ? 'top' : 'bottom'
    window.deskflow.focusLayerWindow(targetLayer)
    showToast('✓ 已展开恢复到桌面')
  }

  const minimizeCapsuleSticky = async (noteId: string) => {
    await window.deskflow.updateStickyNote(noteId, {
      fromCapsule: true,
      minimizedToCapsule: true
    })
    showToast('✓ 已最小化收入胶囊')
  }

  const deleteCapsuleSticky = async (noteId: string) => {
    await window.deskflow.deleteStickyNote(noteId)
    showToast('已永久删除便签')
  }

  const handleSubmitInput = async (e: React.FormEvent) => {
    e.preventDefault()
    const val = inputText.trim()
    if (!val) return

    if (inputMode === 'task') {
      await window.deskflow.upsertTask({
        title: val,
        startDate: toDateStr(new Date()),
        quadrant: 'q2',
        color: 'blue'
      })
      showToast('✓ 已添加待办任务')
    } else if (inputMode === 'sticky') {
      await createCapsuleSticky(val)
    }
    setInputText('')
    setInputMode('none')
  }

  const beginPointerTrack = (e: React.PointerEvent, onTap?: () => void) => {
    if (e.button !== 0) return
    e.stopPropagation()
    dragMetaRef.current = {
      tracking: true,
      started: false,
      pointerId: e.pointerId,
      downClientX: e.clientX,
      downClientY: e.clientY,
      originClientX: e.clientX,
      originClientY: e.clientY,
      baseX: 0,
      baseY: 0,
      curDx: 0,
      curDy: 0,
      onTap
    }
  }

  const scheduleHoverExpand = () => {
    if (dockMode === 'float' || isDragging) return
    clearHoverTimers()
    if (!expanded) {
      expandTimerRef.current = setTimeout(() => {
        expandTimerRef.current = null
        setExpanded(true)
      }, 75)
    }
  }

  const scheduleHoverCollapse = () => {
    if (dockMode === 'float' || isDragging || inputMode !== 'none') return
    clearHoverTimers()
    collapseTimerRef.current = setTimeout(() => {
      collapseTimerRef.current = null
      setExpanded(false)
    }, 300)
  }

  const renderCardBody = (staggerActive = true) => (
    <div className="space-y-1.5 pt-2">
      <div className={`space-y-1.5 ${staggerActive ? 'capsule-stagger-1' : ''}`}>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => openInput('task')}
            style={{
              backgroundColor: `rgba(${accentRgb}, 0.16)`,
              borderColor: `rgba(${accentRgb}, 0.35)`,
              color: theme.accentHex
            }}
            className="ios-press flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold hover:brightness-110"
          >
            <CheckSquare className="h-3.5 w-3.5" />
            <span>+ 新建任务</span>
          </button>

          <button
            type="button"
            onClick={() => window.deskflow.openQuickAdd()}
            className="ios-press rounded-xl border border-slate-500/25 bg-slate-500/10 px-2.5 py-2 text-[11px] font-medium opacity-85 hover:opacity-100"
          >
            完整框
          </button>
        </div>

        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => createCapsuleSticky('')}
            className={`ios-press flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold outline-none ${
              isLight
                ? 'border-amber-600/35 bg-amber-500/15 text-amber-800 hover:bg-amber-500/25'
                : 'border-amber-400/35 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
            }`}
          >
            <StickyNote className="h-3.5 w-3.5" />
            <span>+ 新建便签</span>
          </button>

          <button
            type="button"
            onClick={() => openInput('sticky')}
            className={`ios-press rounded-xl border px-2.5 py-2 text-[11px] font-medium outline-none ${
              isLight
                ? 'border-slate-900/15 bg-slate-900/[0.06] text-slate-700 hover:bg-slate-900/[0.12]'
                : 'border-slate-500/25 bg-slate-500/10 opacity-85 hover:opacity-100'
            }`}
          >
            <Plus className="inline h-3 w-3" /> 速记
          </button>
        </div>
      </div>

      {/* 抽屉式内联输入框 */}
      <div
        style={{ transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)' }}
        className={`grid transition-[grid-template-rows,opacity] duration-250 ${
          inputMode !== 'none' ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <form
            onSubmit={handleSubmitInput}
            style={{ transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)' }}
            className={`space-y-1.5 border-t border-slate-500/20 pt-2 transition-[transform,opacity] duration-250 ${
              inputMode !== 'none' ? 'translate-y-0 opacity-100' : '-translate-y-1 opacity-0'
            }`}
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold opacity-85">
                {inputMode === 'sticky' ? '快速新建便签' : '快速新建今日待办'}
              </span>
              <button
                type="button"
                onClick={() => setInputMode('none')}
                className="rounded p-0.5 opacity-60 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              <input
                ref={inputRef}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={inputMode === 'sticky' ? '输入内容回车生成便签...' : '输入任务回车保存...'}
                className={`min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:border-sky-400 ${
                  isLight
                    ? 'border-slate-900/15 bg-white/85 text-slate-900 placeholder:text-slate-400'
                    : 'border-slate-500/30 bg-black/25 text-slate-100 placeholder:text-slate-400'
                }`}
              />
              <button
                type="submit"
                style={{
                  backgroundColor: theme.accentHex,
                  color: isLight ? '#fff' : '#090d16'
                }}
                className="ios-press rounded-lg p-1.5 font-bold"
              >
                <CornerDownLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* 胶囊便签收纳区（支持展开恢复与直接删除） */}
      {capsuleNotes.length > 0 && (
        <div
          className={`space-y-1.5 border-t border-slate-500/20 pt-2 ${
            staggerActive ? 'capsule-stagger-2' : ''
          }`}
        >
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-semibold opacity-85">胶囊便签收纳</span>
            <span
              className={`font-mono ${
                isLight ? 'font-semibold text-amber-800' : 'text-amber-300'
              }`}
            >
              {minimizedNotes.length > 0
                ? `${minimizedNotes.length} 张已收纳`
                : `共 ${capsuleNotes.length} 张`}
            </span>
          </div>

          <div className={capsuleNotes.length > 4 ? 'max-h-36 space-y-1 overflow-y-auto pr-0.5' : 'space-y-1'}>
            {capsuleNotes.map((n, idx) => {
              const isMin = Boolean(n.minimizedToCapsule || !state.widgets[`sticky:${n.id}`]?.enabled)
              const preview = n.content.trim().split('\n')[0] || '空白便签'
              const dotHex = STICKY_DOT_COLORS[n.theme] || '#fbbf24'
              const tipPos = idx > 0 && idx === capsuleNotes.length - 1 ? 'top' : 'bottom'

              return (
                <div
                  key={n.id}
                  onClick={() => (isMin ? restoreCapsuleSticky(n.id) : minimizeCapsuleSticky(n.id))}
                  className={`ios-press flex cursor-pointer items-center justify-between gap-1.5 rounded-xl border px-2 py-1.5 text-[11px] transition ${
                    isMin
                      ? isLight
                        ? 'border-amber-600/35 bg-amber-500/14 hover:bg-amber-500/22'
                        : 'border-amber-400/35 bg-amber-500/12 hover:bg-amber-500/20'
                      : isLight
                        ? 'border-slate-900/12 bg-slate-900/[0.04] hover:bg-slate-900/[0.08]'
                        : 'border-slate-500/20 bg-slate-500/8 hover:bg-slate-500/15'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span
                      style={{ backgroundColor: dotHex }}
                      className="h-2 w-2 shrink-0 rounded-full"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span className="truncate font-semibold">{n.title || '桌面便签'}</span>
                        <span
                          className={`shrink-0 rounded px-1 py-0.2 text-[9px] ${
                            isMin
                              ? isLight
                                ? 'bg-amber-700/15 font-semibold text-amber-900'
                                : 'bg-amber-500/22 font-semibold text-amber-200'
                              : isLight
                                ? 'bg-slate-900/10 font-medium text-slate-700'
                                : 'bg-slate-500/25 font-medium text-slate-200'
                          }`}
                        >
                          {isMin ? '已收纳' : '桌面中'}
                        </span>
                      </div>
                      <div
                        style={{ color: theme.textSecondaryHex }}
                        className="truncate text-[10px]"
                      >
                        {preview}
                      </div>
                    </div>
                  </div>

                  <div
                    className="flex shrink-0 items-center gap-0.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ActionIconButton
                      tip={isMin ? '展开恢复到桌面' : '最小化收入胶囊'}
                      tipPosition={tipPos}
                      onClick={() =>
                        isMin ? restoreCapsuleSticky(n.id) : minimizeCapsuleSticky(n.id)
                      }
                      className={`rounded p-1 transition ${
                        isMin
                          ? isLight
                            ? 'text-amber-900 hover:bg-amber-600/20'
                            : 'text-amber-300 hover:bg-amber-500/25'
                          : isLight
                            ? 'text-slate-700 hover:bg-slate-900/12'
                            : 'text-slate-200 hover:bg-white/15'
                      }`}
                    >
                      {isMin ? (
                        <Maximize2 className="h-3 w-3" />
                      ) : (
                        <Minimize2 className="h-3 w-3" />
                      )}
                    </ActionIconButton>

                    <ActionIconButton
                      tip="永久删除此便签"
                      tipPosition={tipPos}
                      onClick={() => deleteCapsuleSticky(n.id)}
                      className={`rounded p-1 transition ${
                        isLight
                          ? 'text-slate-600 hover:bg-rose-500/15 hover:text-rose-700'
                          : 'text-slate-300 hover:bg-rose-500/25 hover:text-rose-300'
                      }`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </ActionIconButton>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`pt-0.5 text-center text-[11px] font-semibold ${
            isLight ? 'text-emerald-700' : 'text-emerald-400'
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  )

  // ========== 1. 自由悬浮灵动胶囊 / 拖动实时态（单一圆角一体容器，零黑框零阴影） ==========
  if (dockMode === 'float' || isDragging) {
    const anchor = isDragging
      ? {
          x: dragMetaRef.current?.baseX ?? getFloatAnchor().x,
          y: dragMetaRef.current?.baseY ?? getFloatAnchor().y
        }
      : getFloatAnchor()
    const isCardOpen = expanded && !isDragging
    const showBody = isCardOpen

    return (
      <div
        ref={floatShellRef}
        data-no-drag="true"
        style={{
          left: `${anchor.x}px`,
          top: `${anchor.y}px`,
          width: isCardOpen ? `${FLOAT_EXPANDED_W}px` : `${FLOAT_COLLAPSED_W}px`,
          backgroundColor: `rgba(${surfaceRgb}, 0.96)`,
          borderColor: `rgba(${accentRgb}, 0.45)`,
          color: theme.textPrimaryHex,
          boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.14)',
          transitionProperty: isDragging ? 'none' : 'width, border-color',
          transitionDuration: '240ms',
          transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className="pointer-events-auto absolute z-50 overflow-hidden rounded-2xl border px-2.5 py-2"
      >
        {/* 顶栏（兼紧凑态悬浮胶囊本体，按住即可 60fps 全屏自由拖动，轻点展开） */}
        <div className="flex items-center justify-between gap-1">
          <div
            onPointerDown={(e) =>
              beginPointerTrack(e, () => {
                setExpanded((v) => !v)
              })
            }
            className="flex min-w-0 flex-1 cursor-grab items-center gap-1.5 py-0.5 text-xs font-bold active:cursor-grabbing"
          >
            <GripVertical className="h-3.5 w-3.5 shrink-0 opacity-55" />
            <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: theme.accentHex }} />
            <span className="truncate">{isCardOpen ? '快捷小胶囊' : '速记胶囊'}</span>
            {!isCardOpen && minimizedNotes.length > 0 && (
              <span className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-amber-500 px-1 font-mono text-[9px] font-bold leading-none text-slate-950">
                {minimizedNotes.length > 9 ? '9+' : minimizedNotes.length}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-0.5" onPointerDown={(e) => e.stopPropagation()}>
            {!isCardOpen && !isDragging && (
              <>
                <ActionIconButton
                  tip="快速新建任务"
                  onClick={() => openInput('task')}
                  className="rounded-lg p-1 transition hover:bg-white/10"
                >
                  <CheckSquare style={{ color: theme.accentHex }} className="h-3.5 w-3.5" />
                </ActionIconButton>
                <ActionIconButton
                  tip="一键新建便签"
                  onClick={() => createCapsuleSticky('')}
                  className="rounded-lg p-1 text-amber-400 transition hover:bg-white/10"
                >
                  <StickyNote className="h-3.5 w-3.5" />
                </ActionIconButton>
              </>
            )}

            {isCardOpen && (
              <>
                <ActionIconButton
                  tip={capsule.alwaysOnTop ? '已置顶（点击取消）' : '开启置顶'}
                  onClick={() =>
                    window.deskflow.updateCapsule({ alwaysOnTop: !capsule.alwaysOnTop })
                  }
                  className={`rounded-md p-1 transition ${
                    capsule.alwaysOnTop
                      ? 'bg-sky-500/20 text-sky-400'
                      : 'opacity-65 hover:bg-slate-500/15 hover:opacity-100'
                  }`}
                >
                  {capsule.alwaysOnTop ? (
                    <Pin className="h-3.5 w-3.5" />
                  ) : (
                    <PinOff className="h-3.5 w-3.5" />
                  )}
                </ActionIconButton>
                <ActionIconButton
                  tip="打开主控制台"
                  onClick={() => window.deskflow.openMainWindow()}
                  className="rounded-md p-1 opacity-70 hover:bg-slate-500/15 hover:opacity-100"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </ActionIconButton>
              </>
            )}

            {!isDragging && (
              <ActionIconButton
                tip={isCardOpen ? '收起胶囊' : '展开功能面板'}
                onClick={() => {
                  if (isCardOpen) {
                    setInputMode('none')
                    setExpanded(false)
                  } else {
                    setExpanded(true)
                  }
                }}
                className="rounded-lg p-1 opacity-75 transition hover:bg-white/10 hover:opacity-100"
              >
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-240 ${
                    isCardOpen ? 'rotate-180' : ''
                  }`}
                />
              </ActionIconButton>
            )}
          </div>
        </div>

        {/* 灵动展开功能区（单一容器自然高度平滑展开，绝无多容器闪烁） */}
        <div
          style={{ transitionTimingFunction: 'cubic-bezier(0.22, 1.1, 0.36, 1)' }}
          className={`grid transition-[grid-template-rows,opacity] duration-260 ${
            showBody ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
          }`}
        >
          <div ref={floatBodyInnerRef} className="overflow-hidden">
            {renderCardBody(showBody)}
          </div>
        </div>

        {/* 拖动磁吸状态栏（直接改写 DOM ref，零重渲染） */}
        {isDragging && (
          <div
            ref={snapBadgeRef}
            className="mt-1.5 rounded-full border px-2 py-0.5 text-center text-[10px] font-semibold opacity-90"
          >
            ✦ 松手在此处自由悬浮
          </div>
        )}
      </div>
    )
  }

  // ========== 2. 贴边胶囊（收起态窄把与展开态整卡同层优雅弹簧衔接，零硬切与黑边） ==========
  const isRight = dockMode === 'right'
  const dockedY = getDockedY()
  const handleTop = Math.max(4, dockedY)
  const cardInsetHighlight = isLight
    ? 'inset 0 1px 0 rgba(255, 255, 255, 0.84)'
    : 'inset 0 1px 0 rgba(255, 255, 255, 0.16)'

  const expandedCardH = Math.max(
    92,
    drawerContentRef.current ? Math.ceil(drawerContentRef.current.offsetHeight) : measuredHeightRef.current
  )
  const effectiveDockedY = Math.round(
    clamp(dockedY, 8, Math.max(8, viewport.h - expandedCardH - 8))
  )
  const originY = clamp(
    Math.round(handleTop + 39 - effectiveDockedY),
    18,
    Math.max(18, expandedCardH - 18)
  )

  return (
    <div
      data-no-drag="true"
      onPointerEnter={scheduleHoverExpand}
      onPointerLeave={scheduleHoverCollapse}
      className="pointer-events-none absolute inset-0 z-50"
    >
      {/* 贴边收起窄把（随展开渐隐微缩，悬停时亮条灵敏延展） */}
      <div
        style={{
          top: `${handleTop}px`,
          ...(isRight ? { right: 0 } : { left: 0 }),
          pointerEvents: animEntered ? 'none' : 'auto'
        }}
        className="absolute z-40"
      >
        <button
          type="button"
          onPointerDown={(e) =>
            beginPointerTrack(e, () => {
              clearHoverTimers()
              setExpanded(true)
            })
          }
          style={{
            width: `${HANDLE_W}px`,
            height: '78px',
            backgroundColor: `rgba(${surfaceRgb}, 0.96)`,
            borderColor: `rgba(${accentRgb}, 0.52)`,
            boxShadow: cardInsetHighlight,
            opacity: animEntered ? 0 : 1,
            transform: animEntered
              ? `translate3d(${isRight ? '8px' : '-8px'}, 0, 0) scale(0.9)`
              : 'translate3d(0, 0, 0) scale(1)'
          }}
          className={`capsule-handle-transition group/handle ios-press flex cursor-grab flex-col items-center justify-center gap-1 border outline-none focus:outline-none active:cursor-grabbing ${
            isRight ? 'rounded-l-2xl border-r-0' : 'rounded-r-2xl border-l-0'
          }`}
        >
          <span
            style={{ backgroundColor: theme.accentHex }}
            className={`w-1 rounded-full transition-all duration-200 ${
              minimizedNotes.length > 0
                ? 'h-4 group-hover/handle:h-5'
                : 'h-6 group-hover/handle:h-8'
            }`}
          />
          {isRight ? (
            <ChevronLeft
              className="h-3 w-3 transition-transform duration-200 group-hover/handle:-translate-x-0.5"
              style={{ color: theme.accentHex }}
            />
          ) : (
            <ChevronRight
              className="h-3 w-3 transition-transform duration-200 group-hover/handle:translate-x-0.5"
              style={{ color: theme.accentHex }}
            />
          )}
          {minimizedNotes.length > 0 && (
            <span className="flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-amber-500 px-0.5 font-mono text-[9px] font-bold leading-none text-slate-950">
              {minimizedNotes.length > 9 ? '9+' : minimizedNotes.length}
            </span>
          )}
        </button>
      </div>

      {/* 贴边展开灵动抽屉（以窄把圆心为变换锚点，支持弹性过冲与中途丝滑回弹） */}
      {drawerMounted && (
        <div
          style={{
            top: `${effectiveDockedY}px`,
            ...(isRight ? { right: 0 } : { left: 0 })
          }}
          className={`absolute z-50 ${animEntered ? 'pointer-events-auto' : 'pointer-events-none'}`}
        >
          <div
            ref={drawerContentRef}
            style={{
              width: `${DRAWER_EXPANDED_W}px`,
              backgroundColor: `rgba(${surfaceRgb}, 0.97)`,
              borderColor: `rgba(${accentRgb}, 0.52)`,
              color: theme.textPrimaryHex,
              boxShadow: cardInsetHighlight,
              transformOrigin: `${isRight ? '100%' : '0%'} ${originY}px`,
              transform: animEntered
                ? 'translate3d(0, 0, 0) scale(1)'
                : `translate3d(${isRight ? '72%' : '-72%'}, 0, 0) scale(0.86, 0.78)`,
              opacity: animEntered ? 1 : 0
            }}
            className={`border p-3 outline-none ${
              animEntered ? 'capsule-spring-drawer' : 'capsule-spring-exit'
            } ${isRight ? 'rounded-l-2xl border-r-0' : 'rounded-r-2xl border-l-0'}`}
          >
            <div className="flex items-center justify-between border-b border-slate-500/20 pb-2">
              <div
                onPointerDown={(e) => beginPointerTrack(e)}
                className="flex flex-1 cursor-grab items-center gap-1.5 py-0.5 text-xs font-bold active:cursor-grabbing"
              >
                <GripVertical className="h-3.5 w-3.5 opacity-55" />
                <Sparkles className="h-3.5 w-3.5" style={{ color: theme.accentHex }} />
                <span>快捷小胶囊</span>
              </div>

              <div className="flex items-center gap-0.5">
                <ActionIconButton
                  tip={capsule.alwaysOnTop ? '已置顶（点击取消）' : '开启置顶'}
                  onClick={() => window.deskflow.updateCapsule({ alwaysOnTop: !capsule.alwaysOnTop })}
                  className={`ios-press rounded-md p-1 ${
                    capsule.alwaysOnTop
                      ? 'bg-sky-500/20 text-sky-400'
                      : 'opacity-65 hover:bg-slate-500/15 hover:opacity-100'
                  }`}
                >
                  {capsule.alwaysOnTop ? <Pin className="h-3.5 w-3.5" /> : <PinOff className="h-3.5 w-3.5" />}
                </ActionIconButton>

                <ActionIconButton
                  tip="打开主控制台"
                  onClick={() => window.deskflow.openMainWindow()}
                  className="ios-press rounded-md p-1 opacity-70 hover:bg-slate-500/15 hover:opacity-100"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </ActionIconButton>

                <ActionIconButton
                  tip="收起贴边隐藏"
                  onClick={() => {
                    clearHoverTimers()
                    setInputMode('none')
                    setExpanded(false)
                  }}
                  className="ios-press rounded-md p-1 opacity-70 hover:bg-slate-500/15 hover:opacity-100"
                >
                  {isRight ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
                </ActionIconButton>
              </div>
            </div>

            {renderCardBody(true)}
          </div>
        </div>
      )}
    </div>
  )
}

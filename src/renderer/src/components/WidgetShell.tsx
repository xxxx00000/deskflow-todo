import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  ChevronUp,
  EyeOff,
  Ghost,
  GripHorizontal,
  LayoutGrid,
  Lock,
  Pin,
  SlidersHorizontal,
  Unlock,
  X
} from 'lucide-react'
import { hexToRgbTuple, type IconBoxEdgeDock } from '@shared/types'
import { useAppState } from '@renderer/hooks/useAppState'
import { ActionIconButton } from './ActionIconButton'
import { IosSwitch } from './IosControls'

interface WidgetShellProps {
  widgetId: string
  heading: string
  icon: React.ReactNode
  /** 便签组件可传入专属色卡背景 RGB */
  surfaceRgb?: string
  forceDarkText?: boolean
  /** 卷帘收起态（如 42px 高度收纳盒）使用紧凑内边距并隐藏缩放角 */
  compactBody?: boolean
  /** 贴合屏幕边缘方向，扁平化对应侧圆角与边框 */
  flushEdge?: IconBoxEdgeDock | null
  /** 窄竖条收起态隐藏顶部悬停小把手与操作条，避免遮挡文字 */
  hideOverlayControls?: boolean
  onStartMove?: (e: React.PointerEvent) => void
  onStartResize?: (e: React.PointerEvent) => void
  children: React.ReactNode
}

export const WidgetShell: React.FC<WidgetShellProps> = ({
  widgetId,
  heading,
  icon,
  surfaceRgb,
  forceDarkText = false,
  compactBody = false,
  flushEdge = null,
  hideOverlayControls = false,
  onStartMove,
  onStartResize,
  children
}) => {
  const { state, runtime, theme } = useAppState()
  const [isHovered, setIsHovered] = useState(false)
  const [menuExpanded, setMenuExpanded] = useState(false)
  const [showPopover, setShowPopover] = useState(false)

  const cfg = state?.widgets[widgetId]
  const currentSliderVal = cfg
    ? cfg.opacityMode === 'background'
      ? Math.round(cfg.bgOpacity * 100)
      : Math.round(cfg.windowOpacity * 100)
    : 82

  const [localSlider, setLocalSlider] = useState<number | null>(null)
  const sliderRafRef = useRef<number | null>(null)

  useEffect(() => {
    setLocalSlider(null)
  }, [cfg?.opacityMode, currentSliderVal])

  useEffect(() => {
    return () => {
      if (sliderRafRef.current !== null) cancelAnimationFrame(sliderRafRef.current)
    }
  }, [])

  useEffect(() => {
    if (!showPopover) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowPopover(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showPopover])

  if (!state || !cfg) {
    return null
  }

  const useDarkText = forceDarkText || theme.isLight
  const baseRgb = surfaceRgb || hexToRgbTuple(theme.surfaceHex)
  const accentRgb = hexToRgbTuple(theme.accentHex)
  const accent2Rgb = hexToRgbTuple(theme.secondaryAccentHex)
  const borderRgb =
    theme.variant === 'cyber'
      ? accentRgb
      : useDarkText
        ? '15, 23, 42'
        : '255, 255, 255'

  const primaryText = forceDarkText ? '#1e293b' : theme.textPrimaryHex
  const secondaryText = forceDarkText ? '#475569' : theme.textSecondaryHex

  const displaySliderVal = localSlider ?? currentSliderVal
  const bgAlpha =
    cfg.opacityMode === 'background'
      ? localSlider !== null
        ? localSlider / 100
        : cfg.bgOpacity
      : 0.94
  const rootOpacity =
    cfg.opacityMode === 'window'
      ? localSlider !== null
        ? localSlider / 100
        : cfg.windowOpacity
      : 1
  const isTempUnlocked = runtime.altTempUnlockActive && (cfg.clickThrough || cfg.lockPosition)

  // 状态栏在「已开启鼠标穿透」或「鼠标移出组件」时自动隐藏；开启位置锁定时仍保留顶部悬停微胶囊把手（可随时调透明度、置顶/置底或解锁，仅禁止拖拽/缩放）
  const showCorner =
    !hideOverlayControls &&
    ((isHovered && !cfg.clickThrough) ||
      showPopover ||
      menuExpanded ||
      (isHovered && isTempUnlocked) ||
      (cfg.clickThrough && runtime.altTempUnlockActive))

  const showFullBar = showCorner && (menuExpanded || showPopover || isTempUnlocked)
  const canDragMove =
    (!cfg.lockPosition || runtime.altTempUnlockActive) &&
    (!cfg.clickThrough || runtime.altTempUnlockActive)

  // 透明 SetWindowRgn 桌面组件严禁向圆角外渲染外部阴影（否则会被矩形系统裁剪区切成直角黑影），仅保留圆角内高光描边
  const specularRim = useDarkText
    ? 'inset 0 1px 0 rgba(255, 255, 255, 0.82), inset 0 -1px 0 rgba(15, 23, 42, 0.06)'
    : 'inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 0 -1px 0 rgba(0, 0, 0, 0.28)'
  const boxShadow = isTempUnlocked
    ? `inset 0 0 0 2px rgba(34, 211, 238, 0.85), ${specularRim}`
    : theme.glowIntensity > 0
      ? `inset 0 0 ${Math.round(theme.glowIntensity * 18)}px rgba(${accentRgb}, ${(
          theme.glowIntensity * 0.22
        ).toFixed(2)}), ${specularRim}`
      : specularRim

  const handleRootPointerDown = (e: React.PointerEvent) => {
    if (!canDragMove || !onStartMove || e.button !== 0) return
    const target = e.target as HTMLElement | null
    if (
      target?.closest('button, input, textarea, select, a, label, [draggable="true"], [data-no-drag]')
    ) {
      return
    }
    onStartMove(e)
  }

  const resolvedRadius =
    flushEdge === 'top'
      ? `0 0 ${theme.borderRadius}px ${theme.borderRadius}px`
      : flushEdge === 'left'
        ? `0 ${theme.borderRadius}px ${theme.borderRadius}px 0`
        : flushEdge === 'right'
          ? `${theme.borderRadius}px 0 0 ${theme.borderRadius}px`
          : `${theme.borderRadius}px`

  const flushBorderClass =
    flushEdge === 'top'
      ? 'border-t-0'
      : flushEdge === 'left'
        ? 'border-l-0'
        : flushEdge === 'right'
          ? 'border-r-0'
          : ''

  return (
    <div
      onPointerDown={handleRootPointerDown}
      onPointerEnter={() => setIsHovered(true)}
      onPointerLeave={() => {
        setIsHovered(false)
        if (!showPopover) {
          setMenuExpanded(false)
        }
      }}
      style={
        {
          opacity: rootOpacity,
          backgroundColor: `rgba(${baseRgb}, ${bgAlpha})`,
          borderRadius: resolvedRadius,
          borderColor: isTempUnlocked
            ? '#22d3ee'
            : cfg.alwaysOnTop
              ? `rgba(${accentRgb}, 0.55)`
              : `rgba(${borderRgb}, ${theme.borderAlpha})`,
          color: primaryText,
          boxShadow,
          '--df-accent': theme.accentHex,
          '--df-accent-rgb': accentRgb,
          '--df-accent-2': theme.secondaryAccentHex,
          '--df-accent-2-rgb': accent2Rgb,
          '--df-text': primaryText,
          '--df-muted': secondaryText,
          '--df-surface-rgb': baseRgb
        } as React.CSSProperties
      }
      className={`widget-mount-in group relative flex h-full w-full flex-col overflow-hidden border ${flushBorderClass} transition-[box-shadow,border-color,border-radius] duration-200 ${
        theme.monoNumbers ? 'tabular-nums' : ''
      }`}
    >
      {/* 风格化背景质感层（极简/科技网格/手账纸纹） */}
      {theme.variant === 'cyber' && (
        <>
          <div className="cyber-grid-bg pointer-events-none absolute inset-0 opacity-75" />
          <span
            style={{ borderColor: theme.accentHex }}
            className="pointer-events-none absolute top-0 left-0 h-3 w-3 border-t-2 border-l-2"
          />
          <span
            style={{ borderColor: theme.accentHex }}
            className="pointer-events-none absolute top-0 right-0 h-3 w-3 border-t-2 border-r-2"
          />
          <span
            style={{ borderColor: theme.accentHex }}
            className="pointer-events-none absolute bottom-0 left-0 h-3 w-3 border-b-2 border-l-2"
          />
          <span
            style={{ borderColor: theme.accentHex }}
            className="pointer-events-none absolute right-0 bottom-0 h-3 w-3 border-r-2 border-b-2"
          />
        </>
      )}
      {theme.variant === 'paper' && !surfaceRgb && (
        <div className="paper-grain-bg pointer-events-none absolute inset-0 opacity-80" />
      )}

      {/* 顶部正中超窄微胶囊把手（点击才展开，绝不悬浮覆盖组件内部任何按钮；锁定位置时仍可点击调透明度/置顶/解锁） */}
      {showCorner && !showFullBar && (
        <div data-no-drag="true" className="absolute top-0.5 left-1/2 z-30 -translate-x-1/2">
          <ActionIconButton
            tip={
              cfg.lockPosition
                ? '位置已锁定 · 点击展开控制栏（可调透明度/置顶/解锁）'
                : '点击展开组件控制栏（按住组件空白处可直接拖动）'
            }
            onClick={() => setMenuExpanded(true)}
            className={`flex items-center gap-1 rounded-full border px-2 py-0.5 transition hover:scale-105 ${
              useDarkText
                ? 'border-slate-900/15 bg-white/95 text-slate-700 hover:bg-white'
                : 'border-white/15 bg-slate-900/95 text-slate-200 hover:bg-slate-800'
            }`}
          >
            {cfg.alwaysOnTop && <Pin className="h-2.5 w-2.5 text-cyan-400" />}
            {cfg.lockPosition && <Lock className="h-2.5 w-2.5 text-amber-400" />}
            <GripHorizontal className="h-3 w-3" />
          </ActionIconButton>
        </div>
      )}

      {/* 展开态：流式内嵌顶栏（层级高于遮罩，自然下推内容区，100% 零遮挡内部按钮） */}
      {showFullBar && (
        <div
          data-no-drag="true"
          className={`relative z-[35] flex shrink-0 items-center justify-between gap-1 border-b px-2.5 py-1 ${
            useDarkText
              ? 'border-slate-900/10 bg-slate-900/[0.04] text-slate-800'
              : 'border-white/12 bg-black/25 text-slate-100'
          }`}
        >
          <div
            onPointerDown={canDragMove ? onStartMove : undefined}
            className={`flex min-w-0 items-center gap-1 pr-1 ${
              canDragMove ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
            }`}
          >
            {canDragMove && <GripHorizontal className="h-3.5 w-3.5 shrink-0 opacity-55" />}
            <span className="shrink-0">{icon}</span>
            <span className="truncate text-[10px] font-semibold">{heading}</span>
            {isTempUnlocked && (
              <span className="shrink-0 rounded bg-cyan-500/25 px-1 py-0.5 text-[9px] font-semibold text-cyan-400">
                Alt 解锁
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            <ActionIconButton
              tip={cfg.alwaysOnTop ? '窗口置顶：已开启（点击取消）' : '窗口置顶（浮于所有软件上方）'}
              onClick={() =>
                window.deskflow.updateWidget(widgetId, { alwaysOnTop: !cfg.alwaysOnTop })
              }
              className={`rounded-md p-1 transition ${
                cfg.alwaysOnTop
                  ? 'bg-cyan-500/25 text-cyan-300'
                  : 'opacity-65 hover:bg-slate-500/15 hover:opacity-100'
              }`}
            >
              <Pin className="h-3.5 w-3.5" />
            </ActionIconButton>

            <ActionIconButton
              tip={cfg.pinToBottom ? '桌面置底：已开启' : '开启桌面置底'}
              onClick={() => window.deskflow.updateWidget(widgetId, { pinToBottom: !cfg.pinToBottom })}
              className={`rounded-md p-1 transition ${
                cfg.pinToBottom
                  ? 'bg-sky-500/20 text-sky-400'
                  : 'opacity-65 hover:bg-slate-500/15 hover:opacity-100'
              }`}
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
            </ActionIconButton>

            <ActionIconButton
              tip={
                cfg.lockPosition
                  ? '解锁位置与大小'
                  : '锁定位置与大小（仍可悬停顶部呼出控制栏）'
              }
              onClick={() =>
                window.deskflow.updateWidget(widgetId, { lockPosition: !cfg.lockPosition })
              }
              className={`rounded-md p-1 transition ${
                cfg.lockPosition
                  ? 'bg-amber-500/20 text-amber-400'
                  : 'opacity-65 hover:bg-slate-500/15 hover:opacity-100'
              }`}
            >
              {cfg.lockPosition ? (
                <Lock className="h-3.5 w-3.5" />
              ) : (
                <Unlock className="h-3.5 w-3.5" />
              )}
            </ActionIconButton>

            <ActionIconButton
              tip={cfg.clickThrough ? '关闭鼠标穿透' : '鼠标穿透（按住 Alt 临时恢复）'}
              onClick={() =>
                window.deskflow.updateWidget(widgetId, { clickThrough: !cfg.clickThrough })
              }
              className={`rounded-md p-1 transition ${
                cfg.clickThrough
                  ? 'bg-violet-500/25 text-violet-300'
                  : 'opacity-65 hover:bg-slate-500/15 hover:opacity-100'
              }`}
            >
              <Ghost className="h-3.5 w-3.5" />
            </ActionIconButton>

            <ActionIconButton
              tip="调节透明度与演示隐私"
              onClick={() => setShowPopover((v) => !v)}
              className={`rounded-md p-1 transition ${
                showPopover
                  ? 'bg-emerald-500/25 text-emerald-400'
                  : 'opacity-65 hover:bg-slate-500/15 hover:opacity-100'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </ActionIconButton>

            <ActionIconButton
              tip="打开主控制台"
              onClick={() => window.deskflow.openMainWindow('widgets')}
              className="rounded-md p-1 opacity-65 transition hover:bg-slate-500/15 hover:opacity-100"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </ActionIconButton>

            <ActionIconButton
              tip="隐藏此桌面组件"
              onClick={() => window.deskflow.updateWidget(widgetId, { enabled: false })}
              className="rounded-md p-1 opacity-65 transition hover:bg-rose-500/20 hover:text-rose-400 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </ActionIconButton>

            <ActionIconButton
              tip="收起控制栏"
              onClick={() => {
                setMenuExpanded(false)
                setShowPopover(false)
              }}
              className="rounded-md p-1 opacity-65 transition hover:bg-slate-500/15 hover:opacity-100"
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </ActionIconButton>
          </div>
        </div>
      )}

      {/* 透明度与演示防社死弹出微调面板 */}
      {showPopover && (
        <>
          <div
            data-no-drag="true"
            onPointerDown={(e) => {
              e.stopPropagation()
              setShowPopover(false)
            }}
            onClick={(e) => {
              e.stopPropagation()
              setShowPopover(false)
            }}
            className="fixed inset-0 z-30"
          />
          <div
            data-no-drag="true"
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              boxShadow:
                '0 18px 42px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.22)'
            }}
            className={`ios-pop-in absolute top-9 right-2 z-40 max-h-[calc(100%-2.75rem)] w-60 overflow-y-auto rounded-2xl border p-3 ${
              useDarkText
                ? 'border-slate-300/90 bg-white/98 text-slate-800'
                : 'border-white/18 bg-slate-900/98 text-slate-100'
            }`}
          >
            <div className="mb-2 flex items-center justify-between gap-2 text-[11px] font-semibold">
              <span>组件透明度调节</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-sky-400">{displaySliderVal}%</span>
                <button
                  type="button"
                  onClick={() => setShowPopover(false)}
                  className={`ios-press flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    useDarkText
                      ? 'bg-sky-500/12 text-sky-700 hover:bg-sky-500/20'
                      : 'bg-sky-500/20 text-sky-300 hover:bg-sky-500/30'
                  }`}
                >
                  完成
                  <X className="h-2.5 w-2.5" />
                </button>
              </div>
            </div>

            <div className="mb-2.5 grid grid-cols-2 gap-1 rounded-full bg-slate-500/15 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => window.deskflow.updateWidget(widgetId, { opacityMode: 'background' })}
                className={`ios-press rounded-full py-1 transition ${
                  cfg.opacityMode === 'background'
                    ? 'bg-sky-500 font-medium text-white shadow-xs'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                仅背景透明
              </button>
              <button
                type="button"
                onClick={() => window.deskflow.updateWidget(widgetId, { opacityMode: 'window' })}
                className={`ios-press rounded-full py-1 transition ${
                  cfg.opacityMode === 'window'
                    ? 'bg-sky-500 font-medium text-white shadow-xs'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                整体透明
              </button>
            </div>

            <input
              type="range"
              min={cfg.opacityMode === 'background' ? 5 : 18}
              max={100}
              value={displaySliderVal}
              onChange={(e) => {
                const pct = Number(e.target.value)
                setLocalSlider(pct)
                if (sliderRafRef.current !== null) cancelAnimationFrame(sliderRafRef.current)
                sliderRafRef.current = requestAnimationFrame(() => {
                  sliderRafRef.current = null
                  const ratio = pct / 100
                  if (cfg.opacityMode === 'background') {
                    window.deskflow.updateWidget(widgetId, { bgOpacity: ratio })
                  } else {
                    window.deskflow.updateWidget(widgetId, { windowOpacity: ratio })
                  }
                })
              }}
              className="ios-slider mb-2.5 w-full"
            />

            <div className="flex items-center justify-between gap-2 border-t border-slate-500/20 pt-2 text-[11px]">
              <span className="flex items-center gap-1 opacity-85">
                <EyeOff className="h-3 w-3 text-amber-400" />
                投屏演示模式时隐藏
              </span>
              <IosSwitch
                checked={cfg.hideInPresentation}
                onChange={(val) =>
                  window.deskflow.updateWidget(widgetId, { hideInPresentation: val })
                }
                accentHex={theme.accentHex}
              />
            </div>
          </div>
        </>
      )}

      {/* 组件主体内容（空白处按住可直接拖动，无顶栏遮挡） */}
      <div
        className={
          compactBody
            ? flushEdge === 'left' || flushEdge === 'right'
              ? 'relative z-10 min-h-0 flex-1 overflow-hidden px-0.5 py-2'
              : 'relative z-10 min-h-0 flex-1 overflow-hidden px-3 py-1.5'
            : 'relative z-10 min-h-0 flex-1 overflow-auto p-3'
        }
      >
        {children}
      </div>

      {/* 右下角隐形缩放手柄 */}
      {showCorner && canDragMove && !compactBody && onStartResize && (
        <div
          data-no-drag="true"
          onPointerDown={onStartResize}
          className="absolute right-1 bottom-1 z-30 h-3.5 w-3.5 cursor-nwse-resize rounded-br opacity-60 transition hover:opacity-100"
        >
          <svg viewBox="0 0 12 12" className="h-full w-full fill-none stroke-current stroke-[1.6]">
            <path d="M10 4L4 10M10 8L8 10" />
          </svg>
        </div>
      )}
    </div>
  )
}

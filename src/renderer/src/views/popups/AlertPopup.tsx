import React, { useEffect, useRef, useState } from 'react'
import {
  AlarmClock,
  BellRing,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  SkipForward,
  Timer,
  X
} from 'lucide-react'
import { QUADRANT_META, hexToRgbTuple } from '@shared/types'
import { useAppState } from '@renderer/hooks/useAppState'
import { ActionIconButton } from '@renderer/components/ActionIconButton'
import { renderHabitIcon } from '@renderer/views/widgets/HabitWidget'

function isBrightHex(hex: string): boolean {
  const c = hex.replace('#', '')
  if (c.length !== 6) return false
  const r = parseInt(c.slice(0, 2), 16)
  const g = parseInt(c.slice(2, 4), 16)
  const b = parseInt(c.slice(4, 6), 16)
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62
}

/** 使用原生 Web Audio API 合成轻柔双音提示铃声，零外部音频资源依赖 */
function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new AudioCtx()
    const now = ctx.currentTime

    const notes = [587.33, 880] // D5 -> A5 清脆双音
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + i * 0.14)
      gain.gain.setValueAtTime(0.001, now + i * 0.14)
      gain.gain.exponentialRampToValueAtTime(0.16, now + i * 0.14 + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.45)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + i * 0.14)
      osc.stop(now + i * 0.14 + 0.48)
    })
  } catch {
    // ignore audio restriction
  }
}

export const AlertPopup: React.FC = () => {
  const { state, theme, isLight } = useAppState()
  const [idx, setIdx] = useState(0)
  const lastTopAlertIdRef = useRef<string>('')

  const alerts = state?.alerts || []
  const safeIdx = alerts.length > 0 ? Math.min(idx, alerts.length - 1) : 0
  const current = alerts[safeIdx]

  useEffect(() => {
    if (!current || !state) return
    if (lastTopAlertIdRef.current !== current.id) {
      lastTopAlertIdRef.current = current.id
      if (state.settings.soundEnabled) {
        playGentleChime()
      }
    }
  }, [current?.id, state?.settings.soundEnabled])

  if (!state || !current) {
    return null
  }

  const isTask = current.sourceType === 'task'
  const isPomodoro = current.sourceType === 'pomodoro'
  const primaryHex = isTask ? theme.accentHex : theme.secondaryAccentHex
  const surfaceRgb = hexToRgbTuple(theme.surfaceHex)
  const accentRgb = hexToRgbTuple(primaryHex)
  const accent2Rgb = hexToRgbTuple(theme.secondaryAccentHex)
  const onPrimaryText = isBrightHex(primaryHex) ? '#090d16' : '#ffffff'
  const subtleBtnCls = isLight
    ? 'border-slate-900/12 bg-slate-900/[0.05] text-slate-700 hover:bg-slate-900/[0.12]'
    : 'border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]'

  return (
    <div className="h-screen w-screen bg-transparent px-1 pt-[52px] pb-1 select-none">
      <div
        style={
          {
            backgroundColor: `rgba(${surfaceRgb}, 0.97)`,
            borderColor: `rgba(${accentRgb}, 0.52)`,
            borderRadius: `${theme.borderRadius}px`,
            color: theme.textPrimaryHex,
            boxShadow: isLight
              ? 'inset 0 1px 0 rgba(255, 255, 255, 0.85)'
              : 'inset 0 1px 0 rgba(255, 255, 255, 0.18)',
            '--df-accent': theme.accentHex,
            '--df-accent-rgb': hexToRgbTuple(theme.accentHex),
            '--df-accent-2': theme.secondaryAccentHex,
            '--df-accent-2-rgb': accent2Rgb
          } as React.CSSProperties
        }
        className="ios-pop-in relative flex h-[290px] w-full flex-col justify-between overflow-hidden border p-4"
      >
        {theme.variant === 'cyber' && (
          <div className="cyber-grid-bg pointer-events-none absolute inset-0 opacity-65" />
        )}
        {theme.variant === 'paper' && (
          <div className="paper-grain-bg pointer-events-none absolute inset-0 opacity-80" />
        )}

        {/* 顶部栏（可拖动） */}
        <div
          className={`app-drag relative z-10 flex items-center justify-between border-b pb-2.5 ${
            isLight ? 'border-slate-900/10' : 'border-white/10'
          }`}
        >
          <div className="flex items-center gap-2">
            <span
              style={{
                backgroundColor: `rgba(${accentRgb}, 0.18)`,
                color: primaryHex
              }}
              className="flex h-7 w-7 items-center justify-center rounded-xl"
            >
              {isTask ? (
                <BellRing className="h-4 w-4 animate-pulse" />
              ) : isPomodoro ? (
                <Timer className="h-4 w-4 animate-pulse" />
              ) : (
                renderHabitIcon(current.habitIcon || 'droplet', 'h-4 w-4')
              )}
            </span>
            <div>
              <div style={{ color: primaryHex }} className="text-xs font-bold tracking-wide">
                {isTask ? '待办任务强提醒' : isPomodoro ? '番茄专注达成提醒' : '健康习惯定时提醒'}
              </div>
              <div style={{ color: theme.textSecondaryHex }} className="text-[10px]">
                置顶提醒窗
              </div>
            </div>
          </div>

          <div className="app-no-drag flex items-center gap-1">
            {alerts.length > 1 && (
              <div
                className={`mr-1 flex items-center gap-0.5 rounded-lg px-1.5 py-0.5 text-[11px] ${
                  isLight ? 'bg-slate-900/8 text-slate-700' : 'bg-white/10 text-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setIdx((i) => (i - 1 + alerts.length) % alerts.length)}
                  className="p-0.5 opacity-75 hover:opacity-100"
                >
                  <ChevronLeft className="h-3 w-3" />
                </button>
                <span>
                  {safeIdx + 1}/{alerts.length}
                </span>
                <button
                  type="button"
                  onClick={() => setIdx((i) => (i + 1) % alerts.length)}
                  className="p-0.5 opacity-75 hover:opacity-100"
                >
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            )}

            <ActionIconButton
              tip="我知道了（关闭此提醒）"
              onClick={() => window.deskflow.dismissAlert(current.id)}
              className={`rounded-lg p-1 transition ${
                isLight ? 'text-slate-500 hover:bg-slate-900/10' : 'text-slate-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              <X className="h-4 w-4" />
            </ActionIconButton>
          </div>
        </div>

        {/* 主体内容 */}
        <div className="relative z-10 my-auto py-3">
          <div className="flex items-center gap-2">
            {isTask && current.quadrant && (
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                  QUADRANT_META[current.quadrant].badgeClass
                }`}
              >
                {QUADRANT_META[current.quadrant].shortLabel}
              </span>
            )}
            <h3 style={{ color: theme.textPrimaryHex }} className="truncate text-base font-bold">
              {current.title}
            </h3>
          </div>
          <p
            style={{ color: theme.textSecondaryHex }}
            className="mt-1.5 line-clamp-2 text-xs leading-relaxed"
          >
            {current.subtitle}
          </p>
        </div>

        {/* 底部操作闭环按钮 */}
        {isTask ? (
          <div
            className={`app-no-drag relative z-10 space-y-2 border-t pt-2.5 ${
              isLight ? 'border-slate-900/10' : 'border-white/10'
            }`}
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await window.deskflow.toggleTask(current.sourceId)
                  await window.deskflow.dismissAlert(current.id)
                }}
                style={{
                  backgroundColor: primaryHex,
                  color: onPrimaryText
                }}
                className="ios-press flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition hover:brightness-110"
              >
                <CheckCircle2 className="h-4 w-4" />
                直接标记已完成
              </button>
              <button
                type="button"
                onClick={() => window.deskflow.dismissAlert(current.id)}
                className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${subtleBtnCls}`}
              >
                知道了
              </button>
            </div>

            <div className="flex items-center justify-between gap-1.5 text-[11px]">
              <span style={{ color: theme.textSecondaryHex }} className="flex items-center gap-1">
                <AlarmClock className="h-3.5 w-3.5" />
                稍后提醒：
              </span>
              {[
                { min: 5, label: '5 分钟后' },
                { min: 15, label: '15 分钟后' },
                { min: 60, label: '1 小时后' }
              ].map((s) => (
                <button
                  key={s.min}
                  type="button"
                  onClick={() =>
                    window.deskflow.snoozeTaskAlert(current.id, current.sourceId, s.min)
                  }
                  className={`rounded-lg border px-2.5 py-1 transition ${subtleBtnCls}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        ) : isPomodoro ? (
          <div
            className={`app-no-drag relative z-10 flex items-center gap-2 border-t pt-3 ${
              isLight ? 'border-slate-900/10' : 'border-white/10'
            }`}
          >
            <button
              type="button"
              onClick={() => window.deskflow.dismissAlert(current.id)}
              style={{
                backgroundColor: primaryHex,
                color: onPrimaryText
              }}
              className="ios-press flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition hover:brightness-110"
            >
              <CheckCircle2 className="h-4 w-4" />
              开始休息 / 知道了
            </button>
          </div>
        ) : (
          <div
            className={`app-no-drag relative z-10 flex items-center gap-2 border-t pt-3 ${
              isLight ? 'border-slate-900/10' : 'border-white/10'
            }`}
          >
            <button
              type="button"
              onClick={() => window.deskflow.checkInHabit(current.sourceId)}
              style={{
                backgroundColor: primaryHex,
                color: onPrimaryText
              }}
              className="ios-press flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition hover:brightness-110"
            >
              <CheckCircle2 className="h-4 w-4" />
              已完成打卡（开启下一轮）
            </button>

            <button
              type="button"
              onClick={() => window.deskflow.deferHabit(current.sourceId, 10)}
              className={`flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs transition ${subtleBtnCls}`}
            >
              <AlarmClock className="h-3.5 w-3.5 text-amber-400" />
              推迟10分
            </button>

            <ActionIconButton
              tip="跳过本次并重置下一周期"
              tipPosition="top"
              onClick={() => window.deskflow.deferHabit(current.sourceId)}
              className={`flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs transition ${subtleBtnCls}`}
            >
              <SkipForward className="h-3.5 w-3.5" />
              跳过
            </ActionIconButton>
          </div>
        )}
      </div>
    </div>
  )
}

import React, { useEffect, useState } from 'react'
import { Briefcase, Coffee, PartyPopper, Settings2, Sparkles } from 'lucide-react'
import {
  computeWorktimeSnapshot,
  formatDurationHms,
  toDateStr
} from '@shared/calendarUtils'
import { WidgetShell } from '@renderer/components/WidgetShell'
import { ActionIconButton } from '@renderer/components/ActionIconButton'
import { useAppState } from '@renderer/hooks/useAppState'

interface Props {
  widgetId: string
  onStartMove?: (e: React.PointerEvent) => void
  onStartResize?: (e: React.PointerEvent) => void
}

export const WorktimeWidget: React.FC<Props> = ({ widgetId, onStartMove, onStartResize }) => {
  const { state, isLight, theme } = useAppState()
  const [now, setNow] = useState(() => new Date())
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  if (!state) return null

  const cfg = state.workday
  const snap = computeWorktimeSnapshot(cfg, now)
  const todayStr = toDateStr(now)
  const currentOverride =
    cfg.todayOverride?.date === todayStr ? cfg.todayOverride.mode : 'auto'

  const phaseBadge = () => {
    switch (snap.phase) {
      case 'working':
        return (
          <span
            style={{
              backgroundColor: 'rgba(var(--df-accent-rgb), 0.16)',
              color: theme.accentHex
            }}
            className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
          >
            专注搬砖中
          </span>
        )
      case 'lunch-break':
        return (
          <span className="flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-400">
            <Coffee className="h-3 w-3" />
            午休充能中
          </span>
        )
      case 'off-work':
        return (
          <span className="flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
            <PartyPopper className="h-3 w-3" />
            到点下班啦
          </span>
        )
      case 'before-work':
        return (
          <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-400">
            尚未到岗
          </span>
        )
      case 'rest-day':
        return (
          <span className="flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
            <Sparkles className="h-3 w-3" />
            今日休息日
          </span>
        )
    }
  }

  return (
    <WidgetShell
      widgetId={widgetId}
      heading="上班时间与下班进度"
      icon={<Briefcase className="h-3.5 w-3.5" style={{ color: theme.accentHex }} />}
      onStartMove={onStartMove}
      onStartResize={onStartResize}
    >
      <div className="flex h-full flex-col">
        {/* 内部极简头栏 */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-3.5 w-1 shrink-0 rounded-full"
              style={{ backgroundColor: theme.accentHex }}
            />
            <span className="truncate text-[12px] font-bold">
              {cfg.startTime} – {cfg.endTime}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {phaseBadge()}
            <ActionIconButton
              tip="配置上下班与午休时间"
              onClick={() => setEditing((v) => !v)}
              className={`rounded-md p-1 transition ${
                editing
                  ? 'bg-sky-500/25 text-sky-400'
                  : 'opacity-65 hover:bg-slate-500/15 hover:opacity-100'
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" />
            </ActionIconButton>
          </div>
        </div>

        {editing ? (
          <div className="space-y-2 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-0.5">
                <span className="text-[10px] opacity-70">上班时间</span>
                <input
                  type="time"
                  value={cfg.startTime}
                  onChange={(e) => window.deskflow.updateWorkday({ startTime: e.target.value })}
                  className="rounded border border-slate-500/25 bg-slate-950/20 px-2 py-1 text-xs outline-none"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[10px] opacity-70">下班时间</span>
                <input
                  type="time"
                  value={cfg.endTime}
                  onChange={(e) => window.deskflow.updateWorkday({ endTime: e.target.value })}
                  className="rounded border border-slate-500/25 bg-slate-950/20 px-2 py-1 text-xs outline-none"
                />
              </label>
            </div>

            <div className="flex items-center justify-between text-[11px]">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={cfg.deductLunch}
                  onChange={(e) =>
                    window.deskflow.updateWorkday({ deductLunch: e.target.checked })
                  }
                  className="accent-cyan-500"
                />
                <span>扣除午休时段</span>
              </label>
              {cfg.deductLunch && (
                <div className="flex items-center gap-1">
                  <input
                    type="time"
                    value={cfg.lunchStart}
                    onChange={(e) => window.deskflow.updateWorkday({ lunchStart: e.target.value })}
                    className="rounded border border-slate-500/25 bg-slate-950/20 px-1 py-0.5 text-[10px]"
                  />
                  <span>~</span>
                  <input
                    type="time"
                    value={cfg.lunchEnd}
                    onChange={(e) => window.deskflow.updateWorkday({ lunchEnd: e.target.value })}
                    className="rounded border border-slate-500/25 bg-slate-950/20 px-1 py-0.5 text-[10px]"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-500/20 pt-1.5 text-[11px]">
              <span className="opacity-75">今日状态：</span>
              <select
                value={currentOverride}
                onChange={(e) =>
                  window.deskflow.updateWorkday({
                    todayOverride: {
                      date: todayStr,
                      mode: e.target.value as 'auto' | 'work' | 'rest'
                    }
                  })
                }
                className={`rounded border px-1.5 py-0.5 text-[10px] ${
                  isLight
                    ? 'border-slate-900/15 bg-white text-slate-800'
                    : 'border-white/15 bg-slate-800 text-slate-100'
                }`}
              >
                <option value="auto">按默认工作日识别</option>
                <option value="work">今日调休上班</option>
                <option value="rest">今日休假/休息</option>
              </select>
            </div>
          </div>
        ) : snap.phase === 'rest-day' ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
            <div className="text-sm font-semibold">今天不用打卡上班，好好享受生活吧！</div>
            <button
              type="button"
              onClick={() =>
                window.deskflow.updateWorkday({
                  todayOverride: { date: todayStr, mode: 'work' }
                })
              }
              className="rounded-md bg-slate-500/15 px-2.5 py-1 text-[10px] opacity-75 hover:opacity-100"
            >
              若今日调休补班，点击切换为工作日
            </button>
          </div>
        ) : (
          <div className="flex flex-1 flex-col justify-between">
            <div className="grid grid-cols-2 gap-2">
              <div
                className={`rounded-xl border px-2.5 py-2 ${
                  isLight
                    ? 'border-slate-900/10 bg-slate-900/[0.03]'
                    : 'border-white/10 bg-white/[0.04]'
                }`}
              >
                <div style={{ color: theme.textSecondaryHex }} className="text-[10px]">
                  已上班时长
                </div>
                <div
                  style={{ color: theme.accentHex }}
                  className="mt-0.5 font-mono text-sm font-bold tabular-nums"
                >
                  {formatDurationHms(snap.workedSeconds)}
                </div>
              </div>

              <div
                className={`rounded-xl border px-2.5 py-2 ${
                  isLight
                    ? 'border-slate-900/10 bg-slate-900/[0.03]'
                    : 'border-white/10 bg-white/[0.04]'
                }`}
              >
                <div style={{ color: theme.textSecondaryHex }} className="text-[10px]">
                  {snap.phase === 'off-work'
                    ? '今日延时工作'
                    : snap.phase === 'before-work'
                      ? '距离上班还有'
                      : '距离下班还有'}
                </div>
                <div
                  style={{
                    color:
                      snap.phase === 'off-work' ? '#f59e0b' : theme.secondaryAccentHex
                  }}
                  className="mt-0.5 font-mono text-sm font-bold tabular-nums"
                >
                  {snap.phase === 'off-work'
                    ? formatDurationHms(snap.overtimeSeconds)
                    : snap.phase === 'before-work'
                      ? formatDurationHms(snap.untilStartSeconds)
                      : formatDurationHms(snap.remainingSeconds)}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span style={{ color: theme.textSecondaryHex }} className="truncate">
                  {cfg.motto || '下班进度'}
                </span>
                <span
                  style={{ color: theme.accentHex }}
                  className="font-mono font-bold tabular-nums"
                >
                  {snap.progressPercent.toFixed(1)}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-500/20 p-0.5">
                <div
                  style={{
                    width: `${snap.progressPercent}%`,
                    backgroundImage: `linear-gradient(90deg, ${theme.accentHex}, ${theme.secondaryAccentHex})`
                  }}
                  className="h-full rounded-full transition-all duration-500"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </WidgetShell>
  )
}

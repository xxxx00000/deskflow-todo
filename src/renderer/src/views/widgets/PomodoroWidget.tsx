import React, { useEffect, useState } from 'react'
import { Pause, Play, RotateCcw, Timer } from 'lucide-react'
import { WidgetShell } from '@renderer/components/WidgetShell'
import { ActionIconButton } from '@renderer/components/ActionIconButton'
import { useAppState } from '@renderer/hooks/useAppState'

interface Props {
  widgetId: string
  onStartMove?: (e: React.PointerEvent) => void
  onStartResize?: (e: React.PointerEvent) => void
}

export const PomodoroWidget: React.FC<Props> = ({ widgetId, onStartMove, onStartResize }) => {
  const { state, isLight, theme } = useAppState()
  const pomo = state?.pomodoro
  const [mode, setMode] = useState<'work' | 'break'>('work')
  const [running, setRunning] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(() => (pomo?.workMinutes || 25) * 60)

  const targetMinutes = mode === 'work' ? pomo?.workMinutes || 25 : pomo?.breakMinutes || 5

  useEffect(() => {
    if (!running) {
      setSecondsLeft(targetMinutes * 60)
    }
  }, [targetMinutes, mode])

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false)
          const linkedTitle = state?.tasks.find((t) => t.id === pomo?.linkedTaskId)?.title
          window.deskflow.completePomodoroSession(mode, linkedTitle)
          return targetMinutes * 60
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [running, mode, targetMinutes, pomo?.linkedTaskId, state?.tasks])

  if (!state || !pomo) return null

  const activeTasks = state.tasks.filter((t) => !t.completed)
  const totalSec = Math.max(60, targetMinutes * 60)
  const progressPct = Math.min(100, Math.max(0, ((totalSec - secondsLeft) / totalSec) * 100))

  const mins = Math.floor(secondsLeft / 60)
  const secs = secondsLeft % 60

  const switchMode = (nextMode: 'work' | 'break') => {
    setRunning(false)
    setMode(nextMode)
    const m = nextMode === 'work' ? pomo.workMinutes : pomo.breakMinutes
    setSecondsLeft(m * 60)
  }

  return (
    <WidgetShell
      widgetId={widgetId}
      heading="专注番茄钟"
      icon={<Timer className="h-3.5 w-3.5" style={{ color: theme.accentHex }} />}
      onStartMove={onStartMove}
      onStartResize={onStartResize}
    >
      <div className="flex h-full flex-col justify-between gap-2">
        {/* 顶栏：模式切换与今日番茄数 */}
        <div className="flex items-center justify-between gap-2">
          <div
            className={`flex rounded-lg p-0.5 text-[10px] ${
              isLight ? 'bg-slate-900/8' : 'bg-white/8'
            }`}
          >
            <button
              type="button"
              onClick={() => switchMode('work')}
              style={
                mode === 'work'
                  ? { backgroundColor: theme.accentHex, color: isLight ? '#fff' : '#090d16' }
                  : undefined
              }
              className={`rounded-md px-2 py-0.5 transition ${
                mode === 'work' ? 'font-bold shadow-sm' : 'opacity-65 hover:opacity-100'
              }`}
            >
              专注 {pomo.workMinutes}m
            </button>
            <button
              type="button"
              onClick={() => switchMode('break')}
              style={
                mode === 'break'
                  ? {
                      backgroundColor: theme.secondaryAccentHex,
                      color: isLight ? '#fff' : '#090d16'
                    }
                  : undefined
              }
              className={`rounded-md px-2 py-0.5 transition ${
                mode === 'break' ? 'font-bold shadow-sm' : 'opacity-65 hover:opacity-100'
              }`}
            >
              休息 {pomo.breakMinutes}m
            </button>
          </div>

          <span
            style={{ color: theme.secondaryAccentHex }}
            className="text-[11px] font-semibold"
          >
            今日 {pomo.todayCount} 番茄
          </span>
        </div>

        {/* 核心倒计时与操作 */}
        <div className="flex items-center justify-between gap-3">
          <div
            style={{ color: mode === 'work' ? theme.textPrimaryHex : theme.secondaryAccentHex }}
            className="font-mono text-3xl font-black tracking-tight tabular-nums leading-none"
          >
            {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              style={{
                backgroundColor: mode === 'work' ? theme.accentHex : theme.secondaryAccentHex,
                color: isLight ? '#fff' : '#090d16'
              }}
              className="flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition hover:brightness-110"
            >
              {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{running ? '暂停' : '开始'}</span>
            </button>
            <ActionIconButton
              tip="重置当前计时"
              onClick={() => {
                setRunning(false)
                setSecondsLeft(targetMinutes * 60)
              }}
              className="rounded-xl bg-slate-500/15 p-1.5 opacity-75 hover:opacity-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </ActionIconButton>
          </div>
        </div>

        {/* 进度条 */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-500/20">
          <div
            style={{
              width: `${progressPct}%`,
              backgroundImage: `linear-gradient(90deg, ${theme.accentHex}, ${theme.secondaryAccentHex})`
            }}
            className="h-full rounded-full transition-all duration-500"
          />
        </div>

        {/* 关联待办任务选择 + 时长微调 */}
        <div className="flex items-center gap-1.5 text-[11px]">
          <select
            value={pomo.linkedTaskId || ''}
            onChange={(e) =>
              window.deskflow.updatePomodoro({ linkedTaskId: e.target.value || undefined })
            }
            className={`min-w-0 flex-1 truncate rounded-lg border px-2 py-1 text-[11px] outline-none ${
              isLight
                ? 'border-slate-900/12 bg-white/80 text-slate-800'
                : 'border-white/12 bg-slate-900/75 text-slate-100'
            }`}
          >
            <option value="">自由专注（未关联任务）</option>
            {activeTasks.map((t) => (
              <option key={t.id} value={t.id}>
                专注：{t.title}
              </option>
            ))}
          </select>

          <input
            type="number"
            min={1}
            max={120}
            value={mode === 'work' ? pomo.workMinutes : pomo.breakMinutes}
            onChange={(e) => {
              const v = Math.max(1, Math.min(120, Number(e.target.value) || 25))
              window.deskflow.updatePomodoro(
                mode === 'work' ? { workMinutes: v } : { breakMinutes: v }
              )
            }}
            className={`w-12 rounded-lg border px-1.5 py-1 text-center font-mono text-[11px] outline-none ${
              isLight
                ? 'border-slate-900/12 bg-white/80 text-slate-800'
                : 'border-white/12 bg-slate-900/75 text-slate-100'
            }`}
          />
        </div>
      </div>
    </WidgetShell>
  )
}

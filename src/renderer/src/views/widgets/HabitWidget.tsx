import React, { useState } from 'react'
import {
  Activity,
  AlarmClock,
  Check,
  Coffee,
  Droplets,
  Edit3,
  Eye,
  HeartHandshake,
  Minus,
  Plus,
  Sparkles,
  Trash2,
  X
} from 'lucide-react'
import { formatDurationHms } from '@shared/calendarUtils'
import type { HabitIcon, HabitItem, HabitMode } from '@shared/types'
import { WidgetShell } from '@renderer/components/WidgetShell'
import { ActionIconButton } from '@renderer/components/ActionIconButton'
import { IosSwitch } from '@renderer/components/IosControls'
import { useAppState, useHabitTicks } from '@renderer/hooks/useAppState'

const HABIT_MODE_OPTIONS: Array<{ mode: HabitMode; label: string }> = [
  { mode: 'countdown', label: '按倒计时' },
  { mode: 'schedule', label: '按时间段' },
  { mode: 'count', label: '按次数' }
]

export function renderHabitIcon(icon: HabitIcon, className = 'h-4 w-4') {
  switch (icon) {
    case 'droplet':
      return <Droplets className={`${className} text-sky-400`} />
    case 'activity':
      return <Activity className={`${className} text-emerald-400`} />
    case 'eye':
      return <Eye className={`${className} text-violet-400`} />
    case 'coffee':
      return <Coffee className={`${className} text-amber-400`} />
    default:
      return <Sparkles className={`${className} text-pink-400`} />
  }
}

interface Props {
  widgetId: string
  onStartMove?: (e: React.PointerEvent) => void
  onStartResize?: (e: React.PointerEvent) => void
}

export const HabitWidget: React.FC<Props> = ({ widgetId, onStartMove, onStartResize }) => {
  const { state, isLight, theme } = useAppState()
  const habitTicks = useHabitTicks()

  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [icon, setIcon] = useState<HabitIcon>('droplet')
  const [mode, setMode] = useState<HabitMode>('countdown')
  const [intervalMinutes, setIntervalMinutes] = useState(45)
  const [dailyTarget, setDailyTarget] = useState(8)
  const [activeStart, setActiveStart] = useState('09:00')
  const [activeEnd, setActiveEnd] = useState('18:30')
  const [pauseInLunch, setPauseInLunch] = useState(true)
  const [scheduleTimes, setScheduleTimes] = useState<string[]>(['09:30', '14:30', '17:30'])
  const [newSlotTime, setNewSlotTime] = useState('11:00')

  if (!state) return null

  const openCreateForm = () => {
    setEditingId(null)
    setTitle('')
    setIcon('droplet')
    setMode('countdown')
    setIntervalMinutes(45)
    setDailyTarget(8)
    setActiveStart('09:00')
    setActiveEnd('18:30')
    setPauseInLunch(true)
    setScheduleTimes(['09:30', '14:30', '17:30'])
    setNewSlotTime('11:00')
    setFormOpen(true)
  }

  const openEditForm = (habit: HabitItem) => {
    setEditingId(habit.id)
    setTitle(habit.title)
    setIcon(habit.icon)
    setMode(habit.mode ?? 'countdown')
    setIntervalMinutes(habit.intervalMinutes)
    setDailyTarget(habit.dailyTarget)
    setActiveStart(habit.activeStart || '09:00')
    setActiveEnd(habit.activeEnd || '18:30')
    setPauseInLunch(habit.pauseInLunch)
    setScheduleTimes(
      habit.scheduleTimes && habit.scheduleTimes.length > 0
        ? [...habit.scheduleTimes].sort()
        : ['09:30', '14:30', '17:30']
    )
    setNewSlotTime('11:00')
    setFormOpen(true)
  }

  const handleAddSlot = () => {
    const clean = newSlotTime.trim()
    if (!/^\d{2}:\d{2}$/.test(clean)) return
    setScheduleTimes((prev) => [...new Set([...prev, clean])].sort())
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    const normalizedSlots = [...new Set(scheduleTimes.filter((t) => /^\d{2}:\d{2}$/.test(t)))].sort()
    window.deskflow.upsertHabit({
      id: editingId || undefined,
      title: title.trim(),
      icon,
      mode,
      intervalMinutes: Math.max(1, intervalMinutes),
      dailyTarget: Math.max(1, dailyTarget),
      activeStart,
      activeEnd,
      pauseInLunch,
      scheduleTimes: mode === 'schedule' ? normalizedSlots : undefined
    })
    setFormOpen(false)
    setEditingId(null)
    setTitle('')
  }

  const inputSurfaceCls = isLight
    ? 'border-slate-900/15 bg-white/85 text-slate-900 placeholder:text-slate-400'
    : 'border-white/15 bg-slate-950/35 text-slate-100 placeholder:text-slate-400'

  return (
    <WidgetShell
      widgetId={widgetId}
      heading="健康与运动习惯"
      icon={<HeartHandshake className="h-3.5 w-3.5" style={{ color: theme.secondaryAccentHex }} />}
      onStartMove={onStartMove}
      onStartResize={onStartResize}
    >
      <div className="flex h-full flex-col">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="h-3.5 w-1 rounded-full"
              style={{ backgroundColor: theme.secondaryAccentHex }}
            />
            <span className="text-[13px] font-bold tracking-tight">
              {formOpen ? (editingId ? '编辑习惯' : '新增习惯') : '健康习惯打卡'}
            </span>
          </div>

          <ActionIconButton
            tip={formOpen ? '返回习惯列表' : '新增健康习惯（倒计时 / 定点时段 / 按次数）'}
            onClick={() => (formOpen ? setFormOpen(false) : openCreateForm())}
            className="rounded-md p-1 opacity-75 hover:bg-slate-500/15 hover:opacity-100"
          >
            {formOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          </ActionIconButton>
        </div>

        {formOpen ? (
          <form onSubmit={handleSubmit} className="min-h-0 flex-1 space-y-2 overflow-auto pr-0.5 text-xs">
            {/* 习惯模式切换 */}
            <div
              className={`grid grid-cols-3 gap-1 rounded-xl p-0.5 text-[11px] ${
                isLight ? 'bg-slate-900/[0.06]' : 'bg-white/[0.06]'
              }`}
            >
              {HABIT_MODE_OPTIONS.map((opt) => {
                const active = mode === opt.mode
                return (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() => setMode(opt.mode)}
                    style={
                      active
                        ? {
                            backgroundColor: theme.secondaryAccentHex,
                            color: isLight ? '#fff' : '#090d16'
                          }
                        : undefined
                    }
                    className={`ios-press rounded-lg py-1 font-semibold transition ${
                      active ? '' : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>

            <div className="flex gap-1.5">
              <select
                value={icon}
                onChange={(e) => setIcon(e.target.value as HabitIcon)}
                className={`rounded-lg border px-2 py-1 text-xs outline-none ${
                  isLight
                    ? 'border-slate-900/15 bg-white text-slate-800'
                    : 'border-white/15 bg-slate-800 text-slate-100'
                }`}
              >
                <option value="droplet">喝水</option>
                <option value="activity">运动</option>
                <option value="eye">护眼</option>
                <option value="coffee">休息</option>
                <option value="sparkles">其他</option>
              </select>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="习惯名称（如：远眺护眼 / 喝水 / 深蹲）"
                className={`min-w-0 flex-1 rounded-lg border px-2.5 py-1 text-xs outline-none ${inputSurfaceCls}`}
              />
            </div>

            {mode === 'countdown' && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] opacity-70">每隔多少分钟提醒</span>
                    <input
                      type="number"
                      min={1}
                      max={480}
                      value={intervalMinutes}
                      onChange={(e) => setIntervalMinutes(Number(e.target.value))}
                      className={`rounded-lg border px-2 py-1 text-xs outline-none ${inputSurfaceCls}`}
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] opacity-70">每日目标次数</span>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={dailyTarget}
                      onChange={(e) => setDailyTarget(Number(e.target.value))}
                      className={`rounded-lg border px-2 py-1 text-xs outline-none ${inputSurfaceCls}`}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] opacity-70">生效开始</span>
                    <input
                      type="time"
                      value={activeStart}
                      onChange={(e) => setActiveStart(e.target.value)}
                      className={`rounded-lg border px-2 py-1 text-xs outline-none ${inputSurfaceCls}`}
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] opacity-70">生效结束</span>
                    <input
                      type="time"
                      value={activeEnd}
                      onChange={(e) => setActiveEnd(e.target.value)}
                      className={`rounded-lg border px-2 py-1 text-xs outline-none ${inputSurfaceCls}`}
                    />
                  </label>
                </div>
              </>
            )}

            {mode === 'schedule' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] opacity-70">每日定点提醒时刻</span>
                  <label className="flex items-center gap-1 text-[10px] opacity-80">
                    <span>目标</span>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={dailyTarget}
                      onChange={(e) => setDailyTarget(Number(e.target.value))}
                      className={`w-12 rounded border px-1.5 py-0.5 text-center text-[11px] outline-none ${inputSurfaceCls}`}
                    />
                    <span>次</span>
                  </label>
                </div>

                <div className="flex flex-wrap gap-1">
                  {scheduleTimes.map((hm) => (
                    <span
                      key={hm}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] ${
                        isLight
                          ? 'border-slate-900/15 bg-slate-900/[0.05] text-slate-800'
                          : 'border-white/15 bg-white/[0.08] text-slate-100'
                      }`}
                    >
                      {hm}
                      <button
                        type="button"
                        onClick={() =>
                          setScheduleTimes((prev) => prev.filter((item) => item !== hm))
                        }
                        className="opacity-65 hover:text-rose-400 hover:opacity-100"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ))}
                  {scheduleTimes.length === 0 && (
                    <span className="text-[10px] text-amber-400">请至少添加 1 个提醒时间点</span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="time"
                    value={newSlotTime}
                    onChange={(e) => setNewSlotTime(e.target.value)}
                    className={`min-w-0 flex-1 rounded-lg border px-2 py-1 text-xs outline-none ${inputSurfaceCls}`}
                  />
                  <button
                    type="button"
                    onClick={handleAddSlot}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                      isLight
                        ? 'border-slate-900/15 bg-slate-900/[0.06] text-slate-800 hover:bg-slate-900/[0.12]'
                        : 'border-white/15 bg-white/10 text-slate-100 hover:bg-white/20'
                    }`}
                  >
                    + 添加时段
                  </button>
                </div>
              </div>
            )}

            {mode === 'count' && (
              <label className="flex flex-col gap-0.5">
                <span className="text-[10px] opacity-70">每日目标次数（无倒计时打扰，随时点击计次）</span>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={dailyTarget}
                  onChange={(e) => setDailyTarget(Number(e.target.value))}
                  className={`rounded-lg border px-2 py-1 text-xs outline-none ${inputSurfaceCls}`}
                />
              </label>
            )}

            {mode !== 'count' && (
              <div className="flex items-center justify-between pt-0.5 text-[11px]">
                <span className="opacity-75">午休时段暂停弹窗打扰</span>
                <IosSwitch
                  checked={pauseInLunch}
                  onChange={setPauseInLunch}
                  accentHex={theme.secondaryAccentHex}
                />
              </div>
            )}

            <div className="flex justify-end gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false)
                  setEditingId(null)
                }}
                className="rounded-lg px-2 py-1 text-[11px] opacity-70 hover:bg-slate-500/15"
              >
                取消
              </button>
              <button
                type="submit"
                style={{
                  backgroundColor: theme.secondaryAccentHex,
                  color: isLight ? '#fff' : '#090d16'
                }}
                className="rounded-lg px-2.5 py-1 text-[11px] font-bold"
              >
                {editingId ? '保存修改' : '添加习惯'}
              </button>
            </div>
          </form>
        ) : state.habits.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-xs opacity-70">
            <p>暂无健康习惯卡片</p>
            <button
              type="button"
              onClick={openCreateForm}
              style={{
                backgroundColor: theme.secondaryAccentHex,
                color: isLight ? '#fff' : '#090d16'
              }}
              className="rounded-xl px-3 py-1.5 text-[11px] font-bold"
            >
              + 新增第一个习惯
            </button>
          </div>
        ) : (
          <div className="min-h-0 flex-1 space-y-2 overflow-auto pr-0.5">
            {state.habits.map((habit) => {
              const modeVal: HabitMode = habit.mode ?? 'countdown'
              const liveTick = habitTicks[habit.id]
              const remSec = liveTick?.remainingSeconds ?? habit.remainingSeconds
              const todayCnt = liveTick?.todayCount ?? habit.todayCount
              const target = Math.max(1, habit.dailyTarget)
              const countProgress = Math.min(100, Math.round((todayCnt / target) * 100))
              const totalSec = Math.max(60, habit.intervalMinutes * 60)
              const elapsedRatio =
                modeVal === 'countdown'
                  ? Math.min(100, Math.max(0, ((totalSec - remSec) / totalSec) * 100))
                  : countProgress

              const subtitleText =
                modeVal === 'schedule'
                  ? `定点 ${(habit.scheduleTimes || []).slice(0, 3).join(' / ') || '未设时段'}${(habit.scheduleTimes?.length || 0) > 3 ? '…' : ''}`
                  : modeVal === 'count'
                    ? `自由计次 · 目标 ${target} 次/天`
                    : `每 ${habit.intervalMinutes} 分钟 · ${habit.activeStart}-${habit.activeEnd}`

              return (
                <div
                  key={habit.id}
                  className={`rounded-xl border p-2.5 transition ${
                    isLight
                      ? 'border-slate-900/10 bg-slate-900/[0.03]'
                      : 'border-white/10 bg-white/[0.04]'
                  } ${!habit.enabled ? 'opacity-50' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <ActionIconButton
                        tip={
                          modeVal === 'count'
                            ? '按次数打卡习惯'
                            : habit.enabled
                              ? '点击暂停此习惯提醒'
                              : '点击开启此习惯提醒'
                        }
                        tipAlign="left"
                        onClick={() =>
                          modeVal !== 'count' &&
                          window.deskflow.upsertHabit({ id: habit.id, enabled: !habit.enabled })
                        }
                        className="shrink-0 rounded-lg bg-slate-500/15 p-1.5"
                      >
                        {renderHabitIcon(habit.icon)}
                      </ActionIconButton>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="truncate text-xs font-semibold">{habit.title}</span>
                          {modeVal === 'schedule' && (
                            <AlarmClock
                              className="h-3 w-3 shrink-0 opacity-75"
                              style={{ color: theme.accentHex }}
                            />
                          )}
                        </div>
                        <div style={{ color: theme.textSecondaryHex }} className="truncate text-[10px]">
                          {subtitleText}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <div className="mr-0.5 text-right">
                        {modeVal === 'count' ? (
                          <>
                            <div
                              style={{ color: theme.secondaryAccentHex }}
                              className="font-mono text-xs font-bold tabular-nums"
                            >
                              {todayCnt} / {target}
                            </div>
                            <div style={{ color: theme.textSecondaryHex }} className="text-[10px]">
                              {todayCnt >= target ? '已达标 ✓' : '按次打卡'}
                            </div>
                          </>
                        ) : (
                          <>
                            <div
                              style={{ color: theme.secondaryAccentHex }}
                              className="font-mono text-xs font-bold tabular-nums"
                            >
                              {remSec > 0 ? formatDurationHms(remSec) : '--:--'}
                            </div>
                            <div style={{ color: theme.textSecondaryHex }} className="text-[10px]">
                              今日 {todayCnt}/{target}
                            </div>
                          </>
                        )}
                      </div>

                      {modeVal === 'count' && todayCnt > 0 && (
                        <ActionIconButton
                          tip="撤销减 1 次"
                          onClick={() =>
                            window.deskflow.upsertHabit({
                              id: habit.id,
                              todayCount: Math.max(0, todayCnt - 1)
                            })
                          }
                          className="rounded-md bg-slate-500/15 p-1 opacity-70 transition hover:bg-slate-500/25 hover:opacity-100"
                        >
                          <Minus className="h-3 w-3" />
                        </ActionIconButton>
                      )}

                      <ActionIconButton
                        tip={
                          modeVal === 'countdown'
                            ? '刚完成一次！打卡并重置下一轮倒计时'
                            : '记录完成 +1 次'
                        }
                        onClick={() => window.deskflow.checkInHabit(habit.id)}
                        className="rounded-lg transition hover:brightness-110"
                      >
                        <span
                          style={{
                            backgroundColor: theme.secondaryAccentHex,
                            color: isLight ? '#fff' : '#090d16'
                          }}
                          className="flex items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-bold"
                        >
                          <Check className="h-3.5 w-3.5" />
                          {modeVal === 'count' ? '+1' : '打卡'}
                        </span>
                      </ActionIconButton>

                      <ActionIconButton
                        tip="修改此习惯（名称/模式/时段/次数）"
                        onClick={() => openEditForm(habit)}
                        className="rounded p-1 opacity-55 hover:bg-slate-500/20 hover:opacity-100"
                      >
                        <Edit3 className="h-3 w-3" />
                      </ActionIconButton>

                      <ActionIconButton
                        tip="删除习惯"
                        onClick={() => window.deskflow.deleteHabit(habit.id)}
                        className="rounded p-1 opacity-45 hover:bg-rose-500/20 hover:text-rose-400 hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </ActionIconButton>
                    </div>
                  </div>

                  <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-500/20">
                    <div
                      style={{
                        width: `${elapsedRatio}%`,
                        backgroundImage: `linear-gradient(90deg, ${theme.accentHex}, ${theme.secondaryAccentHex})`
                      }}
                      className="h-full rounded-full transition-all duration-500"
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </WidgetShell>
  )
}

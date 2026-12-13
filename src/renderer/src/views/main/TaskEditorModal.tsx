import React, { useState } from 'react'
import { Bell, CalendarRange, Clock, ListTodo, Plus, Repeat, Trash2, X } from 'lucide-react'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import { toDateStr, toDateTimeLocalStr } from '@shared/calendarUtils'
import {
  QUADRANT_META,
  resolveConsoleStyle,
  type QuadrantLevel,
  type RecurrenceType,
  type Subtask,
  type Task,
  type TaskColor
} from '@shared/types'
import { TaskColorPicker } from '@renderer/components/IosControls'
import { useAppState } from '@renderer/hooks/useAppState'

function isBrightHex(hex: string): boolean {
  const c = hex.replace('#', '')
  if (c.length !== 6) return false
  const r = parseInt(c.slice(0, 2), 16)
  const g = parseInt(c.slice(2, 4), 16)
  const b = parseInt(c.slice(4, 6), 16)
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62
}

type ReminderMode = 'none' | '0' | '5' | '15' | '30' | '60' | 'custom'

const REMINDER_PRESETS: Array<{ mode: ReminderMode; label: string }> = [
  { mode: 'none', label: '不提醒' },
  { mode: '0', label: '准点' },
  { mode: '5', label: '提前5分' },
  { mode: '15', label: '提前15分' },
  { mode: '30', label: '提前30分' },
  { mode: '60', label: '提前1小时' },
  { mode: 'custom', label: '自定义' }
]

function computeReminderFromDeadline(deadlineStr: string, offsetMinutes: number): string {
  const ms = new Date(deadlineStr).getTime()
  if (Number.isNaN(ms)) return ''
  return toDateTimeLocalStr(new Date(ms - offsetMinutes * 60_000))
}

function getDefaultDeadline(): string {
  const now = new Date()
  const base = new Date(now)
  if (now.getHours() < 18) {
    base.setHours(18, 0, 0, 0)
  } else {
    base.setTime(now.getTime() + 60 * 60_000)
    base.setMinutes(0, 0, 0)
  }
  return toDateTimeLocalStr(base)
}

function inferInitialReminderMode(deadlineStr: string, reminderAtStr: string): ReminderMode {
  if (!reminderAtStr) return 'none'
  if (deadlineStr) {
    const dMs = new Date(deadlineStr).getTime()
    const rMs = new Date(reminderAtStr).getTime()
    if (!Number.isNaN(dMs) && !Number.isNaN(rMs)) {
      const diffMin = Math.round((dMs - rMs) / 60_000)
      if (diffMin === 0) return '0'
      if (diffMin === 5) return '5'
      if (diffMin === 15) return '15'
      if (diffMin === 30) return '30'
      if (diffMin === 60) return '60'
    }
  }
  return 'custom'
}

interface TaskEditorModalProps {
  initialTask?: Task | null
  initialTitle?: string
  onClose: () => void
}

export const TaskEditorModal: React.FC<TaskEditorModalProps> = ({
  initialTask,
  initialTitle,
  onClose
}) => {
  const { state, theme } = useAppState()
  const consoleStyle = resolveConsoleStyle(state?.settings.consoleStyle, theme)
  const isLightModal = consoleStyle.tone === 'light'
  const accentHex = consoleStyle.accentHex
  const accentRgb = consoleStyle.accentRgb
  const accent2Hex = consoleStyle.secondaryAccentHex
  const onAccentText = isBrightHex(accentHex) ? '#090d16' : '#ffffff'

  const initialDeadline =
    initialTask?.deadline ||
    (initialTask?.endDate && initialTask?.startDate && initialTask.endDate > initialTask.startDate
      ? `${initialTask.endDate}T23:59`
      : '')
  const initialStart =
    initialTask?.startDate &&
    ((initialTask.endDate && initialTask.endDate > initialTask.startDate) ||
      !initialDeadline ||
      initialDeadline.slice(0, 10) !== initialTask.startDate)
      ? initialTask.startDate
      : ''

  const [title, setTitle] = useState(initialTask?.title || initialTitle || '')
  const [description, setDescription] = useState(initialTask?.description || '')
  const [color, setColor] = useState<TaskColor>(initialTask?.color || 'blue')
  const [customColorHex, setCustomColorHex] = useState(initialTask?.customColorHex || '#ff375f')
  const [quadrant, setQuadrant] = useState<QuadrantLevel>(initialTask?.quadrant || 'q2')
  const [startDate, setStartDate] = useState(initialStart)
  const [durationMinutes, setDurationMinutes] = useState<string>(
    initialTask?.durationMinutes ? String(initialTask.durationMinutes) : ''
  )
  const [deadline, setDeadline] = useState(initialDeadline)
  const [reminderAt, setReminderAt] = useState(initialTask?.reminderAt || '')
  const [reminderMode, setReminderMode] = useState<ReminderMode>(() =>
    inferInitialReminderMode(initialDeadline, initialTask?.reminderAt || '')
  )
  const [recurrence, setRecurrence] = useState<RecurrenceType>(initialTask?.recurrence || 'none')
  const [subtasks, setSubtasks] = useState<Subtask[]>(initialTask?.subtasks || [])
  const [subInput, setSubInput] = useState('')

  const handleAddSub = () => {
    if (!subInput.trim()) return
    setSubtasks((prev) => [
      ...prev,
      {
        id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: subInput.trim(),
        completed: false
      }
    ])
    setSubInput('')
  }

  const todayStr = toDateStr(new Date())
  const deadlineDate = deadline ? deadline.slice(0, 10) : ''
  const isMultiDay = Boolean(startDate && deadlineDate && deadlineDate > startDate)
  const multiSpanDays = isMultiDay
    ? differenceInCalendarDays(parseISO(deadlineDate), parseISO(startDate)) + 1
    : 1

  const scheduleSummary = isMultiDay
    ? `跨 ${multiSpanDays} 天任务（${startDate.slice(5)} ~ ${deadlineDate.slice(5)}）`
    : !startDate && deadlineDate
      ? `单日任务（${deadlineDate.slice(5)} 当天）`
      : startDate
        ? `单日任务（${startDate.slice(5)} 当天）`
        : '单日任务（自动设为今天）'

  const handleDeadlineChange = (nextDeadline: string) => {
    setDeadline(nextDeadline)
    if (reminderMode !== 'none' && reminderMode !== 'custom') {
      if (nextDeadline) {
        setReminderAt(computeReminderFromDeadline(nextDeadline, Number(reminderMode)))
      } else {
        setReminderAt('')
        setReminderMode('none')
      }
    }
  }

  const handleSelectReminderMode = (mode: ReminderMode) => {
    setReminderMode(mode)
    if (mode === 'none') {
      setReminderAt('')
      return
    }
    if (mode === 'custom') {
      if (!reminderAt) {
        setReminderAt(deadline || getDefaultDeadline())
      }
      return
    }
    const baseDeadline = deadline || getDefaultDeadline()
    if (!deadline) {
      setDeadline(baseDeadline)
    }
    setReminderAt(computeReminderFromDeadline(baseDeadline, Number(mode)))
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return

    const resolvedStartDate = startDate ? startDate : deadlineDate || todayStr
    const resolvedEndDate = isMultiDay ? deadlineDate : undefined

    await window.deskflow.upsertTask({
      id: initialTask?.id,
      title: title.trim(),
      description: description.trim(),
      color,
      customColorHex: color === 'custom' ? customColorHex : undefined,
      quadrant,
      startDate: resolvedStartDate,
      endDate: resolvedEndDate,
      durationMinutes: durationMinutes ? Math.max(1, Number(durationMinutes)) : undefined,
      deadline: deadline || undefined,
      reminderAt: reminderAt || undefined,
      recurrence,
      subtasks
    })
    onClose()
  }

  const modalCardBg =
    consoleStyle.id === 'follow-theme'
      ? isLightModal
        ? consoleStyle.headerHex
        : theme.surfaceHex
      : consoleStyle.headerHex

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <form
        onSubmit={handleSave}
        style={{
          backgroundColor: modalCardBg,
          borderColor: `rgba(${accentRgb}, 0.35)`,
          borderRadius: `${theme.borderRadius}px`,
          color: isLightModal ? '#0f172a' : theme.textPrimaryHex
        }}
        className="ios-pop-in ios-specular relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden border shadow-2xl"
      >
        {consoleStyle.variant === 'cyber' && (
          <div className="cyber-grid-bg pointer-events-none absolute inset-0 opacity-45" />
        )}
        {consoleStyle.variant === 'paper' && (
          <div className="paper-grain-bg pointer-events-none absolute inset-0 opacity-75" />
        )}

        {/* 头部 */}
        <div
          className={`relative z-10 flex items-center justify-between border-b px-5 py-3.5 ${
            isLightModal ? 'border-slate-900/10' : 'border-white/10'
          }`}
        >
          <h3 className="flex items-center gap-2 text-sm font-bold">
            <span className="h-3.5 w-1 rounded-full" style={{ backgroundColor: accentHex }} />
            <span>{initialTask ? '编辑任务与待做事项' : '新建任务与待做事项'}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 表单滚动体 */}
        <div className="min-h-0 flex-1 space-y-4 overflow-auto p-5 text-xs">
          {/* 标题与备注 */}
          <div className="space-y-2">
            <input
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="任务名称（例如：完成季度产品规划方案）"
              className="w-full rounded-xl border border-white/15 bg-slate-950/60 px-3.5 py-2.5 text-sm font-medium text-white outline-none focus:border-sky-400"
            />
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="补充说明或备注信息（可选）..."
              className="w-full resize-none rounded-xl border border-white/10 bg-slate-950/40 px-3.5 py-2 text-xs text-slate-200 outline-none focus:border-sky-400"
            />
          </div>

          {/* 四象限紧急度 + 颜色标签 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold text-slate-400">
                四象限紧急重要等级
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['q1', 'q2', 'q3', 'q4'] as QuadrantLevel[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setQuadrant(q)}
                    className={`ios-press rounded-xl border px-3 py-2 text-center transition ${
                      quadrant === q
                        ? QUADRANT_META[q].badgeClass
                        : 'border-white/10 bg-white/[0.03] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <div className="font-semibold">{QUADRANT_META[q].label}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold text-slate-400">
                  日历横条与分类颜色
                </label>
                <TaskColorPicker
                  mode="pills"
                  color={color}
                  customColorHex={customColorHex}
                  onChange={(c, hex) => {
                    setColor(c)
                    if (hex) setCustomColorHex(hex)
                  }}
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                  <Repeat className="h-3 w-3" />
                  周期重复规则
                </label>
                <select
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as RecurrenceType)}
                  className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 outline-none"
                >
                  <option value="none">单次任务（不重复）</option>
                  <option value="daily">每天重复</option>
                  <option value="workdays">每个工作日（周一至周五）</option>
                  <option value="weekly">每周重复</option>
                  <option value="monthly">每月重复</option>
                </select>
              </div>
            </div>
          </div>

          {/* 合并排期与截止 + 基于截止时间的提醒 */}
          <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span
                style={{ color: accentHex }}
                className="flex items-center gap-1.5 font-semibold"
              >
                <CalendarRange className="h-3.5 w-3.5" />
                <span>时间规划与提醒</span>
              </span>
              <span
                style={{
                  backgroundColor: `rgba(${accentRgb}, 0.14)`,
                  color: accentHex
                }}
                className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
              >
                {scheduleSummary}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-slate-400">开始日期（留空则为单日任务）</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs outline-none"
                  />
                  {startDate && (
                    <button
                      type="button"
                      onClick={() => setStartDate('')}
                      className="shrink-0 whitespace-nowrap rounded-md px-1.5 py-1 text-[10px] text-slate-400 hover:bg-white/10 hover:text-white"
                    >
                      清空
                    </button>
                  )}
                </div>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-rose-300">截止时间（设了开始日则跨多天）</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="datetime-local"
                    value={deadline}
                    onChange={(e) => handleDeadlineChange(e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs outline-none"
                  />
                  {deadline && (
                    <button
                      type="button"
                      onClick={() => handleDeadlineChange('')}
                      className="shrink-0 whitespace-nowrap rounded-md px-1.5 py-1 text-[10px] text-slate-400 hover:bg-white/10 hover:text-white"
                    >
                      清空
                    </button>
                  )}
                </div>
              </label>

              <label className="flex flex-col gap-1">
                <span className="flex items-center gap-1 text-[11px] text-slate-400">
                  <Clock className="h-3 w-3" />
                  预估专注时长（分钟）
                </span>
                <input
                  type="number"
                  min={1}
                  placeholder="例如 30 / 60 / 120"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs outline-none"
                />
              </label>
            </div>

            {/* 基于截止时间的弹窗提醒设置 */}
            <div className="space-y-2 border-t border-white/10 pt-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span
                  style={{ color: accent2Hex }}
                  className="flex items-center gap-1 font-medium"
                >
                  <Bell className="h-3 w-3" />
                  置顶弹窗提醒（基于截止时间）
                </span>
                {reminderAt && reminderMode !== 'none' && (
                  <span className="text-[10px] text-slate-400">
                    将于 <span className="font-mono text-amber-300">{reminderAt.slice(5).replace('T', ' ')}</span> 弹窗
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {REMINDER_PRESETS.map((item) => {
                  const active = reminderMode === item.mode
                  return (
                    <button
                      key={item.mode}
                      type="button"
                      onClick={() => handleSelectReminderMode(item.mode)}
                      className={`ios-press rounded-full border px-2.5 py-1 text-[11px] transition ${
                        active
                          ? 'border-amber-400/60 bg-amber-500/20 font-semibold text-amber-300'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:opacity-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  )
                })}
              </div>

              {reminderMode === 'custom' && (
                <div className="flex items-center gap-1.5 pt-0.5">
                  <input
                    type="datetime-local"
                    value={reminderAt}
                    onChange={(e) => setReminderAt(e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs outline-none"
                  />
                  {reminderAt && (
                    <button
                      type="button"
                      onClick={() => handleSelectReminderMode('none')}
                      className="shrink-0 whitespace-nowrap rounded-md px-1.5 py-1 text-[10px] text-slate-400 hover:bg-white/10 hover:text-white"
                    >
                      清空
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 内部多个待做子事项编辑器 */}
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
                <ListTodo className="h-3.5 w-3.5" />
                任务内待做事项清单（子事项 {subtasks.filter((s) => s.completed).length}/{subtasks.length}）
              </span>
            </div>

            <div className="flex gap-2">
              <input
                value={subInput}
                onChange={(e) => setSubInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddSub()
                  }
                }}
                placeholder="输入具体执行步骤或子事项，按回车添加..."
                className="min-w-0 flex-1 rounded-lg border border-white/15 bg-slate-950 px-3 py-1.5 text-xs outline-none focus:border-emerald-400"
              />
              <button
                type="button"
                onClick={handleAddSub}
                className="flex items-center gap-1 rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/35"
              >
                <Plus className="h-3.5 w-3.5" />
                添加事项
              </button>
            </div>

            {subtasks.length > 0 && (
              <div className="max-h-40 space-y-1 overflow-auto pr-1">
                {subtasks.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.04] px-2.5 py-1.5"
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={s.completed}
                        onChange={() =>
                          setSubtasks((prev) =>
                            prev.map((item) =>
                              item.id === s.id ? { ...item, completed: !item.completed } : item
                            )
                          )
                        }
                        className="accent-emerald-500"
                      />
                      <input
                        value={s.title}
                        onChange={(e) =>
                          setSubtasks((prev) =>
                            prev.map((item) =>
                              item.id === s.id ? { ...item, title: e.target.value } : item
                            )
                          )
                        }
                        className={`w-full bg-transparent text-xs outline-none ${
                          s.completed ? 'line-through opacity-50' : ''
                        }`}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setSubtasks((prev) => prev.filter((item) => item.id !== s.id))}
                      className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 底部操作栏 */}
        <div className="flex items-center justify-between border-t border-white/10 px-5 py-3">
          {initialTask ? (
            <button
              type="button"
              onClick={async () => {
                await window.deskflow.deleteTask(initialTask.id)
                onClose()
              }}
              className="flex items-center gap-1 rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/30"
            >
              <Trash2 className="h-3.5 w-3.5" />
              删除此任务
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs text-slate-300 hover:bg-white/10"
            >
              取消
            </button>
            <button
              type="submit"
              data-keep-white={!isBrightHex(accentHex) ? 'true' : undefined}
              style={{
                backgroundColor: accentHex,
                color: onAccentText
              }}
              className="ios-press rounded-xl px-5 py-2 text-xs font-bold transition hover:brightness-110"
            >
              保存任务
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}

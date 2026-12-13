import React, { useEffect, useRef, useState } from 'react'
import { Calendar, CornerDownLeft, Maximize2, Sparkles, X } from 'lucide-react'
import { toDateStr, toDateTimeLocalStr } from '@shared/calendarUtils'
import {
  QUADRANT_META,
  hexToRgbTuple,
  type QuadrantLevel,
  type TaskColor
} from '@shared/types'
import { TaskColorPicker } from '@renderer/components/IosControls'
import { useAppState } from '@renderer/hooks/useAppState'

type QuickReminderOffset = 'none' | '0' | '5' | '15' | '30' | '60' | 'custom'

function isBrightHex(hex: string): boolean {
  const c = hex.replace('#', '')
  if (c.length !== 6) return false
  const r = parseInt(c.slice(0, 2), 16)
  const g = parseInt(c.slice(2, 4), 16)
  const b = parseInt(c.slice(4, 6), 16)
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62
}

export const QuickAddPopup: React.FC<{ initialDate?: string }> = ({ initialDate }) => {
  const { theme, isLight } = useAppState()
  const [title, setTitle] = useState('')
  const [quadrant, setQuadrant] = useState<QuadrantLevel>('q2')
  const [color, setColor] = useState<TaskColor>('blue')
  const [customColorHex, setCustomColorHex] = useState('#ff375f')
  const [startDate, setStartDate] = useState('')
  const [deadline, setDeadline] = useState(initialDate ? `${initialDate}T18:00` : '')
  const [reminderOffset, setReminderOffset] = useState<QuickReminderOffset>('none')
  const [customReminderAt, setCustomReminderAt] = useState('')
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    inputRef.current?.focus()
    const unsub = window.deskflow.onQuickAddOpened(({ prefillDate }) => {
      if (prefillDate) {
        setStartDate('')
        setDeadline(`${prefillDate}T18:00`)
      }
      setTimeout(() => inputRef.current?.focus(), 30)
    })

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        window.deskflow.hideQuickAdd()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      unsub()
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    const todayStr = toDateStr(new Date())
    const deadlineDate = deadline ? deadline.slice(0, 10) : ''
    const resolvedStart = startDate ? startDate : deadlineDate || initialDate || todayStr
    const resolvedEnd =
      startDate && deadlineDate && deadlineDate > startDate ? deadlineDate : undefined

    let resolvedReminder: string | undefined
    if (reminderOffset === 'custom') {
      resolvedReminder = customReminderAt || undefined
    } else if (reminderOffset !== 'none' && deadline) {
      const ms = new Date(deadline).getTime()
      if (!Number.isNaN(ms)) {
        resolvedReminder = toDateTimeLocalStr(new Date(ms - Number(reminderOffset) * 60_000))
      }
    }

    await window.deskflow.upsertTask({
      title: title.trim(),
      quadrant,
      color,
      customColorHex: color === 'custom' ? customColorHex : undefined,
      startDate: resolvedStart,
      endDate: resolvedEnd,
      deadline: deadline || undefined,
      reminderAt: resolvedReminder
    })
    setTitle('')
    setStartDate('')
    setDeadline('')
    setReminderOffset('none')
    setCustomReminderAt('')
    window.deskflow.hideQuickAdd()
  }

  const surfaceRgb = hexToRgbTuple(theme.surfaceHex)
  const accentRgb = hexToRgbTuple(theme.accentHex)
  const accent2Rgb = hexToRgbTuple(theme.secondaryAccentHex)
  const onAccentText = isBrightHex(theme.accentHex) ? '#090d16' : '#ffffff'
  const fieldCls = isLight
    ? 'border-slate-900/15 bg-white/80 text-slate-900 placeholder:text-slate-400'
    : 'border-white/15 bg-black/25 text-slate-100 placeholder:text-slate-400'

  return (
    <div className="h-screen w-screen bg-transparent px-1 pt-[52px] pb-1 select-none">
      <form
        onSubmit={handleSubmit}
        style={
          {
            backgroundColor: `rgba(${surfaceRgb}, 0.97)`,
            borderColor: `rgba(${accentRgb}, 0.48)`,
            borderRadius: `${theme.borderRadius}px`,
            color: theme.textPrimaryHex,
            boxShadow: isLight
              ? 'inset 0 1px 0 rgba(255, 255, 255, 0.85)'
              : 'inset 0 1px 0 rgba(255, 255, 255, 0.18)',
            '--df-accent': theme.accentHex,
            '--df-accent-rgb': accentRgb,
            '--df-accent-2': theme.secondaryAccentHex,
            '--df-accent-2-rgb': accent2Rgb
          } as React.CSSProperties
        }
        className="ios-pop-in relative flex h-full w-full flex-col justify-between overflow-hidden border p-4"
      >
        {theme.variant === 'cyber' && (
          <div className="cyber-grid-bg pointer-events-none absolute inset-0 opacity-65" />
        )}
        {theme.variant === 'paper' && (
          <div className="paper-grain-bg pointer-events-none absolute inset-0 opacity-80" />
        )}

        <div className="app-drag relative z-10 flex items-center justify-between">
          <div
            style={{ color: theme.accentHex }}
            className="flex items-center gap-1.5 text-xs font-semibold"
          >
            <Sparkles className="h-4 w-4" />
            <span>新建待办任务</span>
          </div>
          <div className="app-no-drag flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                window.deskflow.openMainWindow('tasks', undefined, title.trim())
                window.deskflow.hideQuickAdd()
              }}
              style={{ color: theme.textSecondaryHex }}
              className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] transition ${
                isLight ? 'hover:bg-slate-900/8' : 'hover:bg-white/10'
              }`}
            >
              <Maximize2 className="h-3 w-3" />
              <span>完整编辑器</span>
            </button>
            <button
              type="button"
              onClick={() => window.deskflow.hideQuickAdd()}
              style={{ color: theme.textSecondaryHex }}
              className={`rounded-lg p-1 transition ${
                isLight ? 'hover:bg-slate-900/8' : 'hover:bg-white/10'
              }`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <input
          ref={inputRef}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="接下来需要做什么？输入标题按 Enter 立即保存..."
          style={{ borderColor: title ? `rgba(${accentRgb}, 0.55)` : undefined }}
          className={`app-no-drag relative z-10 my-2 w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition ${fieldCls}`}
        />

        {/* 四象限与颜色标签快捷选栏 */}
        <div className="app-no-drag relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1">
            {(['q1', 'q2', 'q3', 'q4'] as QuadrantLevel[]).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setQuadrant(q)}
                className={`ios-press rounded-lg border px-2 py-1 text-[11px] transition ${
                  quadrant === q
                    ? QUADRANT_META[q].badgeClass
                    : isLight
                      ? 'border-slate-900/12 bg-slate-900/[0.03] opacity-70 hover:opacity-100'
                      : 'border-white/12 bg-white/[0.03] opacity-65 hover:opacity-100'
                }`}
              >
                {QUADRANT_META[q].shortLabel}
              </button>
            ))}
          </div>

          <TaskColorPicker
            mode="compact"
            color={color}
            customColorHex={customColorHex}
            onChange={(c, hex) => {
              setColor(c)
              if (hex) setCustomColorHex(hex)
            }}
          />
        </div>

        {/* 开始日期(可选) + 截止时间 + 基于截止时间的提醒 */}
        <div
          className={`app-no-drag relative z-10 mt-2 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-[11px] ${
            isLight ? 'border-slate-900/10' : 'border-white/10'
          }`}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <Calendar style={{ color: theme.textSecondaryHex }} className="h-3.5 w-3.5" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="开始日期(可选)"
              className={`rounded border px-1.5 py-0.5 text-[11px] outline-none ${fieldCls}`}
            />
            <span style={{ color: theme.textSecondaryHex }}>止</span>
            <input
              type="datetime-local"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              aria-label="截止时间"
              className={`rounded border px-1.5 py-0.5 text-[11px] outline-none ${fieldCls}`}
            />
            <select
              value={reminderOffset}
              onChange={(e) => {
                const v = e.target.value as QuickReminderOffset
                setReminderOffset(v)
                if (v !== 'none' && v !== 'custom' && !deadline) {
                  setDeadline(`${initialDate || toDateStr(new Date())}T18:00`)
                }
              }}
              style={{
                color: reminderOffset !== 'none' ? theme.secondaryAccentHex : undefined
              }}
              className={`rounded border px-1.5 py-0.5 text-[11px] font-medium outline-none ${
                isLight ? 'border-slate-900/15 bg-white text-slate-800' : 'border-white/15 bg-slate-900 text-slate-100'
              }`}
            >
              <option value="none">不提醒</option>
              <option value="0">截止准点提醒</option>
              <option value="5">截止前5分</option>
              <option value="15">截止前15分</option>
              <option value="30">截止前30分</option>
              <option value="60">截止前1小时</option>
              <option value="custom">自选提醒</option>
            </select>
            {reminderOffset === 'custom' && (
              <input
                type="datetime-local"
                value={customReminderAt}
                onChange={(e) => setCustomReminderAt(e.target.value)}
                className={`rounded border px-1.5 py-0.5 text-[11px] outline-none ${fieldCls}`}
              />
            )}
          </div>

          <button
            type="submit"
            style={{
              backgroundColor: theme.accentHex,
              color: onAccentText
            }}
            className="ios-press flex shrink-0 items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition hover:brightness-110"
          >
            <span>创建</span>
            <CornerDownLeft className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>
    </div>
  )
}

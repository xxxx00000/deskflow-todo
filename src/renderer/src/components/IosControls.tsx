import React, { useCallback, useEffect, useRef, useState } from 'react'
import { RotateCcw, X } from 'lucide-react'
import {
  PRESET_TASK_COLORS,
  TASK_COLOR_META,
  resolveTaskColor,
  type Task,
  type TaskColor
} from '@shared/types'

interface IosSwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
  accentHex?: string
}

/** iOS 26 弹簧阻尼开关 */
export const IosSwitch: React.FC<IosSwitchProps> = ({
  checked,
  onChange,
  accentHex = '#34c759'
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={(e) => {
      e.stopPropagation()
      onChange(!checked)
    }}
    style={{
      backgroundColor: checked ? accentHex : 'rgba(120, 120, 128, 0.34)',
      boxShadow: 'inset 0 0 0 1px rgba(255, 255, 255, 0.16)'
    }}
    className="ios-press relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
  >
    <span
      className={`pointer-events-none h-5 w-5 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.28)] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
        checked ? 'translate-x-5' : 'translate-x-0'
      }`}
    />
  </button>
)

interface TaskColorPickerProps {
  color: TaskColor
  customColorHex?: string
  onChange: (color: TaskColor, customColorHex?: string) => void
  mode?: 'compact' | 'pills'
  isLight?: boolean
}

/** 支持 6 种预设 + iOS 彩虹环自定义取色器的任务分类色板 */
export const TaskColorPicker: React.FC<TaskColorPickerProps> = ({
  color,
  customColorHex,
  onChange,
  mode = 'compact',
  isLight = false
}) => {
  const activeCustomHex =
    customColorHex && /^#[0-9a-fA-F]{6}$/.test(customColorHex)
      ? customColorHex.toLowerCase()
      : '#ff375f'
  const isCustom = color === 'custom'

  if (mode === 'pills') {
    return (
      <div className="flex flex-wrap gap-1.5">
        {PRESET_TASK_COLORS.map((c) => {
          const meta = TASK_COLOR_META[c]
          const active = color === c
          return (
            <button
              key={c}
              type="button"
              onClick={() => onChange(c, undefined)}
              className={`ios-press flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition ${
                active
                  ? 'border-white/70 bg-white/16 font-semibold shadow-sm'
                  : 'border-white/10 opacity-75 hover:opacity-100'
              }`}
            >
              <span
                style={{ backgroundColor: meta.hex }}
                className="h-2.5 w-2.5 shrink-0 rounded-full"
              />
              <span>{meta.name}</span>
            </button>
          )
        })}

        <label
          className={`ios-press relative flex cursor-pointer items-center gap-1.5 overflow-hidden rounded-full border px-2.5 py-1 text-[11px] transition ${
            isCustom
              ? 'border-white/75 bg-white/16 font-semibold shadow-sm'
              : 'border-white/10 opacity-80 hover:opacity-100'
          }`}
        >
          <input
            type="color"
            value={activeCustomHex}
            onChange={(e) => onChange('custom', e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
          <span
            style={{
              background:
                'conic-gradient(from 0deg, #ff453a, #ff9f0a, #ffd60a, #30d158, #64d2ff, #0a84ff, #bf5af2, #ff375f)'
            }}
            className="flex h-3 w-3 shrink-0 items-center justify-center rounded-full p-[1.5px]"
          >
            <span
              style={{ backgroundColor: isCustom ? activeCustomHex : '#ffffff' }}
              className="h-full w-full rounded-full"
            />
          </span>
          <span>{isCustom ? `自定义 ${activeCustomHex.toUpperCase()}` : '自定义'}</span>
        </label>
      </div>
    )
  }

  const ringOffsetCls = isLight ? 'ring-offset-white' : 'ring-offset-slate-900'
  return (
    <div className="flex items-center gap-1.5">
      {PRESET_TASK_COLORS.map((c) => {
        const meta = TASK_COLOR_META[c]
        const active = color === c
        return (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c, undefined)}
            style={{ backgroundColor: meta.hex }}
            className={`ios-press h-4 w-4 rounded-full transition ${
              active
                ? `scale-110 ring-2 ring-white ring-offset-1 ${ringOffsetCls}`
                : 'opacity-70 hover:opacity-100'
            }`}
          />
        )
      })}

      <label
        style={{
          background:
            'conic-gradient(from 0deg, #ff453a, #ff9f0a, #ffd60a, #30d158, #64d2ff, #0a84ff, #bf5af2, #ff375f)'
        }}
        className={`ios-press relative flex h-4.5 w-4.5 cursor-pointer items-center justify-center overflow-hidden rounded-full p-[2px] transition ${
          isCustom
            ? `scale-110 ring-2 ring-white ring-offset-1 ${ringOffsetCls}`
            : 'opacity-85 hover:opacity-100'
        }`}
      >
        <input
          type="color"
          value={activeCustomHex}
          onChange={(e) => onChange('custom', e.target.value)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
        <span
          style={{ backgroundColor: isCustom ? activeCustomHex : 'rgba(15, 23, 42, 0.7)' }}
          className="h-full w-full rounded-full border border-white/60"
        />
      </label>
    </div>
  )
}

/** 极速删除 + 4.2 秒灵动岛撤销 Hook */
export function useQuickDeleteTask() {
  const [deletedTask, setDeletedTask] = useState<Task | null>(null)
  const timerRef = useRef<number | null>(null)

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => clearTimer, [clearTimer])

  const triggerQuickDelete = useCallback(
    (task: Task) => {
      clearTimer()
      setDeletedTask(task)
      window.deskflow.deleteTask(task.id)
      timerRef.current = window.setTimeout(() => {
        setDeletedTask(null)
        timerRef.current = null
      }, 4200)
    },
    [clearTimer]
  )

  const undoDelete = useCallback(() => {
    if (!deletedTask) return
    const snapshot = deletedTask
    clearTimer()
    setDeletedTask(null)
    window.deskflow.upsertTask(snapshot)
  }, [clearTimer, deletedTask])

  const dismissUndo = useCallback(() => {
    clearTimer()
    setDeletedTask(null)
  }, [clearTimer])

  return { deletedTask, triggerQuickDelete, undoDelete, dismissUndo }
}

interface UndoDeleteToastProps {
  task: Task | null
  onUndo: () => void
  onDismiss: () => void
}

/** 底部灵动撤销胶囊 */
export const UndoDeleteToast: React.FC<UndoDeleteToastProps> = ({
  task,
  onUndo,
  onDismiss
}) => {
  if (!task) return null
  const colorInfo = resolveTaskColor(task.color, task.customColorHex)

  return (
    <div
      data-no-drag="true"
      data-keep-white="true"
      style={{
        backgroundColor: 'rgba(20, 20, 24, 0.94)',
        color: '#ffffff',
        borderColor: 'rgba(255, 255, 255, 0.18)',
        boxShadow: '0 12px 30px rgba(0, 0, 0, 0.42), inset 0 0.5px 0 rgba(255, 255, 255, 0.22)'
      }}
      className="ios-toast-in fixed bottom-3 left-1/2 z-50 flex max-w-[90%] items-center gap-2 rounded-full border py-1.5 pr-2 pl-3 text-[11px]"
    >
      <span
        style={{ backgroundColor: colorInfo.hex }}
        className="h-2 w-2 shrink-0 rounded-full"
      />
      <span className="truncate font-medium">已删除「{task.title}」</span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onUndo()
        }}
        className="ios-press flex shrink-0 items-center gap-1 rounded-full bg-sky-500/25 px-2.5 py-0.5 font-semibold text-sky-300 hover:bg-sky-500/35"
      >
        <RotateCcw className="h-3 w-3" />
        撤销
      </button>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onDismiss()
        }}
        className="ios-press rounded-full p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  )
}

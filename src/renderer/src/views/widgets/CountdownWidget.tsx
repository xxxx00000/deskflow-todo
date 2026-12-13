import React, { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Hourglass, Plus, Trash2 } from 'lucide-react'
import { toDateTimeLocalStr } from '@shared/calendarUtils'
import { TASK_COLOR_META, type TaskColor } from '@shared/types'
import { WidgetShell } from '@renderer/components/WidgetShell'
import { ActionIconButton } from '@renderer/components/ActionIconButton'
import { useAppState } from '@renderer/hooks/useAppState'

interface Props {
  widgetId: string
  onStartMove?: (e: React.PointerEvent) => void
  onStartResize?: (e: React.PointerEvent) => void
}

export const CountdownWidget: React.FC<Props> = ({ widgetId, onStartMove, onStartResize }) => {
  const { state, isLight, theme } = useAppState()
  const [idx, setIdx] = useState(0)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [targetAt, setTargetAt] = useState(() =>
    toDateTimeLocalStr(new Date(Date.now() + 3 * 86400 * 1000))
  )
  const [linkedTaskId, setLinkedTaskId] = useState('')
  const [color, setColor] = useState<TaskColor>('amber')

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  if (!state) return null

  const list = state.countdowns
  const safeIdx = list.length > 0 ? idx % list.length : 0
  const current = list[safeIdx]
  const deadlineTasks = state.tasks.filter((t) => !t.completed && t.deadline)

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !targetAt) return
    window.deskflow.upsertCountdown({
      title: title.trim(),
      targetAt,
      linkedTaskId: linkedTaskId || undefined,
      countUpAfterExpiry: true,
      color
    })
    setTitle('')
    setLinkedTaskId('')
    setAdding(false)
  }

  let diffSec = 0
  let isExpired = false
  if (current) {
    const targetMs = new Date(current.targetAt).getTime()
    const rawDiff = Math.floor((targetMs - nowMs) / 1000)
    if (rawDiff < 0) {
      isExpired = true
      diffSec = current.countUpAfterExpiry ? Math.abs(rawDiff) : 0
    } else {
      diffSec = rawDiff
    }
  }

  const days = Math.floor(diffSec / 86400)
  const hours = Math.floor((diffSec % 86400) / 3600)
  const mins = Math.floor((diffSec % 3600) / 60)
  const secs = diffSec % 60

  return (
    <WidgetShell
      widgetId={widgetId}
      heading="目标倒计时"
      icon={<Hourglass className="h-3.5 w-3.5" style={{ color: theme.accentHex }} />}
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
            <span className="truncate text-[13px] font-bold tracking-tight">
              {adding ? '新增目标倒计时' : current?.title || '目标倒计时'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            {list.length > 1 && !adding && (
              <>
                <ActionIconButton
                  tip="上一个倒计时"
                  onClick={() => setIdx((i) => (i - 1 + list.length) % list.length)}
                  className="rounded p-0.5 opacity-70 hover:bg-slate-500/15 hover:opacity-100"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </ActionIconButton>
                <span style={{ color: theme.textSecondaryHex }} className="px-0.5 font-mono text-[10px]">
                  {safeIdx + 1}/{list.length}
                </span>
                <ActionIconButton
                  tip="下一个倒计时"
                  onClick={() => setIdx((i) => (i + 1) % list.length)}
                  className="rounded p-0.5 opacity-70 hover:bg-slate-500/15 hover:opacity-100"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </ActionIconButton>
              </>
            )}
            <ActionIconButton
              tip="新建倒计时事件"
              onClick={() => setAdding((v) => !v)}
              className="rounded p-1 opacity-75 hover:bg-slate-500/15 hover:opacity-100"
            >
              <Plus className="h-3.5 w-3.5" />
            </ActionIconButton>
            {current && !adding && (
              <ActionIconButton
                tip="删除此倒计时"
                onClick={() => window.deskflow.deleteCountdown(current.id)}
                className="rounded p-1 opacity-60 hover:bg-rose-500/20 hover:text-rose-400 hover:opacity-100"
              >
                <Trash2 className="h-3 w-3" />
              </ActionIconButton>
            )}
          </div>
        </div>

        {adding ? (
          <form onSubmit={handleCreate} className="space-y-2 text-xs">
            {deadlineTasks.length > 0 && (
              <select
                value={linkedTaskId}
                onChange={(e) => {
                  const tid = e.target.value
                  setLinkedTaskId(tid)
                  const found = deadlineTasks.find((t) => t.id === tid)
                  if (found && found.deadline) {
                    setTitle(found.title)
                    setTargetAt(found.deadline)
                    setColor(found.color)
                  }
                }}
                className={`w-full rounded-lg border px-2 py-1 text-[11px] outline-none ${
                  isLight
                    ? 'border-slate-900/15 bg-white text-slate-800'
                    : 'border-white/15 bg-slate-800 text-slate-100'
                }`}
              >
                <option value="">独立里程碑（或选择关联任务截止时间）</option>
                {deadlineTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    关联：{t.title} ({t.deadline?.replace('T', ' ')})
                  </option>
                ))}
              </select>
            )}
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="目标名称（如：项目上线 / 假期）"
              className={`w-full rounded-lg border px-2.5 py-1 text-xs outline-none ${
                isLight
                  ? 'border-slate-900/15 bg-white/80 text-slate-900'
                  : 'border-white/15 bg-black/25 text-white'
              }`}
            />
            <input
              required
              type="datetime-local"
              value={targetAt}
              onChange={(e) => setTargetAt(e.target.value)}
              className={`w-full rounded-lg border px-2.5 py-1 text-xs outline-none ${
                isLight
                  ? 'border-slate-900/15 bg-white/80 text-slate-900'
                  : 'border-white/15 bg-black/25 text-white'
              }`}
            />
            <div className="flex justify-end gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => setAdding(false)}
                className="rounded-lg px-2 py-1 text-[11px] opacity-70 hover:bg-slate-500/15"
              >
                取消
              </button>
              <button
                type="submit"
                style={{
                  backgroundColor: theme.accentHex,
                  color: isLight ? '#fff' : '#090d16'
                }}
                className="rounded-lg px-2.5 py-1 text-[11px] font-bold"
              >
                保存
              </button>
            </div>
          </form>
        ) : !current ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-xs opacity-65">
            <span>暂无倒计时事件</span>
            <button
              type="button"
              onClick={() => setAdding(true)}
              style={{ color: theme.accentHex }}
              className="rounded-lg bg-slate-500/15 px-2.5 py-1 font-semibold"
            >
              + 添加第一个目标
            </button>
          </div>
        ) : (
          <div className="flex flex-1 flex-col justify-between py-0.5">
            <div className="grid w-full grid-cols-4 gap-1.5 py-1">
              {[
                { val: days, unit: '天' },
                { val: hours, unit: '时' },
                { val: mins, unit: '分' },
                { val: secs, unit: '秒' }
              ].map((item) => (
                <div
                  key={item.unit}
                  className={`flex flex-col items-center justify-center rounded-xl border py-2.5 ${
                    isLight
                      ? 'border-slate-900/10 bg-slate-900/[0.03]'
                      : 'border-white/10 bg-white/[0.04]'
                  }`}
                >
                  <span
                    style={
                      theme.variant === 'cyber'
                        ? { color: theme.accentHex }
                        : undefined
                    }
                    className={`font-mono text-xl font-bold leading-none tabular-nums ${
                      theme.variant === 'cyber' ? '' : TASK_COLOR_META[current.color].textClass
                    }`}
                  >
                    {String(item.val).padStart(2, '0')}
                  </span>
                  <span
                    style={{ color: theme.textSecondaryHex }}
                    className="mt-1 text-[10px]"
                  >
                    {item.unit}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between px-0.5 text-[10px]">
              <span style={{ color: theme.textSecondaryHex }} className="truncate">
                目标：{current.targetAt.replace('T', ' ')}
              </span>
              <span
                className={`shrink-0 rounded-full px-1.5 py-0.5 font-semibold ${
                  isExpired
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-rose-500/18 text-rose-400'
                }`}
              >
                {isExpired ? '已达成 / 正计时' : '倒计时中'}
              </span>
            </div>
          </div>
        )}
      </div>
    </WidgetShell>
  )
}

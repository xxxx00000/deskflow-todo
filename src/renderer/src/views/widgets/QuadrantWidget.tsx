import React, { useState } from 'react'
import { CheckCircle2, Circle, Edit3, Grid2x2, Plus, Trash2 } from 'lucide-react'
import { isTaskOverdue, toDateStr } from '@shared/calendarUtils'
import {
  QUADRANT_META,
  resolveTaskColor,
  type QuadrantLevel,
  type Task
} from '@shared/types'
import { WidgetShell } from '@renderer/components/WidgetShell'
import { ActionIconButton } from '@renderer/components/ActionIconButton'
import { UndoDeleteToast, useQuickDeleteTask } from '@renderer/components/IosControls'
import { useAppState } from '@renderer/hooks/useAppState'

const QUADRANTS: QuadrantLevel[] = ['q1', 'q2', 'q3', 'q4']

interface Props {
  widgetId: string
  onStartMove?: (e: React.PointerEvent) => void
  onStartResize?: (e: React.PointerEvent) => void
}

export const QuadrantWidget: React.FC<Props> = ({ widgetId, onStartMove, onStartResize }) => {
  const { state, isLight, theme } = useAppState()
  const [filter, setFilter] = useState<'active' | 'today' | 'all'>('active')
  const [dragOverQ, setDragOverQ] = useState<QuadrantLevel | null>(null)
  const { deletedTask, triggerQuickDelete, undoDelete, dismissUndo } = useQuickDeleteTask()

  if (!state) return null

  const todayStr = toDateStr(new Date())

  const filterTask = (t: Task): boolean => {
    if (filter === 'active') return !t.completed
    if (filter === 'today') {
      if (t.completed) return false
      if (isTaskOverdue(t)) return true
      if (t.startDate && t.endDate && t.endDate >= todayStr && t.startDate <= todayStr) return true
      if (t.startDate === todayStr) return true
      if (t.deadline?.startsWith(todayStr)) return true
      return false
    }
    return true
  }

  const handleDrop = (e: React.DragEvent, targetQuadrant: QuadrantLevel) => {
    e.preventDefault()
    setDragOverQ(null)
    const taskId = e.dataTransfer.getData('text/deskflow-task-id')
    if (!taskId) return
    const existing = state.tasks.find((t) => t.id === taskId)
    if (existing && existing.quadrant !== targetQuadrant) {
      window.deskflow.upsertTask({
        id: existing.id,
        title: existing.title,
        quadrant: targetQuadrant
      })
    }
  }

  return (
    <WidgetShell
      widgetId={widgetId}
      heading="四象限矩阵"
      icon={<Grid2x2 className="h-3.5 w-3.5" style={{ color: theme.accentHex }} />}
      onStartMove={onStartMove}
      onStartResize={onStartResize}
    >
      <div className="flex h-full flex-col">
        {/* 内部紧凑标题栏 */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="h-3.5 w-1 rounded-full"
              style={{ backgroundColor: theme.accentHex }}
            />
            <span className="text-[13px] font-bold tracking-tight">优先级四象限</span>
          </div>

          <div className="flex items-center gap-1">
            <div
              className={`flex rounded-lg p-0.5 text-[10px] ${
                isLight ? 'bg-slate-900/8' : 'bg-white/8'
              }`}
            >
              {(
                [
                  ['active', '未完'],
                  ['today', '今日'],
                  ['all', '全部']
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  style={
                    filter === key
                      ? { backgroundColor: theme.accentHex, color: isLight ? '#fff' : '#090d16' }
                      : undefined
                  }
                  className={`rounded-md px-1.5 py-0.5 transition ${
                    filter === key ? 'font-bold shadow-sm' : 'opacity-65 hover:opacity-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <ActionIconButton
              tip="极速新建任务"
              onClick={() => window.deskflow.openQuickAdd()}
              className="rounded-md p-1 opacity-70 hover:bg-slate-500/15 hover:opacity-100"
            >
              <Plus className="h-3.5 w-3.5" />
            </ActionIconButton>
          </div>
        </div>

        {/* 四宫格矩阵 */}
        <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-2">
          {QUADRANTS.map((qKey) => {
            const meta = QUADRANT_META[qKey]
            const items = state.tasks.filter((t) => t.quadrant === qKey && filterTask(t))
            const isDropTarget = dragOverQ === qKey

            return (
              <div
                key={qKey}
                onDragOver={(e) => {
                  e.preventDefault()
                  if (dragOverQ !== qKey) setDragOverQ(qKey)
                }}
                onDragLeave={() => {
                  if (dragOverQ === qKey) setDragOverQ(null)
                }}
                onDrop={(e) => handleDrop(e, qKey)}
                style={
                  isDropTarget
                    ? { borderColor: theme.accentHex, backgroundColor: 'rgba(var(--df-accent-rgb), 0.14)' }
                    : undefined
                }
                className={`flex min-h-0 flex-col rounded-xl border p-2 transition ${
                  isDropTarget
                    ? ''
                    : isLight
                      ? 'border-slate-900/10 bg-slate-900/[0.03]'
                      : `${meta.borderClass} bg-white/[0.03]`
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <span
                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                      isLight
                        ? 'border-slate-900/15 bg-slate-900/6 text-slate-800'
                        : meta.badgeClass
                    }`}
                  >
                    {meta.label}
                  </span>
                  <span
                    style={{ color: theme.textSecondaryHex }}
                    className="text-[10px] font-mono font-semibold"
                  >
                    {items.length}
                  </span>
                </div>

                <div className="min-h-0 flex-1 space-y-1 overflow-auto pr-0.5">
                  {items.length === 0 ? (
                    <div
                      style={{ color: theme.textSecondaryHex }}
                      className="flex h-full items-center justify-center text-[10px] opacity-55"
                    >
                      拖入任务至此象限
                    </div>
                  ) : (
                    items.map((task) => {
                      const doneSub = task.subtasks.filter((s) => s.completed).length
                      const overdue = isTaskOverdue(task)

                      return (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/deskflow-task-id', task.id)
                          }}
                          className={`flex cursor-grab items-start gap-1.5 rounded-lg px-1.5 py-1 text-xs transition active:cursor-grabbing ${
                            isLight ? 'hover:bg-slate-900/6' : 'hover:bg-white/10'
                          } ${task.completed ? 'opacity-45' : ''}`}
                        >
                          <button
                            type="button"
                            onClick={() => window.deskflow.toggleTask(task.id)}
                            style={{ color: theme.accentHex }}
                            className="mt-0.5 shrink-0 transition hover:scale-110"
                          >
                            {task.completed ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Circle className="h-3.5 w-3.5 opacity-75" />
                            )}
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <div
                                className={`flex min-w-0 flex-1 items-center gap-1 leading-tight ${
                                  task.completed ? 'line-through' : ''
                                }`}
                              >
                                <span
                                  style={{
                                    backgroundColor: resolveTaskColor(
                                      task.color,
                                      task.customColorHex
                                    ).hex
                                  }}
                                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                                />
                                <span className="truncate">{task.title}</span>
                              </div>
                              <div className="flex shrink-0 items-center gap-0.5">
                                <ActionIconButton
                                  tip="编辑此任务"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    window.deskflow.openMainWindow('tasks', task.id)
                                  }}
                                  className="rounded p-0.5 opacity-45 transition hover:bg-slate-500/20 hover:opacity-100"
                                >
                                  <Edit3 className="h-3 w-3" />
                                </ActionIconButton>
                                <ActionIconButton
                                  tip="快速删除任务"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    triggerQuickDelete(task)
                                  }}
                                  className="rounded p-0.5 opacity-40 transition hover:bg-rose-500/20 hover:text-rose-400 hover:opacity-100"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </ActionIconButton>
                              </div>
                            </div>
                            {(task.subtasks.length > 0 || overdue) && (
                              <div
                                style={{ color: theme.textSecondaryHex }}
                                className="mt-0.5 flex items-center gap-1.5 text-[10px]"
                              >
                                {task.subtasks.length > 0 && (
                                  <span>
                                    事项 {doneSub}/{task.subtasks.length}
                                  </span>
                                )}
                                {overdue && <span className="font-medium text-rose-400">已逾期</span>}
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <UndoDeleteToast task={deletedTask} onUndo={undoDelete} onDismiss={dismissUndo} />
    </WidgetShell>
  )
}

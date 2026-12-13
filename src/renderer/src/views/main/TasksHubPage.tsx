import React, { useEffect, useMemo, useState } from 'react'
import {
  Bell,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Trash2
} from 'lucide-react'
import { isTaskOverdue, toDateStr } from '@shared/calendarUtils'
import { QUADRANT_META, resolveTaskColor, type Task } from '@shared/types'
import { UndoDeleteToast, useQuickDeleteTask } from '@renderer/components/IosControls'
import { useAppState } from '@renderer/hooks/useAppState'
import { TaskEditorModal } from './TaskEditorModal'

type TaskViewFilter = 'all_todo' | 'today' | 'upcoming' | 'overdue' | 'inbox' | 'completed'

interface TasksHubPageProps {
  pendingEditTaskId?: string | null
  onClearPendingEditTask?: () => void
  pendingCreateTitle?: string | null
  onClearPendingCreate?: () => void
}

export const TasksHubPage: React.FC<TasksHubPageProps> = ({
  pendingEditTaskId,
  onClearPendingEditTask,
  pendingCreateTitle,
  onClearPendingCreate
}) => {
  const { state } = useAppState()
  const [filter, setFilter] = useState<TaskViewFilter>('all_todo')
  const [search, setSearch] = useState('')
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [createPrefillTitle, setCreatePrefillTitle] = useState('')
  const { deletedTask, triggerQuickDelete, undoDelete, dismissUndo } = useQuickDeleteTask()

  useEffect(() => {
    if (!pendingEditTaskId || !state) return
    const matched = state.tasks.find((t) => t.id === pendingEditTaskId)
    if (matched) {
      setEditingTask(matched)
    }
    onClearPendingEditTask?.()
  }, [pendingEditTaskId, state, onClearPendingEditTask])

  useEffect(() => {
    if (pendingCreateTitle === null || pendingCreateTitle === undefined) return
    setEditingTask(null)
    setCreatePrefillTitle(pendingCreateTitle)
    setShowCreate(true)
    onClearPendingCreate?.()
  }, [pendingCreateTitle, onClearPendingCreate])

  const todayStr = toDateStr(new Date())

  const counts = useMemo(() => {
    if (!state) {
      return { all_todo: 0, today: 0, upcoming: 0, overdue: 0, inbox: 0, completed: 0 }
    }
    const active = state.tasks.filter((t) => !t.completed)
    return {
      all_todo: active.length,
      today: active.filter(
        (t) =>
          isTaskOverdue(t) ||
          t.startDate === todayStr ||
          (t.startDate && t.endDate && t.startDate <= todayStr && t.endDate >= todayStr) ||
          t.deadline?.startsWith(todayStr)
      ).length,
      upcoming: active.filter(
        (t) =>
          (t.startDate && t.startDate > todayStr) ||
          (!t.startDate && t.deadline && t.deadline.slice(0, 10) > todayStr)
      ).length,
      overdue: active.filter((t) => isTaskOverdue(t)).length,
      inbox: active.filter((t) => !t.startDate && !t.deadline).length,
      completed: state.tasks.filter((t) => t.completed).length
    }
  }, [state, todayStr])

  if (!state) return null

  const filtered = state.tasks.filter((t) => {
    if (search.trim()) {
      const q = search.toLowerCase()
      const inTitle = t.title.toLowerCase().includes(q)
      const inDesc = t.description.toLowerCase().includes(q)
      const inSub = t.subtasks.some((s) => s.title.toLowerCase().includes(q))
      if (!inTitle && !inDesc && !inSub) return false
    }

    switch (filter) {
      case 'completed':
        return t.completed
      case 'overdue':
        return !t.completed && isTaskOverdue(t)
      case 'inbox':
        return !t.completed && !t.startDate && !t.deadline
      case 'today':
        return (
          !t.completed &&
          (isTaskOverdue(t) ||
            t.startDate === todayStr ||
            Boolean(t.startDate && t.endDate && t.startDate <= todayStr && t.endDate >= todayStr) ||
            Boolean(t.deadline?.startsWith(todayStr)))
        )
      case 'upcoming':
        return (
          !t.completed &&
          Boolean(
            (t.startDate && t.startDate > todayStr) ||
              (!t.startDate && t.deadline && t.deadline.slice(0, 10) > todayStr)
          )
        )
      default:
        return !t.completed
    }
  })

  const navItems: Array<{ key: TaskViewFilter; label: string; count: number; accent?: string }> = [
    { key: 'all_todo', label: '全部待办', count: counts.all_todo },
    { key: 'today', label: '今日聚焦', count: counts.today, accent: 'text-sky-400' },
    { key: 'upcoming', label: '即将到来', count: counts.upcoming },
    { key: 'overdue', label: '已逾期', count: counts.overdue, accent: 'text-rose-400' },
    { key: 'inbox', label: '无日期收件箱', count: counts.inbox },
    { key: 'completed', label: '已完成', count: counts.completed, accent: 'text-emerald-400' }
  ]

  return (
    <div className="flex h-full gap-5">
      {/* 左侧分类筛选栏 */}
      <div className="flex w-52 shrink-0 flex-col gap-1.5">
        <button
          onClick={() => setShowCreate(true)}
          data-keep-white="true"
          className="mb-2 flex items-center justify-center gap-2 rounded-xl bg-sky-500 py-2.5 text-xs font-bold text-white shadow-lg shadow-sky-500/20 transition hover:bg-sky-400"
        >
          <Plus className="h-4 w-4" />
          新建待办任务
        </button>

        {navItems.map((item) => (
          <button
            key={item.key}
            onClick={() => setFilter(item.key)}
            className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition ${
              filter === item.key
                ? 'bg-white/12 text-white shadow-sm'
                : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
            }`}
          >
            <span className={item.accent || ''}>{item.label}</span>
            <span className="rounded-md bg-white/8 px-1.5 py-0.5 font-mono text-[11px]">
              {item.count}
            </span>
          </button>
        ))}

        {counts.overdue > 0 && (
          <button
            onClick={() => window.deskflow.postponeOverdueTasks()}
            className="mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 py-2 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            逾期一键顺延至今天
          </button>
        )}
      </div>

      {/* 右侧主列表 */}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索任务标题、备注或内部子事项..."
              className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-2 pr-3 pl-9 text-xs text-white placeholder:text-slate-400 outline-none focus:border-sky-400"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-2.5 overflow-auto pr-1">
          {filtered.length === 0 ? (
            <div className="flex h-60 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/10 text-xs text-slate-400">
              <span>当前视图下暂无任务</span>
              <button
                onClick={() => setShowCreate(true)}
                className="rounded-lg bg-sky-500/20 px-3 py-1.5 text-sky-300 hover:bg-sky-500/30"
              >
                + 立即创建一条任务
              </button>
            </div>
          ) : (
            filtered.map((task) => {
              const overdue = isTaskOverdue(task)
              const doneSubs = task.subtasks.filter((s) => s.completed).length

              return (
                <div
                  key={task.id}
                  className={`ios-specular rounded-[20px] border border-white/10 bg-white/[0.03] p-3.5 transition hover:border-white/20 ${
                    task.completed ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      onClick={() => window.deskflow.toggleTask(task.id)}
                      className="ios-press mt-0.5 shrink-0"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="ios-check-pop h-5 w-5 text-emerald-400" />
                      ) : (
                        <Circle className="h-5 w-5 text-slate-400 hover:text-sky-400" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            style={{
                              backgroundColor: resolveTaskColor(task.color, task.customColorHex).hex
                            }}
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                          />
                          <h4
                            className={`truncate text-sm font-semibold ${
                              task.completed ? 'line-through text-slate-400' : 'text-white'
                            }`}
                          >
                            {task.title}
                          </h4>
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                              QUADRANT_META[task.quadrant].badgeClass
                            }`}
                          >
                            {QUADRANT_META[task.quadrant].label}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingTask(task)}
                            className="ios-press flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-slate-400 hover:bg-white/10 hover:text-white"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            编辑
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerQuickDelete(task)}
                            className="ios-press flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            删除
                          </button>
                        </div>
                      </div>

                      {task.description && (
                        <p className="mt-1 text-xs text-slate-400">{task.description}</p>
                      )}

                      {/* 时间与属性徽章 */}
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
                        {task.startDate && (
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3 w-3 text-sky-400" />
                            {task.endDate && task.endDate > task.startDate
                              ? `跨天排期：${task.startDate} ~ ${task.endDate}`
                              : `排期：${task.startDate}`}
                          </span>
                        )}

                        {task.durationMinutes && (
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3 text-cyan-400" />
                            持续 {task.durationMinutes} 分钟
                          </span>
                        )}

                        {task.deadline && (
                          <span
                            className={`flex items-center gap-1 ${
                              overdue ? 'font-semibold text-rose-400' : 'text-rose-300'
                            }`}
                          >
                            截止：{task.deadline.replace('T', ' ')}
                            {overdue && '（已逾期）'}
                          </span>
                        )}

                        {task.reminderAt && (
                          <span className="flex items-center gap-1 text-amber-300">
                            <Bell className="h-3 w-3" />
                            提醒：{(task.snoozedUntil || task.reminderAt).replace('T', ' ')}
                          </span>
                        )}

                        {task.recurrence !== 'none' && (
                          <span className="flex items-center gap-1 text-violet-300">
                            <Repeat className="h-3 w-3" />
                            周期重复
                          </span>
                        )}
                      </div>

                      {/* 内部待做事项清单 */}
                      {task.subtasks.length > 0 && (
                        <div className="mt-2.5 rounded-xl bg-black/25 p-2.5">
                          <div className="mb-1.5 text-[11px] font-medium text-slate-400">
                            待做子事项 ({doneSubs}/{task.subtasks.length})
                          </div>
                          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                            {task.subtasks.map((sub) => (
                              <label
                                key={sub.id}
                                className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-white/5"
                              >
                                <input
                                  type="checkbox"
                                  checked={sub.completed}
                                  onChange={() => window.deskflow.toggleSubtask(task.id, sub.id)}
                                  className="accent-emerald-500"
                                />
                                <span
                                  className={sub.completed ? 'line-through text-slate-500' : ''}
                                >
                                  {sub.title}
                                </span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </div>

      {(showCreate || editingTask) && (
        <TaskEditorModal
          initialTask={editingTask}
          initialTitle={editingTask ? undefined : createPrefillTitle}
          onClose={() => {
            setShowCreate(false)
            setEditingTask(null)
            setCreatePrefillTitle('')
          }}
        />
      )}

      <UndoDeleteToast task={deletedTask} onUndo={undoDelete} onDismiss={dismissUndo} />
    </div>
  )
}

import React, { useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Clock,
  Edit3,
  ExternalLink,
  ListChecks,
  Plus,
  Trash2,
  X
} from 'lucide-react'
import { isTaskOverdue, toDateStr } from '@shared/calendarUtils'
import {
  QUADRANT_META,
  resolveTaskColor,
  type QuadrantLevel,
  type Subtask,
  type Task,
  type TaskColor
} from '@shared/types'
import { WidgetShell } from '@renderer/components/WidgetShell'
import { ActionIconButton } from '@renderer/components/ActionIconButton'
import {
  TaskColorPicker,
  UndoDeleteToast,
  useQuickDeleteTask
} from '@renderer/components/IosControls'
import { useAppState } from '@renderer/hooks/useAppState'

interface Props {
  widgetId: string
  onStartMove?: (e: React.PointerEvent) => void
  onStartResize?: (e: React.PointerEvent) => void
}

interface InlineEditDraft {
  id: string
  title: string
  description: string
  quadrant: QuadrantLevel
  color: TaskColor
  customColorHex?: string
  startDate: string
  deadline: string
  subtasks: Subtask[]
}

export const TaskOverviewWidget: React.FC<Props> = ({ widgetId, onStartMove, onStartResize }) => {
  const { state, isLight, theme } = useAppState()
  const [tab, setTab] = useState<'todo' | 'today' | 'overdue' | 'done'>('todo')
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({})
  const [quickTitle, setQuickTitle] = useState('')
  const [addingSubFor, setAddingSubFor] = useState<string | null>(null)
  const [newSubTitle, setNewSubTitle] = useState('')
  const [editDraft, setEditDraft] = useState<InlineEditDraft | null>(null)
  const { deletedTask, triggerQuickDelete, undoDelete, dismissUndo } = useQuickDeleteTask()

  if (!state) return null

  const todayStr = toDateStr(new Date())

  const filteredTasks = state.tasks.filter((t) => {
    if (tab === 'done') return t.completed
    if (t.completed) return false
    if (tab === 'overdue') return isTaskOverdue(t)
    if (tab === 'today') {
      if (isTaskOverdue(t)) return true
      if (t.startDate && t.endDate && t.startDate <= todayStr && t.endDate >= todayStr) return true
      if (t.startDate === todayStr) return true
      if (t.deadline?.startsWith(todayStr)) return true
      return false
    }
    return true
  })

  const startInlineEdit = (task: Task) => {
    const layer = state.widgets[widgetId]?.alwaysOnTop ? 'top' : 'bottom'
    window.deskflow.focusLayerWindow(layer)
    setAddingSubFor(null)
    const initDeadline =
      task.deadline ||
      (task.endDate && task.startDate && task.endDate > task.startDate ? `${task.endDate}T23:59` : '')
    const initStart =
      task.startDate &&
      ((task.endDate && task.endDate > task.startDate) ||
        !initDeadline ||
        initDeadline.slice(0, 10) !== task.startDate)
        ? task.startDate
        : ''
    setEditDraft({
      id: task.id,
      title: task.title,
      description: task.description || '',
      quadrant: task.quadrant,
      color: task.color,
      customColorHex: task.customColorHex,
      startDate: initStart,
      deadline: initDeadline,
      subtasks: task.subtasks.map((s) => ({ ...s }))
    })
  }

  const handleSaveInlineEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editDraft || !editDraft.title.trim()) return
    const dDate = editDraft.deadline ? editDraft.deadline.slice(0, 10) : ''
    const resolvedStart = editDraft.startDate ? editDraft.startDate : dDate || todayStr
    const resolvedEnd =
      editDraft.startDate && dDate && dDate > editDraft.startDate ? dDate : undefined

    await window.deskflow.upsertTask({
      id: editDraft.id,
      title: editDraft.title.trim(),
      description: editDraft.description.trim(),
      quadrant: editDraft.quadrant,
      color: editDraft.color,
      customColorHex: editDraft.color === 'custom' ? editDraft.customColorHex : undefined,
      startDate: resolvedStart,
      endDate: resolvedEnd,
      deadline: editDraft.deadline || undefined,
      subtasks: editDraft.subtasks
    })
    setEditDraft(null)
  }

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault()
    if (!quickTitle.trim()) return
    window.deskflow.upsertTask({
      title: quickTitle.trim(),
      startDate: todayStr
    })
    setQuickTitle('')
  }

  const handleAddSubtask = (e: React.FormEvent, taskId: string) => {
    e.preventDefault()
    if (!newSubTitle.trim()) return
    window.deskflow.addSubtask(taskId, newSubTitle.trim())
    setNewSubTitle('')
    setAddingSubFor(null)
  }

  return (
    <WidgetShell
      widgetId={widgetId}
      heading="任务与事项总览"
      icon={<ListChecks className="h-3.5 w-3.5" style={{ color: theme.secondaryAccentHex }} />}
      onStartMove={onStartMove}
      onStartResize={onStartResize}
    >
      <div className="flex h-full flex-col gap-2">
        {/* 内部极简顶栏 */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="h-3.5 w-1 rounded-full"
              style={{ backgroundColor: theme.secondaryAccentHex }}
            />
            <span className="text-[13px] font-bold tracking-tight">任务总览</span>
          </div>

          <div
            className={`flex rounded-lg p-0.5 text-[10px] ${
              isLight ? 'bg-slate-900/8' : 'bg-white/8'
            }`}
          >
            {(
              [
                ['todo', '待办'],
                ['today', '今日'],
                ['overdue', '逾期'],
                ['done', '已完']
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                style={
                  tab === k
                    ? { backgroundColor: theme.accentHex, color: isLight ? '#fff' : '#090d16' }
                    : undefined
                }
                className={`rounded-md px-1.5 py-0.5 transition ${
                  tab === k ? 'font-bold shadow-sm' : 'opacity-65 hover:opacity-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* 顶部极速新增栏：回车快速新建单日任务，右侧 + 号打开完整任务编辑器 */}
        {tab !== 'done' && (
          <form onSubmit={handleQuickAdd} className="flex items-center gap-1.5">
            <input
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="输入新任务回车添加..."
              className={`min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-xs outline-none transition ${
                isLight
                  ? 'border-slate-900/12 bg-white/75 text-slate-900 placeholder:text-slate-400'
                  : 'border-white/10 bg-white/[0.05] text-slate-100 placeholder:text-slate-400'
              }`}
            />
            <ActionIconButton
              tip="新建完整任务"
              onClick={() => {
                const draft = quickTitle.trim()
                setQuickTitle('')
                window.deskflow.openMainWindow('tasks', undefined, draft)
              }}
              className={`rounded-lg p-1.5 font-bold transition hover:brightness-110 ${
                isLight ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
            </ActionIconButton>
          </form>
        )}

        {/* 任务与内部子事项树形列表 */}
        <div className="min-h-0 flex-1 space-y-1.5 overflow-auto pr-0.5">
          {filteredTasks.length === 0 ? (
            <div
              style={{ color: theme.textSecondaryHex }}
              className="flex h-32 items-center justify-center text-xs opacity-60"
            >
              当前分类下暂无任务
            </div>
          ) : (
            filteredTasks.map((task) => {
              const collapsed = Boolean(collapsedIds[task.id])
              const doneSubs = task.subtasks.filter((s) => s.completed).length
              const overdue = isTaskOverdue(task)
              const isEditing = editDraft?.id === task.id

              if (isEditing && editDraft) {
                return (
                  <form
                    key={task.id}
                    onSubmit={handleSaveInlineEdit}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setEditDraft(null)
                      }
                    }}
                    className={`space-y-2 rounded-xl border p-2.5 ${
                      isLight
                        ? 'border-sky-500/40 bg-white/90 text-slate-900'
                        : 'border-sky-400/45 bg-slate-950/60 text-slate-100'
                    }`}
                  >
                    <input
                      autoFocus
                      required
                      value={editDraft.title}
                      onChange={(e) =>
                        setEditDraft((prev) => (prev ? { ...prev, title: e.target.value } : prev))
                      }
                      placeholder="任务标题..."
                      className={`w-full rounded-lg border px-2 py-1 text-xs font-semibold outline-none ${
                        isLight
                          ? 'border-slate-300 bg-white focus:border-sky-500'
                          : 'border-white/15 bg-black/30 focus:border-sky-400'
                      }`}
                    />
                    <input
                      value={editDraft.description}
                      onChange={(e) =>
                        setEditDraft((prev) =>
                          prev ? { ...prev, description: e.target.value } : prev
                        )
                      }
                      placeholder="补充备注（可选）..."
                      className={`w-full rounded-lg border px-2 py-1 text-[11px] outline-none ${
                        isLight
                          ? 'border-slate-200 bg-slate-50 focus:border-sky-500'
                          : 'border-white/10 bg-black/20 focus:border-sky-400'
                      }`}
                    />

                    {/* 四象限与色标快捷切换 */}
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap gap-1">
                        {(['q1', 'q2', 'q3', 'q4'] as QuadrantLevel[]).map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() =>
                              setEditDraft((prev) => (prev ? { ...prev, quadrant: q } : prev))
                            }
                            style={
                              editDraft.quadrant === q
                                ? { backgroundColor: theme.accentHex, color: isLight ? '#fff' : '#090d16' }
                                : undefined
                            }
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                              editDraft.quadrant === q
                                ? ''
                                : isLight
                                  ? 'bg-slate-200/80 text-slate-700'
                                  : 'bg-white/10 text-slate-300'
                            }`}
                          >
                            {QUADRANT_META[q].label}
                          </button>
                        ))}
                      </div>

                      <TaskColorPicker
                        mode="compact"
                        color={editDraft.color}
                        customColorHex={editDraft.customColorHex}
                        onChange={(c, hex) =>
                          setEditDraft((prev) =>
                            prev ? { ...prev, color: c, customColorHex: hex } : prev
                          )
                        }
                        isLight={isLight}
                      />
                    </div>

                    {/* 排期与截止 */}
                    <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                      <label className="flex flex-col gap-0.5">
                        <span className="opacity-70">开始日期(可选)</span>
                        <input
                          type="date"
                          value={editDraft.startDate}
                          onChange={(e) =>
                            setEditDraft((prev) =>
                              prev ? { ...prev, startDate: e.target.value } : prev
                            )
                          }
                          className={`rounded border px-1.5 py-0.5 outline-none ${
                            isLight ? 'border-slate-300 bg-white' : 'border-white/15 bg-black/30'
                          }`}
                        />
                      </label>
                      <label className="flex flex-col gap-0.5">
                        <span className="opacity-70">截止时间</span>
                        <input
                          type="datetime-local"
                          value={editDraft.deadline}
                          onChange={(e) =>
                            setEditDraft((prev) =>
                              prev ? { ...prev, deadline: e.target.value } : prev
                            )
                          }
                          className={`rounded border px-1.5 py-0.5 outline-none ${
                            isLight ? 'border-slate-300 bg-white' : 'border-white/15 bg-black/30'
                          }`}
                        />
                      </label>
                    </div>

                    {/* 子事项就地微调 */}
                    {editDraft.subtasks.length > 0 && (
                      <div className="space-y-1 border-t border-slate-500/20 pt-1.5">
                        {editDraft.subtasks.map((s) => (
                          <div key={s.id} className="flex items-center gap-1">
                            <input
                              value={s.title}
                              onChange={(e) =>
                                setEditDraft((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        subtasks: prev.subtasks.map((item) =>
                                          item.id === s.id ? { ...item, title: e.target.value } : item
                                        )
                                      }
                                    : prev
                                )
                              }
                              className={`min-w-0 flex-1 rounded border px-1.5 py-0.5 text-[11px] outline-none ${
                                isLight
                                  ? 'border-slate-200 bg-slate-50'
                                  : 'border-white/10 bg-black/25'
                              }`}
                            />
                            <ActionIconButton
                              tip="删除子事项"
                              onClick={() =>
                                setEditDraft((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        subtasks: prev.subtasks.filter((item) => item.id !== s.id)
                                      }
                                    : prev
                                )
                              }
                              className="rounded p-0.5 opacity-60 hover:bg-rose-500/20 hover:text-rose-400 hover:opacity-100"
                            >
                              <X className="h-3 w-3" />
                            </ActionIconButton>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* 底部保存/删除/完整弹窗按钮 */}
                    <div className="flex items-center justify-between gap-1 pt-0.5 text-[10px]">
                      <div className="flex items-center gap-1">
                        <ActionIconButton
                          tip="删除此任务"
                          onClick={async () => {
                            await window.deskflow.deleteTask(task.id)
                            setEditDraft(null)
                          }}
                          className="flex items-center gap-0.5 rounded bg-rose-500/15 px-1.5 py-1 font-medium text-rose-400 hover:bg-rose-500/25"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>删除</span>
                        </ActionIconButton>
                        <ActionIconButton
                          tip="在主控制台打开完整编辑（跨天/重复/提醒）"
                          onClick={() => window.deskflow.openMainWindow('tasks', task.id)}
                          className="flex items-center gap-0.5 rounded bg-slate-500/15 px-1.5 py-1 font-medium opacity-80 hover:opacity-100"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>更多</span>
                        </ActionIconButton>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditDraft(null)}
                          className="rounded px-2 py-1 opacity-75 hover:bg-slate-500/15 hover:opacity-100"
                        >
                          取消
                        </button>
                        <button
                          type="submit"
                          style={{
                            backgroundColor: theme.accentHex,
                            color: isLight ? '#fff' : '#090d16'
                          }}
                          className="rounded px-2.5 py-1 font-bold hover:brightness-110"
                        >
                          保存
                        </button>
                      </div>
                    </div>
                  </form>
                )
              }

              return (
                <div
                  key={task.id}
                  className={`rounded-xl border p-2.5 transition ${
                    isLight
                      ? 'border-slate-900/10 bg-slate-900/[0.025]'
                      : 'border-white/10 bg-white/[0.035]'
                  } ${task.completed ? 'opacity-55' : ''}`}
                >
                  <div className="flex items-start gap-2">
                    <button
                      type="button"
                      onClick={() => window.deskflow.toggleTask(task.id)}
                      style={{ color: theme.accentHex }}
                      className="mt-0.5 shrink-0 transition hover:scale-110"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="ios-check-pop h-4 w-4 text-emerald-400" />
                      ) : (
                        <Circle className="h-4 w-4 opacity-75" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <div
                          onDoubleClick={() => startInlineEdit(task)}
                          className="flex min-w-0 flex-1 items-center gap-1.5"
                        >
                          <span
                            style={{
                              backgroundColor: resolveTaskColor(task.color, task.customColorHex).hex
                            }}
                            className="h-2 w-2 shrink-0 rounded-full"
                          />
                          <span
                            className={`truncate text-xs font-semibold ${
                              task.completed ? 'line-through opacity-75' : ''
                            }`}
                          >
                            {task.title}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <ActionIconButton
                            tip="直接编辑此任务"
                            onClick={() => startInlineEdit(task)}
                            className="rounded p-0.5 opacity-60 transition hover:bg-slate-500/15 hover:opacity-100"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </ActionIconButton>
                          <ActionIconButton
                            tip="快速删除任务"
                            onClick={(e) => {
                              e.stopPropagation()
                              triggerQuickDelete(task)
                            }}
                            className="rounded p-0.5 opacity-55 transition hover:bg-rose-500/20 hover:text-rose-400 hover:opacity-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </ActionIconButton>
                        </div>
                      </div>

                      <div
                        style={{ color: theme.textSecondaryHex }}
                        className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]"
                      >
                        <span
                          className={`rounded border px-1 py-0.2 ${
                            isLight
                              ? 'border-slate-900/12 bg-slate-900/5 text-slate-700'
                              : QUADRANT_META[task.quadrant].badgeClass
                          }`}
                        >
                          {QUADRANT_META[task.quadrant].shortLabel}
                        </span>

                        {(task.startDate || task.deadline) && (
                          <span
                            className={`flex items-center gap-0.5 ${
                              overdue ? 'font-semibold text-rose-400' : ''
                            }`}
                          >
                            <Clock className="h-2.5 w-2.5" />
                            {task.startDate && task.endDate && task.endDate > task.startDate
                              ? `${task.startDate.slice(5)}~${task.endDate.slice(5)}`
                              : task.deadline
                                ? `止 ${task.deadline.slice(5).replace('T', ' ')}`
                                : task.startDate?.slice(5)}
                          </span>
                        )}

                        {task.durationMinutes && <span>{task.durationMinutes}分</span>}

                        {task.subtasks.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedIds((prev) => ({ ...prev, [task.id]: !collapsed }))
                            }
                            className="ml-auto flex items-center gap-0.5 rounded bg-slate-500/15 px-1.5 py-0.5 font-medium hover:bg-slate-500/25"
                          >
                            {collapsed ? (
                              <ChevronRight className="h-2.5 w-2.5" />
                            ) : (
                              <ChevronDown className="h-2.5 w-2.5" />
                            )}
                            {doneSubs}/{task.subtasks.length}
                          </button>
                        )}

                        {!task.completed && (
                          <ActionIconButton
                            tip="为此任务追加子事项"
                            onClick={() =>
                              setAddingSubFor(addingSubFor === task.id ? null : task.id)
                            }
                            className="rounded px-1 font-medium hover:bg-slate-500/15"
                          >
                            <span>+事项</span>
                          </ActionIconButton>
                        )}
                      </div>
                    </div>
                  </div>

                  {!collapsed && task.subtasks.length > 0 && (
                    <div
                      className={`mt-2 ml-5 space-y-1 border-l pl-2.5 ${
                        isLight ? 'border-slate-900/15' : 'border-white/15'
                      }`}
                    >
                      {task.subtasks.map((sub) => (
                        <label
                          key={sub.id}
                          className="flex cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 text-[11px] hover:bg-slate-500/10"
                        >
                          <input
                            type="checkbox"
                            checked={sub.completed}
                            onChange={() => window.deskflow.toggleSubtask(task.id, sub.id)}
                            className="h-3 w-3 accent-emerald-500"
                          />
                          <span className={sub.completed ? 'line-through opacity-50' : ''}>
                            {sub.title}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}

                  {addingSubFor === task.id && (
                    <form
                      onSubmit={(e) => handleAddSubtask(e, task.id)}
                      className="mt-1.5 ml-5 flex items-center gap-1"
                    >
                      <input
                        autoFocus
                        value={newSubTitle}
                        onChange={(e) => setNewSubTitle(e.target.value)}
                        placeholder="输入待做子事项回车..."
                        className="min-w-0 flex-1 rounded border border-emerald-400/50 bg-slate-950/20 px-2 py-0.5 text-[11px] outline-none"
                      />
                      <button
                        type="submit"
                        style={{
                          backgroundColor: theme.secondaryAccentHex,
                          color: isLight ? '#fff' : '#090d16'
                        }}
                        className="rounded px-2 py-0.5 text-[10px] font-bold"
                      >
                        添加
                      </button>
                    </form>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>
      <UndoDeleteToast task={deletedTask} onUndo={undoDelete} onDismiss={dismissUndo} />
    </WidgetShell>
  )
}

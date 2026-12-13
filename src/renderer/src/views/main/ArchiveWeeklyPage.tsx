import React, { useMemo, useState } from 'react'
import { endOfWeek, format, isWithinInterval, parseISO, startOfWeek } from 'date-fns'
import { Check, ClipboardCopy, FileText, Trophy } from 'lucide-react'
import { QUADRANT_META } from '@shared/types'
import { useAppState } from '@renderer/hooks/useAppState'

export const ArchiveWeeklyPage: React.FC = () => {
  const { state } = useAppState()
  const [copied, setCopied] = useState(false)

  const now = new Date()
  const weekStart = startOfWeek(now, { weekStartsOn: 1 })
  const weekEnd = endOfWeek(now, { weekStartsOn: 1 })

  const completedTasks = useMemo(() => {
    if (!state) return []
    return [...state.tasks]
      .filter((t) => t.completed)
      .sort((a, b) => (b.completedAt || b.updatedAt).localeCompare(a.completedAt || a.updatedAt))
  }, [state])

  const weeklyCompleted = useMemo(() => {
    return completedTasks.filter((t) => {
      if (!t.completedAt) return true
      try {
        return isWithinInterval(parseISO(t.completedAt), { start: weekStart, end: weekEnd })
      } catch {
        return true
      }
    })
  }, [completedTasks, weekStart, weekEnd])

  if (!state) return null

  const activeTasks = state.tasks.filter((t) => !t.completed)
  const totalHabitCountThisWeek = state.habits.reduce((sum, h) => {
    const entries = Object.entries(h.history || {})
    for (const [d, cnt] of entries) {
      if (d >= format(weekStart, 'yyyy-MM-dd') && d <= format(weekEnd, 'yyyy-MM-dd')) {
        sum += cnt
      }
    }
    return sum
  }, 0)

  const markdownReport = useMemo(() => {
    const lines: string[] = []
    lines.push(
      `# 工作周报 (${format(weekStart, 'yyyy-MM-dd')} ~ ${format(weekEnd, 'yyyy-MM-dd')})`
    )
    lines.push('')
    lines.push(`## 一、本周已完成工作 (${weeklyCompleted.length} 项)`)
    if (weeklyCompleted.length === 0) {
      lines.push('- 暂无已归档任务')
    } else {
      for (const t of weeklyCompleted) {
        const qTag = QUADRANT_META[t.quadrant].label
        lines.push(`- **[${qTag}] ${t.title}**`)
        for (const s of t.subtasks) {
          lines.push(`  - [${s.completed ? 'x' : ' '}] ${s.title}`)
        }
      }
    }
    lines.push('')
    lines.push(`## 二、接下来进行中与计划待办 (${activeTasks.length} 项)`)
    for (const t of activeTasks.slice(0, 12)) {
      const dateHint = t.deadline
        ? `（截止 ${t.deadline.replace('T', ' ')}）`
        : t.startDate
          ? `（排期 ${t.startDate}${t.endDate ? `~${t.endDate}` : ''}）`
          : ''
      lines.push(`- [ ] ${t.title}${dateHint}`)
    }
    lines.push('')
    lines.push('## 三、健康习惯达成')
    for (const h of state.habits) {
      lines.push(`- ${h.title}：今日已完成 ${h.todayCount}/${h.dailyTarget} 次`)
    }
    return lines.join('\n')
  }, [weeklyCompleted, activeTasks, state.habits, weekStart, weekEnd])

  const handleCopy = async () => {
    await navigator.clipboard.writeText(markdownReport)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-auto pr-1">
      {/* 顶部统计指标卡 */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
          <div className="text-xs text-slate-400">本周已完成任务</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-emerald-400">
              {weeklyCompleted.length}
            </span>
            <span className="text-xs text-slate-400">项</span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
          <div className="text-xs text-slate-400">累计已完成子事项</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-sky-400">
              {state.tasks.reduce(
                (acc, t) => acc + t.subtasks.filter((s) => s.completed).length,
                0
              )}
            </span>
            <span className="text-xs text-slate-400">条</span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
          <div className="text-xs text-slate-400">本周习惯健康打卡</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-teal-400">
              {totalHabitCountThisWeek}
            </span>
            <span className="text-xs text-slate-400">次</span>
          </div>
        </div>
      </div>

      {/* 双栏：左侧完成归档流，右侧周报实时预览与一键复制 */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="flex min-h-0 flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="mb-3 flex items-center gap-2 text-xs font-bold text-white">
            <Trophy className="h-4 w-4 text-amber-400" />
            <span>已完成任务归档记录（保留结项时内部子事项原始勾选状态）</span>
          </div>

          <div className="min-h-0 flex-1 space-y-2 overflow-auto pr-1">
            {completedTasks.length === 0 ? (
              <div className="flex h-40 items-center justify-center text-xs text-slate-500">
                完成任务后将自动归档至此处
              </div>
            ) : (
              completedTasks.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border border-white/8 bg-black/20 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-200 line-through">{t.title}</span>
                    <button
                      onClick={() => window.deskflow.toggleTask(t.id)}
                      className="text-[11px] text-sky-400 hover:underline"
                    >
                      恢复为未完成
                    </button>
                  </div>
                  {t.completedAt && (
                    <div className="mt-0.5 text-[10px] text-slate-500">
                      完成于 {format(parseISO(t.completedAt), 'yyyy-MM-dd HH:mm')}
                    </div>
                  )}
                  {t.subtasks.length > 0 && (
                    <div className="mt-2 space-y-0.5 border-l border-white/10 pl-2 text-[11px] text-slate-400">
                      {t.subtasks.map((s) => (
                        <div key={s.id}>
                          {s.completed ? '✓' : '○'} {s.title}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="flex min-h-0 flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <FileText className="h-4 w-4 text-sky-400" />
              <span>自动生成 Markdown 周报预览</span>
            </div>
            <button
              onClick={handleCopy}
              data-keep-white="true"
              className="flex items-center gap-1.5 rounded-xl bg-sky-500 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-sky-400"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
              {copied ? '已复制周报' : '一键复制 Markdown'}
            </button>
          </div>

          <pre className="min-h-0 flex-1 overflow-auto rounded-xl border border-white/10 bg-slate-950/70 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-slate-200 select-text">
            {markdownReport}
          </pre>
        </div>
      </div>
    </div>
  )
}

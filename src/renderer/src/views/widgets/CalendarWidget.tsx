import React, { useEffect, useMemo, useRef, useState } from 'react'
import { addMonths, addWeeks, format, parseISO, subMonths, subWeeks } from 'date-fns'
import { CalendarDays, ChevronLeft, ChevronRight, Plus, RotateCcw } from 'lucide-react'
import {
  buildCalendarWeeks,
  computeWeekLayout,
  getCalendarDayAlmanac,
  isTaskOverdue,
  toDateStr
} from '@shared/calendarUtils'
import { hexToRgbTuple, resolveTaskColor } from '@shared/types'
import { WidgetShell } from '@renderer/components/WidgetShell'
import { ActionIconButton } from '@renderer/components/ActionIconButton'
import { useAppState } from '@renderer/hooks/useAppState'

const WEEKDAY_NAMES = ['一', '二', '三', '四', '五', '六', '日']

interface Props {
  widgetId: string
  onStartMove?: (e: React.PointerEvent) => void
  onStartResize?: (e: React.PointerEvent) => void
}

export const CalendarWidget: React.FC<Props> = ({ widgetId, onStartMove, onStartResize }) => {
  const { state, isLight, theme } = useAppState()
  const [mode, setMode] = useState<'week' | 'month'>('month')
  const [anchor, setAnchor] = useState<Date>(() => new Date())
  const [expandedDate, setExpandedDate] = useState<string | null>(null)
  const gridContainerRef = useRef<HTMLDivElement | null>(null)
  const [gridHeight, setGridHeight] = useState(0)

  useEffect(() => {
    const el = gridContainerRef.current
    if (!el) return
    const sync = () => setGridHeight(Math.floor(el.clientHeight))
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const todayStr = toDateStr(new Date())
  const todayAlmanac = useMemo(() => getCalendarDayAlmanac(todayStr), [todayStr])
  const currentMonthPrefix = format(anchor, 'yyyy-MM')

  const weekLayouts = useMemo(() => {
    if (!state) return []
    const weeks = buildCalendarWeeks(anchor, mode)
    return weeks.map((wDays) => computeWeekLayout(wDays, state.tasks))
  }, [anchor, mode, state])

  if (!state) return null

  const overdueCount = state.tasks.filter((t) => isTaskOverdue(t)).length
  const accentRgb = hexToRgbTuple(theme.accentHex)

  const handlePrev = () => {
    setAnchor((d) => (mode === 'week' ? subWeeks(d, 1) : subMonths(d, 1)))
  }

  const handleNext = () => {
    setAnchor((d) => (mode === 'week' ? addWeeks(d, 1) : addMonths(d, 1)))
  }

  return (
    <WidgetShell
      widgetId={widgetId}
      heading="日程与跨天排期"
      icon={<CalendarDays className="h-3.5 w-3.5" style={{ color: theme.accentHex }} />}
      onStartMove={onStartMove}
      onStartResize={onStartResize}
    >
      <div className="flex h-full flex-col select-none">
        {/* 组件内极简标题栏与视图切换 */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-3.5 w-1 shrink-0 rounded-full"
              style={{ backgroundColor: theme.accentHex }}
            />
            <span className="shrink-0 text-[13px] font-bold tracking-tight">
              {format(anchor, mode === 'month' ? 'yyyy年 MM月' : 'yyyy年MM月 · 周历')}
            </span>
            <span
              style={{ color: theme.textSecondaryHex }}
              className="hidden truncate text-[10px] font-medium sm:inline"
            >
              {todayAlmanac.fullLabel}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {overdueCount > 0 && (
              <ActionIconButton
                tip="将全部逾期任务顺延到今天"
                onClick={() => window.deskflow.postponeOverdueTasks()}
                className="flex items-center gap-0.5 rounded-md bg-rose-500/18 px-1.5 py-0.5 text-[10px] font-semibold text-rose-400 hover:bg-rose-500/30"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                <span>逾期{overdueCount}</span>
              </ActionIconButton>
            )}

            <div
              className={`flex rounded-lg p-0.5 text-[10px] ${
                isLight ? 'bg-slate-900/8' : 'bg-white/8'
              }`}
            >
              <button
                type="button"
                onClick={() => setMode('week')}
                style={
                  mode === 'week'
                    ? { backgroundColor: theme.accentHex, color: isLight ? '#fff' : '#090d16' }
                    : undefined
                }
                className={`rounded-md px-1.5 py-0.5 transition ${
                  mode === 'week' ? 'font-bold shadow-sm' : 'opacity-65 hover:opacity-100'
                }`}
              >
                周
              </button>
              <button
                type="button"
                onClick={() => setMode('month')}
                style={
                  mode === 'month'
                    ? { backgroundColor: theme.accentHex, color: isLight ? '#fff' : '#090d16' }
                    : undefined
                }
                className={`rounded-md px-1.5 py-0.5 transition ${
                  mode === 'month' ? 'font-bold shadow-sm' : 'opacity-65 hover:opacity-100'
                }`}
              >
                月
              </button>
            </div>

            <div className="flex items-center gap-0.5">
              <ActionIconButton
                tip="上一页"
                onClick={handlePrev}
                className="rounded-md p-0.5 opacity-65 hover:bg-slate-500/15 hover:opacity-100"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </ActionIconButton>
              <button
                type="button"
                onClick={() => setAnchor(new Date())}
                className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold opacity-75 hover:bg-slate-500/15 hover:opacity-100"
              >
                今
              </button>
              <ActionIconButton
                tip="下一页"
                onClick={handleNext}
                className="rounded-md p-0.5 opacity-65 hover:bg-slate-500/15 hover:opacity-100"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </ActionIconButton>
            </div>
          </div>
        </div>

        {/* 星期表头 */}
        <div
          style={{ color: theme.textSecondaryHex }}
          className="mb-1 grid grid-cols-7 text-center text-[10px] font-semibold tracking-wider"
        >
          {WEEKDAY_NAMES.map((w, i) => (
            <div key={w} style={i >= 5 ? { color: theme.secondaryAccentHex } : undefined}>
              周{w}
            </div>
          ))}
        </div>

        {/* 周行网格（含动态自适应跨多天横条轨道 + 单日格子任务） */}
        <div ref={gridContainerRef} className="flex min-h-0 flex-1 flex-col gap-1">
          {weekLayouts.map((week) => {
            const weekCount = Math.max(1, weekLayouts.length)
            const rowHeight =
              gridHeight > 0
                ? Math.floor((gridHeight - (weekCount - 1) * 4) / weekCount)
                : mode === 'week'
                  ? 280
                  : 110
            const headerH = 22
            const laneH = 18
            const hasAnySingle = week.days.some(
              (d) => (week.singleItemsByDate[d]?.length || 0) > 0
            )
            const minBottomForSingle = hasAnySingle ? 20 : 4
            const allLanesFit = headerH + week.laneCount * laneH + minBottomForSingle <= rowHeight
            const maxLanesWithOverflowRow = Math.max(
              1,
              Math.floor(Math.max(0, rowHeight - headerH - 20) / laneH)
            )
            const effectiveMaxLanes = allLanesFit
              ? week.laneCount
              : Math.max(mode === 'week' ? 4 : 1, maxLanesWithOverflowRow)

            const visibleSpanning = week.spanningBars.filter((b) => b.lane < effectiveMaxLanes)
            const hiddenSpanning = week.spanningBars.filter((b) => b.lane >= effectiveMaxLanes)
            const usedLanes = Math.min(week.laneCount, effectiveMaxLanes)

            const remainingAfterBars = Math.max(0, rowHeight - headerH - usedLanes * laneH - 4)
            const dynamicMaxSingle = Math.max(0, Math.floor(remainingAfterBars / 19))

            return (
              <div
                key={week.days[0]}
                className={`relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border ${
                  isLight
                    ? 'border-slate-900/8 bg-slate-900/[0.02]'
                    : 'border-white/8 bg-white/[0.025]'
                }`}
              >
                {/* 日期数字行 */}
                <div className="grid grid-cols-7">
                  {week.days.map((dateStr) => {
                    const isToday = dateStr === todayStr
                    const inMonth = mode === 'week' || dateStr.startsWith(currentMonthPrefix)
                    const dayNum = format(parseISO(dateStr), 'd')
                    const almanac = getCalendarDayAlmanac(dateStr)
                    const extraTerm =
                      mode === 'week' &&
                      almanac.solarTerm &&
                      almanac.badgeKind === 'festival' &&
                      almanac.badgeText !== almanac.solarTerm
                        ? `·${almanac.solarTerm}`
                        : ''

                    const badgeColorClass =
                      almanac.badgeKind === 'festival'
                        ? isLight
                          ? 'font-bold text-rose-600'
                          : 'font-bold text-rose-400'
                        : almanac.badgeKind === 'term'
                          ? isLight
                            ? 'font-semibold text-emerald-700'
                            : 'font-semibold text-emerald-400'
                          : almanac.badgeKind === 'lunar-month'
                            ? 'font-semibold underline decoration-current/45 underline-offset-2'
                            : 'opacity-70'

                    return (
                      <div
                        key={dateStr}
                        onDoubleClick={() => window.deskflow.openQuickAdd(dateStr)}
                        className={`group/day flex items-center justify-between gap-0.5 px-1 pt-1 pb-0.5 text-[11px] ${
                          inMonth ? '' : 'opacity-30'
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-1">
                          <span
                            style={
                              isToday
                                ? {
                                    backgroundColor: theme.accentHex,
                                    color: theme.isLight ? '#ffffff' : '#090d16',
                                    boxShadow: `0 0 10px rgba(${accentRgb}, 0.45)`
                                  }
                                : undefined
                            }
                            className={`inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-semibold ${
                              isToday ? 'font-bold' : ''
                            }`}
                          >
                            {dayNum}
                          </span>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDate(expandedDate === dateStr ? null : dateStr)
                            }
                            style={
                              almanac.badgeKind === 'lunar-month'
                                ? { color: theme.accentHex }
                                : almanac.badgeKind === 'lunar-day'
                                  ? { color: theme.textSecondaryHex }
                                  : undefined
                            }
                            className={`truncate text-[9px] leading-none transition hover:opacity-100 ${badgeColorClass}`}
                          >
                            {almanac.badgeText}
                            {extraTerm}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => window.deskflow.openQuickAdd(dateStr)}
                          className="w-0 shrink-0 overflow-hidden rounded p-0 opacity-0 transition group-hover/day:w-auto group-hover/day:p-0.5 group-hover/day:opacity-75 hover:!opacity-100"
                        >
                          <Plus className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    )
                  })}
                </div>

                {/* 跨多天任务连续横条层 */}
                {usedLanes > 0 && (
                  <div
                    className="relative w-full shrink-0 px-0.5"
                    style={{ height: `${usedLanes * laneH}px` }}
                  >
                    {visibleSpanning.map((seg) => {
                      const colorInfo = resolveTaskColor(seg.task.color, seg.task.customColorHex)
                      const leftPct = (seg.startCol / 7) * 100
                      const widthPct = (seg.span / 7) * 100
                      const overdue = isTaskOverdue(seg.task)

                      return (
                        <button
                          key={`${seg.task.id}-${week.days[0]}`}
                          type="button"
                          onClick={() => window.deskflow.toggleTask(seg.task.id)}
                          style={{
                            top: `${seg.lane * laneH}px`,
                            left: `calc(${leftPct}% + 2px)`,
                            width: `calc(${widthPct}% - 4px)`,
                            backgroundColor: colorInfo.hex,
                            color: colorInfo.textOnSolid
                          }}
                          className={`ios-press absolute flex h-[16px] cursor-pointer items-center gap-1 truncate px-1.5 text-left text-[10px] font-medium transition hover:brightness-110 ${
                            seg.continuesBefore ? 'rounded-l-none' : 'rounded-l-md'
                          } ${seg.continuesAfter ? 'rounded-r-none' : 'rounded-r-md'} ${
                            seg.task.completed ? 'line-through opacity-45' : ''
                          } ${overdue ? 'ring-1 ring-rose-300' : ''}`}
                        >
                          {seg.continuesBefore && <span>◂</span>}
                          <span className="truncate">{seg.task.title}</span>
                          {seg.continuesAfter && <span className="ml-auto">▸</span>}
                        </button>
                      )
                    })}
                  </div>
                )}

                {/* 单日期无持续多天任务格子层 */}
                <div
                  className={`grid min-h-0 flex-1 grid-cols-7 divide-x ${
                    isLight ? 'divide-slate-900/5' : 'divide-white/5'
                  }`}
                >
                  {week.days.map((dateStr, colIdx) => {
                    const items = week.singleItemsByDate[dateStr] || []
                    const hiddenSpanForDay = hiddenSpanning.filter(
                      (b) => colIdx >= b.startCol && colIdx < b.startCol + b.span
                    ).length
                    const hasOverflow = hiddenSpanForDay > 0 || items.length > dynamicMaxSingle
                    const visibleSingleLimit = hasOverflow
                      ? Math.max(0, dynamicMaxSingle - 1)
                      : dynamicMaxSingle
                    const shown = items.slice(0, visibleSingleLimit)
                    const extraCount = items.length - shown.length + hiddenSpanForDay

                    return (
                      <div
                        key={dateStr}
                        onDoubleClick={() => window.deskflow.openQuickAdd(dateStr)}
                        className="flex min-h-0 flex-col gap-0.5 overflow-hidden px-1 py-0.5"
                      >
                        {shown.map(({ task, isDeadlineOnly }) => {
                          const dotHex = resolveTaskColor(task.color, task.customColorHex).hex
                          const overdue = isTaskOverdue(task)

                          return (
                            <button
                              key={task.id}
                              type="button"
                              onClick={() => window.deskflow.toggleTask(task.id)}
                              className={`flex w-full items-center gap-1 truncate rounded px-1 py-0.5 text-left text-[10px] transition ${
                                isLight ? 'hover:bg-slate-900/8' : 'hover:bg-white/10'
                              } ${
                                task.completed
                                  ? 'line-through opacity-40'
                                  : overdue
                                    ? 'bg-rose-500/20 text-rose-400'
                                    : ''
                              }`}
                            >
                              <span
                                style={{ backgroundColor: dotHex }}
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                              />
                              {isDeadlineOnly && (
                                <span className="shrink-0 rounded bg-rose-500/25 px-0.5 text-[9px] text-rose-400">
                                  止
                                </span>
                              )}
                              <span className="truncate">{task.title}</span>
                            </button>
                          )
                        })}

                        {extraCount > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedDate(expandedDate === dateStr ? null : dateStr)
                            }
                            style={{ color: theme.accentHex }}
                            className="text-left text-[10px] font-semibold hover:underline"
                          >
                            +{extraCount} 更多
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>

        {/* 单日黄历与更多任务弹出预览 */}
        {expandedDate && (
          <div
            className={`absolute inset-x-3 bottom-3 z-30 max-h-48 overflow-auto rounded-xl border p-2.5 shadow-2xl backdrop-blur-xl ${
              isLight
                ? 'border-slate-300 bg-white/95 text-slate-800'
                : 'border-white/15 bg-slate-900/95 text-slate-100'
            }`}
          >
            {(() => {
              const dayInfo = getCalendarDayAlmanac(expandedDate)
              const dayTasks = state.tasks.filter((t) => {
                if (t.startDate && t.endDate && t.endDate > t.startDate) {
                  return t.startDate <= expandedDate && t.endDate >= expandedDate
                }
                const d = t.startDate || (t.deadline ? t.deadline.slice(0, 10) : '')
                return d === expandedDate
              })

              return (
                <>
                  <div className="mb-1.5 flex items-start justify-between gap-2 text-xs font-semibold">
                    <div className="min-w-0">
                      <div>{expandedDate} 当日详情</div>
                      <div
                        style={{ color: theme.textSecondaryHex }}
                        className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] font-normal"
                      >
                        <span>
                          农历{dayInfo.lunarMonthText}
                          {dayInfo.lunarDayText}
                        </span>
                        {dayInfo.solarTerm && (
                          <span
                            className={`rounded px-1 py-0.5 font-semibold ${
                              isLight
                                ? 'bg-emerald-500/15 text-emerald-700'
                                : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            {dayInfo.solarTerm}
                          </span>
                        )}
                        {[...dayInfo.lunarFestivals, ...dayInfo.solarFestivals].map((fest) => (
                          <span
                            key={fest}
                            className={`rounded px-1 py-0.5 font-semibold ${
                              isLight
                                ? 'bg-rose-500/15 text-rose-700'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {fest}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => window.deskflow.openQuickAdd(expandedDate)}
                        style={{ color: theme.accentHex }}
                        className="rounded bg-slate-500/15 px-1.5 py-0.5 text-[10px] font-semibold"
                      >
                        + 新建
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedDate(null)}
                        className="text-[11px] opacity-70 hover:opacity-100"
                      >
                        关闭
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    {dayTasks.length === 0 ? (
                      <div
                        style={{ color: theme.textSecondaryHex }}
                        className="py-1 text-center text-[11px] opacity-75"
                      >
                        当日暂无排期事项
                      </div>
                    ) : (
                      dayTasks.map((t) => {
                        const tColor = resolveTaskColor(t.color, t.customColorHex).hex
                        const isSpan = Boolean(t.startDate && t.endDate && t.endDate > t.startDate)
                        return (
                          <label
                            key={t.id}
                            className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-slate-500/10"
                          >
                            <input
                              type="checkbox"
                              checked={t.completed}
                              onChange={() => window.deskflow.toggleTask(t.id)}
                              className="accent-sky-500"
                            />
                            <span
                              style={{ backgroundColor: tColor }}
                              className="h-2 w-2 shrink-0 rounded-full"
                            />
                            <span className={`min-w-0 flex-1 truncate ${t.completed ? 'line-through opacity-50' : ''}`}>
                              {t.title}
                            </span>
                            {isSpan && (
                              <span
                                style={{ color: theme.textSecondaryHex }}
                                className="shrink-0 font-mono text-[10px]"
                              >
                                {t.startDate!.slice(5)}~{t.endDate!.slice(5)}
                              </span>
                            )}
                          </label>
                        )
                      })
                    )}
                  </div>
                </>
              )
            })()}
          </div>
        )}
      </div>
    </WidgetShell>
  )
}

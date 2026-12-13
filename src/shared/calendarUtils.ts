import {
  addDays,
  addMonths,
  addWeeks,
  differenceInCalendarDays,
  endOfMonth,
  endOfWeek,
  format,
  parseISO,
  startOfMonth,
  startOfWeek
} from 'date-fns'
import type { RecurrenceType, Task, WorkdayConfig } from './types'

export function toDateStr(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

export function toDateTimeLocalStr(date: Date): string {
  return format(date, "yyyy-MM-dd'T'HH:mm")
}

/** 判断任务是否为横跨多天的区间任务 */
export function isMultiDayTask(task: Task): boolean {
  if (!task.startDate || !task.endDate) return false
  return task.endDate > task.startDate
}

/** 获取单日任务应挂载显示的日期（优先排期单日 startDate，若无则取 deadline 日期部分） */
export function getSingleTaskDisplayDate(task: Task): {
  date?: string
  isDeadlineOnly: boolean
} {
  if (isMultiDayTask(task)) return { date: undefined, isDeadlineOnly: false }
  if (task.startDate) {
    return { date: task.startDate, isDeadlineOnly: false }
  }
  if (task.deadline && task.deadline.length >= 10) {
    return { date: task.deadline.slice(0, 10), isDeadlineOnly: true }
  }
  return { date: undefined, isDeadlineOnly: false }
}

/** 判断任务是否已逾期 */
export function isTaskOverdue(task: Task, now: Date = new Date()): boolean {
  if (task.completed) return false
  const nowMinuteIso = toDateTimeLocalStr(now)
  const todayStr = toDateStr(now)

  if (task.deadline && task.deadline < nowMinuteIso) {
    return true
  }
  const effectiveEnd = task.endDate || task.startDate
  if (effectiveEnd && effectiveEnd < todayStr) {
    return true
  }
  return false
}

/** 计算周期任务完成后的下一个周期起止与截止日期 */
export function computeNextRecurrenceDates(task: Task): {
  startDate?: string
  endDate?: string
  deadline?: string
  reminderAt?: string
} | null {
  if (task.recurrence === 'none') return null

  const shiftDateStr = (dateStr: string, rule: RecurrenceType): string => {
    const base = parseISO(dateStr)
    const next = shiftDateObj(base, rule)
    return toDateStr(next)
  }

  const shiftDateTimeStr = (dtStr: string, rule: RecurrenceType): string => {
    const base = parseISO(dtStr)
    const next = shiftDateObj(base, rule)
    return toDateTimeLocalStr(next)
  }

  const shiftDateObj = (base: Date, rule: RecurrenceType): Date => {
    switch (rule) {
      case 'daily':
        return addDays(base, 1)
      case 'workdays': {
        let next = addDays(base, 1)
        while (next.getDay() === 0 || next.getDay() === 6) {
          next = addDays(next, 1)
        }
        return next
      }
      case 'weekly':
        return addWeeks(base, 1)
      case 'monthly':
        return addMonths(base, 1)
      default:
        return base
    }
  }

  const baseAnchor = task.startDate || (task.deadline ? task.deadline.slice(0, 10) : toDateStr(new Date()))
  let daySpan = 0
  if (task.startDate && task.endDate && task.endDate > task.startDate) {
    daySpan = differenceInCalendarDays(parseISO(task.endDate), parseISO(task.startDate))
  }

  const nextStart = task.startDate ? shiftDateStr(task.startDate, task.recurrence) : shiftDateStr(baseAnchor, task.recurrence)
  const nextEnd =
    daySpan > 0 ? toDateStr(addDays(parseISO(nextStart), daySpan)) : task.endDate ? nextStart : undefined

  return {
    startDate: task.startDate || !task.deadline ? nextStart : undefined,
    endDate: nextEnd,
    deadline: task.deadline ? shiftDateTimeStr(task.deadline, task.recurrence) : undefined,
    reminderAt: task.reminderAt ? shiftDateTimeStr(task.reminderAt, task.recurrence) : undefined
  }
}

export interface SpanningBarSegment {
  task: Task
  /** 0 ~ 6 周内起始列 */
  startCol: number
  /** 1 ~ 7 跨列数 */
  span: number
  /** 所在垂直轨道号 0, 1, 2... */
  lane: number
  continuesBefore: boolean
  continuesAfter: boolean
}

export interface SingleDayCellItem {
  task: Task
  isDeadlineOnly: boolean
}

export interface CalendarWeekLayout {
  /** 长度为 7 的日期字符串数组 YYYY-MM-DD（周一至周日） */
  days: string[]
  /** 横跨多天的长条轨道段落 */
  spanningBars: SpanningBarSegment[]
  laneCount: number
  /** 每个单日格子内的单日期任务列表 */
  singleItemsByDate: Record<string, SingleDayCellItem[]>
}

/** 生成月历或周历的周数组（每周一为首日） */
export function buildCalendarWeeks(anchorDate: Date, mode: 'week' | 'month'): string[][] {
  if (mode === 'week') {
    const start = startOfWeek(anchorDate, { weekStartsOn: 1 })
    return [Array.from({ length: 7 }, (_, i) => toDateStr(addDays(start, i)))]
  }
  const mStart = startOfWeek(startOfMonth(anchorDate), { weekStartsOn: 1 })
  const mEnd = endOfWeek(endOfMonth(anchorDate), { weekStartsOn: 1 })
  const totalDays = differenceInCalendarDays(mEnd, mStart) + 1
  const weeks: string[][] = []
  for (let i = 0; i < totalDays; i += 7) {
    weeks.push(Array.from({ length: 7 }, (_, j) => toDateStr(addDays(mStart, i + j))))
  }
  return weeks
}

/** 计算单周内的「跨多天连续横条轨道」与「单日期格子条目」布局 */
export function computeWeekLayout(weekDays: string[], tasks: Task[]): CalendarWeekLayout {
  const weekStart = weekDays[0]
  const weekEnd = weekDays[6]

  const multiCandidates = tasks
    .filter((t) => isMultiDayTask(t) && t.startDate! <= weekEnd && t.endDate! >= weekStart)
    .sort((a, b) => {
      if (a.startDate !== b.startDate) return a.startDate! < b.startDate! ? -1 : 1
      const spanA = differenceInCalendarDays(parseISO(a.endDate!), parseISO(a.startDate!))
      const spanB = differenceInCalendarDays(parseISO(b.endDate!), parseISO(b.startDate!))
      return spanB - spanA
    })

  // 贪心轨道分配，保证重叠跨天任务互不遮挡
  const laneEndCols: number[] = []
  const spanningBars: SpanningBarSegment[] = []

  for (const task of multiCandidates) {
    const clampedStart = task.startDate! < weekStart ? weekStart : task.startDate!
    const clampedEnd = task.endDate! > weekEnd ? weekEnd : task.endDate!
    const startCol = Math.max(0, weekDays.indexOf(clampedStart))
    const endCol = Math.min(6, weekDays.indexOf(clampedEnd))
    const span = Math.max(1, endCol - startCol + 1)

    let assignedLane = -1
    for (let l = 0; l < laneEndCols.length; l++) {
      if (laneEndCols[l] < startCol) {
        assignedLane = l
        laneEndCols[l] = endCol
        break
      }
    }
    if (assignedLane === -1) {
      assignedLane = laneEndCols.length
      laneEndCols.push(endCol)
    }

    spanningBars.push({
      task,
      startCol,
      span,
      lane: assignedLane,
      continuesBefore: task.startDate! < weekStart,
      continuesAfter: task.endDate! > weekEnd
    })
  }

  const singleItemsByDate: Record<string, SingleDayCellItem[]> = {}
  for (const d of weekDays) {
    singleItemsByDate[d] = []
  }

  for (const task of tasks) {
    if (isMultiDayTask(task)) continue
    const { date, isDeadlineOnly } = getSingleTaskDisplayDate(task)
    if (date && singleItemsByDate[date]) {
      singleItemsByDate[date].push({ task, isDeadlineOnly })
    }
  }

  // 未完成排前，重要紧急排前
  const qOrder = { q1: 0, q2: 1, q3: 2, q4: 3 }
  for (const d of weekDays) {
    singleItemsByDate[d].sort((a, b) => {
      if (a.task.completed !== b.task.completed) return a.task.completed ? 1 : -1
      return qOrder[a.task.quadrant] - qOrder[b.task.quadrant]
    })
  }

  return {
    days: weekDays,
    spanningBars,
    laneCount: laneEndCols.length,
    singleItemsByDate
  }
}

/** 解析 HH:mm 为当日秒数 */
export function parseHmToSeconds(hm: string): number {
  const [hStr, mStr] = hm.split(':')
  const h = Math.max(0, Math.min(23, Number(hStr) || 0))
  const m = Math.max(0, Math.min(59, Number(mStr) || 0))
  return h * 3600 + m * 60
}

export type WorkPhase = 'rest-day' | 'before-work' | 'working' | 'lunch-break' | 'off-work'

export interface WorktimeSnapshot {
  phase: WorkPhase
  isWorkday: boolean
  workedSeconds: number
  remainingSeconds: number
  totalWorkSeconds: number
  overtimeSeconds: number
  untilStartSeconds: number
  progressPercent: number
}

/** 计算上班时间组件实时进度快照（支持午休扣除、周末/调休覆盖、加班统计） */
export function computeWorktimeSnapshot(config: WorkdayConfig, now: Date = new Date()): WorktimeSnapshot {
  const todayStr = toDateStr(now)
  let isWorkday = config.workDays.includes(now.getDay())
  if (config.todayOverride && config.todayOverride.date === todayStr && config.todayOverride.mode !== 'auto') {
    isWorkday = config.todayOverride.mode === 'work'
  }

  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()
  const startSec = parseHmToSeconds(config.startTime)
  let endSec = parseHmToSeconds(config.endTime)
  if (endSec <= startSec) endSec = startSec + 8 * 3600

  let lunchStartSec = parseHmToSeconds(config.lunchStart)
  let lunchEndSec = parseHmToSeconds(config.lunchEnd)
  const validLunch =
    config.deductLunch && lunchEndSec > lunchStartSec && lunchEndSec > startSec && lunchStartSec < endSec

  if (validLunch) {
    lunchStartSec = Math.max(startSec, lunchStartSec)
    lunchEndSec = Math.min(endSec, lunchEndSec)
  }

  const lunchDuration = validLunch ? lunchEndSec - lunchStartSec : 0
  const totalWorkSeconds = Math.max(60, endSec - startSec - lunchDuration)

  if (!isWorkday) {
    return {
      phase: 'rest-day',
      isWorkday: false,
      workedSeconds: 0,
      remainingSeconds: 0,
      totalWorkSeconds,
      overtimeSeconds: 0,
      untilStartSeconds: 0,
      progressPercent: 100
    }
  }

  if (nowSec < startSec) {
    return {
      phase: 'before-work',
      isWorkday: true,
      workedSeconds: 0,
      remainingSeconds: totalWorkSeconds,
      totalWorkSeconds,
      overtimeSeconds: 0,
      untilStartSeconds: startSec - nowSec,
      progressPercent: 0
    }
  }

  if (nowSec >= endSec) {
    return {
      phase: 'off-work',
      isWorkday: true,
      workedSeconds: totalWorkSeconds,
      remainingSeconds: 0,
      totalWorkSeconds,
      overtimeSeconds: nowSec - endSec,
      untilStartSeconds: 0,
      progressPercent: 100
    }
  }

  if (validLunch && nowSec >= lunchStartSec && nowSec < lunchEndSec) {
    const workedMorning = Math.max(0, lunchStartSec - startSec)
    const remaining = Math.max(0, totalWorkSeconds - workedMorning)
    return {
      phase: 'lunch-break',
      isWorkday: true,
      workedSeconds: workedMorning,
      remainingSeconds: remaining,
      totalWorkSeconds,
      overtimeSeconds: 0,
      untilStartSeconds: 0,
      progressPercent: Math.min(100, (workedMorning / totalWorkSeconds) * 100)
    }
  }

  const deducted = validLunch && nowSec >= lunchEndSec ? lunchDuration : 0
  const workedSeconds = Math.max(0, nowSec - startSec - deducted)
  const remainingSeconds = Math.max(0, totalWorkSeconds - workedSeconds)
  const progressPercent = Math.min(100, Math.max(0, (workedSeconds / totalWorkSeconds) * 100))

  return {
    phase: 'working',
    isWorkday: true,
    workedSeconds,
    remainingSeconds,
    totalWorkSeconds,
    overtimeSeconds: 0,
    untilStartSeconds: 0,
    progressPercent
  }
}

export function formatDurationHms(totalSeconds: number, showSeconds = true): string {
  const sec = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (showSeconds) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }
  if (h > 0) return `${h}小时 ${m}分`
  return `${m}分钟`
}

// ==================== 农历、二十四节气与中外节日引擎 ====================

export interface CalendarDayAlmanac {
  /** 农历月份，如 "正月"、"闰六月"、"腊月" */
  lunarMonthText: string
  /** 农历日，如 "初一"、"十五"、"廿三"、"三十" */
  lunarDayText: string
  /** 二十四节气（当日命中），如 "立春"、"清明"、"冬至" */
  solarTerm?: string
  /** 传统农历节日列表（不含闰月），如 ["除夕"]、["春节"] */
  lunarFestivals: string[]
  /** 公历与浮动节日列表，如 ["元旦"]、["母亲节"] */
  solarFestivals: string[]
  /** 格子右上角紧凑短标签（节日 > 节气 > 初一农历月 > 农历日） */
  badgeText: string
  /** 视觉分级类型 */
  badgeKind: 'festival' | 'term' | 'lunar-month' | 'lunar-day'
  /** 完整农历+节气+节日副标题 */
  fullLabel: string
}

const LUNAR_DAY_NAMES = [
  '初一',
  '初二',
  '初三',
  '初四',
  '初五',
  '初六',
  '初七',
  '初八',
  '初九',
  '初十',
  '十一',
  '十二',
  '十三',
  '十四',
  '十五',
  '十六',
  '十七',
  '十八',
  '十九',
  '二十',
  '廿一',
  '廿二',
  '廿三',
  '廿四',
  '廿五',
  '廿六',
  '廿七',
  '廿八',
  '廿九',
  '三十'
]

const SOLAR_TERMS_DEF = [
  { name: '小寒', lon: 285, approxMonth: 1, approxDay: 5 },
  { name: '大寒', lon: 300, approxMonth: 1, approxDay: 20 },
  { name: '立春', lon: 315, approxMonth: 2, approxDay: 4 },
  { name: '雨水', lon: 330, approxMonth: 2, approxDay: 19 },
  { name: '惊蛰', lon: 345, approxMonth: 3, approxDay: 5 },
  { name: '春分', lon: 0, approxMonth: 3, approxDay: 20 },
  { name: '清明', lon: 15, approxMonth: 4, approxDay: 5 },
  { name: '谷雨', lon: 30, approxMonth: 4, approxDay: 20 },
  { name: '立夏', lon: 45, approxMonth: 5, approxDay: 5 },
  { name: '小满', lon: 60, approxMonth: 5, approxDay: 21 },
  { name: '芒种', lon: 75, approxMonth: 6, approxDay: 6 },
  { name: '夏至', lon: 90, approxMonth: 6, approxDay: 21 },
  { name: '小暑', lon: 105, approxMonth: 7, approxDay: 7 },
  { name: '大暑', lon: 120, approxMonth: 7, approxDay: 23 },
  { name: '立秋', lon: 135, approxMonth: 8, approxDay: 7 },
  { name: '处暑', lon: 150, approxMonth: 8, approxDay: 23 },
  { name: '白露', lon: 165, approxMonth: 9, approxDay: 7 },
  { name: '秋分', lon: 180, approxMonth: 9, approxDay: 23 },
  { name: '寒露', lon: 195, approxMonth: 10, approxDay: 8 },
  { name: '霜降', lon: 210, approxMonth: 10, approxDay: 23 },
  { name: '立冬', lon: 225, approxMonth: 11, approxDay: 7 },
  { name: '小雪', lon: 240, approxMonth: 11, approxDay: 22 },
  { name: '大雪', lon: 255, approxMonth: 12, approxDay: 7 },
  { name: '冬至', lon: 270, approxMonth: 12, approxDay: 22 }
]

const LUNAR_FESTIVALS_MAP: Record<string, string> = {
  '正月-1': '春节',
  '正月-15': '元宵节',
  '二月-2': '龙抬头',
  '五月-5': '端午节',
  '七月-7': '七夕',
  '七月-15': '中元节',
  '八月-15': '中秋节',
  '九月-9': '重阳节',
  '十月-1': '寒衣节',
  '腊月-8': '腊八节',
  '腊月-23': '小年'
}

const SOLAR_FESTIVALS_MAP: Record<string, string> = {
  '01-01': '元旦',
  '02-14': '情人节',
  '03-08': '妇女节',
  '03-12': '植树节',
  '04-01': '愚人节',
  '05-01': '劳动节',
  '05-04': '青年节',
  '06-01': '儿童节',
  '07-01': '建党节',
  '08-01': '建军节',
  '09-10': '教师节',
  '10-01': '国庆节',
  '10-24': '程序员节',
  '10-31': '万圣夜',
  '12-24': '平安夜',
  '12-25': '圣诞节'
}

const chineseCalendarFmt = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
  month: 'short',
  day: 'numeric'
})

const solarTermYearCache = new Map<number, Record<string, string>>()
const almanacCache = new Map<string, CalendarDayAlmanac>()

function sunApparentLongitude(jd: number): number {
  const T = (jd - 2451545.0) / 36525.0
  const L0 = (280.46646 + 36000.76983 * T + 0.0003032 * T * T) % 360
  const M = ((357.52911 + 35999.05029 * T - 0.0001537 * T * T) * Math.PI) / 180
  const C =
    (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M) +
    (0.019993 - 0.000101 * T) * Math.sin(2 * M) +
    0.000289 * Math.sin(3 * M)
  const omega = ((125.04 - 1934.136 * T) * Math.PI) / 180
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(omega)
  return ((lambda % 360) + 360) % 360
}

/** 计算并缓存指定公历年全部 24 节气（北京时间 UTC+8） */
export function getYearSolarTerms(year: number): Record<string, string> {
  const cached = solarTermYearCache.get(year)
  if (cached) return cached

  const map: Record<string, string> = {}
  const deltaTDays = (69.2 + (year - 2025) * 0.2) / 86400
  for (const t of SOLAR_TERMS_DEF) {
    let jd = Date.UTC(year, t.approxMonth - 1, t.approxDay) / 86400000 + 2440587.5
    for (let i = 0; i < 6; i++) {
      let diff = sunApparentLongitude(jd + deltaTDays) - t.lon
      if (diff > 180) diff -= 360
      if (diff < -180) diff += 360
      jd -= diff / 0.98564736
    }
    const bjMs = (jd - 2440587.5) * 86400000 + 8 * 3600000
    const d = new Date(bjMs)
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
    map[key] = t.name
  }

  if (solarTermYearCache.size > 40) {
    solarTermYearCache.clear()
  }
  solarTermYearCache.set(year, map)
  return map
}

function extractLunarParts(date: Date): { monthRaw: string; dayNum: number; isLeap: boolean } {
  const parts = chineseCalendarFmt.formatToParts(date)
  const monthRaw = parts.find((p) => p.type === 'month')?.value || ''
  const dayStr = parts.find((p) => p.type === 'day')?.value || '1'
  const dayNum = Math.max(1, Math.min(30, parseInt(dayStr, 10) || 1))
  return {
    monthRaw,
    dayNum,
    isLeap: monthRaw.startsWith('闰')
  }
}

/** 获取指定公历日期 YYYY-MM-DD 的农历、节气与节日全量信息（带缓存） */
export function getCalendarDayAlmanac(dateStr: string): CalendarDayAlmanac {
  const cached = almanacCache.get(dateStr)
  if (cached) return cached

  const [yStr, mStr, dStr] = dateStr.split('-')
  const year = Number(yStr) || 2026
  const month = Number(mStr) || 1
  const day = Number(dStr) || 1
  const date = new Date(year, month - 1, day, 12, 0, 0)

  const { monthRaw, dayNum, isLeap } = extractLunarParts(date)
  const lunarMonthText = monthRaw || ''
  const lunarDayText = LUNAR_DAY_NAMES[dayNum - 1] || `${dayNum}`
  const solarTerm = getYearSolarTerms(year)[dateStr]

  const lunarFestivals: string[] = []
  if (!isLeap && lunarMonthText) {
    // 动态判定除夕（兼容大年三十与腊月廿九）
    if (lunarMonthText === '腊月' && dayNum >= 28) {
      const tomorrow = extractLunarParts(addDays(date, 1))
      if (!tomorrow.isLeap && tomorrow.monthRaw === '正月' && tomorrow.dayNum === 1) {
        lunarFestivals.push('除夕')
      }
    }
    const fixedLunar = LUNAR_FESTIVALS_MAP[`${lunarMonthText}-${dayNum}`]
    if (fixedLunar) {
      lunarFestivals.push(fixedLunar)
    }
  }

  const solarFestivals: string[] = []
  const mmdd = `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  const fixedSolar = SOLAR_FESTIVALS_MAP[mmdd]
  if (fixedSolar) {
    solarFestivals.push(fixedSolar)
  }

  // 浮动公历节日（母亲节 / 父亲节 / 感恩节）
  const dow = date.getDay()
  const nth = Math.ceil(day / 7)
  if (month === 5 && dow === 0 && nth === 2) {
    solarFestivals.push('母亲节')
  } else if (month === 6 && dow === 0 && nth === 3) {
    solarFestivals.push('父亲节')
  } else if (month === 11 && dow === 4 && nth === 4) {
    solarFestivals.push('感恩节')
  }

  let badgeText = lunarDayText
  let badgeKind: CalendarDayAlmanac['badgeKind'] = 'lunar-day'
  if (lunarFestivals.length > 0) {
    badgeText = lunarFestivals[0]
    badgeKind = 'festival'
  } else if (solarTerm === '清明') {
    badgeText = '清明'
    badgeKind = 'festival'
  } else if (solarFestivals.length > 0) {
    badgeText = solarFestivals[0]
    badgeKind = 'festival'
  } else if (solarTerm) {
    badgeText = solarTerm
    badgeKind = 'term'
  } else if (dayNum === 1 && lunarMonthText) {
    badgeText = lunarMonthText
    badgeKind = 'lunar-month'
  }

  const tags = [...lunarFestivals, ...(solarTerm ? [solarTerm] : []), ...solarFestivals]
  const uniqueTags = [...new Set(tags)]
  const lunarBase = lunarMonthText ? `农历${lunarMonthText}${lunarDayText}` : lunarDayText
  const fullLabel = uniqueTags.length > 0 ? `${lunarBase} · ${uniqueTags.join(' / ')}` : lunarBase

  const result: CalendarDayAlmanac = {
    lunarMonthText,
    lunarDayText,
    solarTerm,
    lunarFestivals,
    solarFestivals,
    badgeText,
    badgeKind,
    fullLabel
  }

  if (almanacCache.size > 1500) {
    almanacCache.clear()
  }
  almanacCache.set(dateStr, result)
  return result
}

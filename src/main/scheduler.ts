import { parseHmToSeconds, toDateStr, toDateTimeLocalStr } from '@shared/calendarUtils'
import type { HabitItem } from '@shared/types'
import type { StateStore } from './store'

export class ReminderScheduler {
  private store: StateStore
  private timer: NodeJS.Timeout | null = null
  private tickCounter = 0
  private lastMinuteBucket = -1
  private cachedTodayStr = ''
  private cachedMinuteStr = ''
  private paused = false

  constructor(store: StateStore) {
    this.store = store
  }

  public setPaused(paused: boolean): void {
    this.paused = paused
  }

  public start(): void {
    if (this.timer) return
    this.timer = setInterval(() => this.tick(), 1000)
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  private tick(): void {
    if (this.paused) return
    this.tickCounter++
    const now = new Date()
    const minuteBucket = Math.floor(now.getTime() / 60000)
    const minuteChanged = minuteBucket !== this.lastMinuteBucket
    if (minuteChanged || !this.cachedTodayStr) {
      this.lastMinuteBucket = minuteBucket
      this.cachedTodayStr = toDateStr(now)
      this.cachedMinuteStr = toDateTimeLocalStr(now)
    }

    const todayStr = this.cachedTodayStr
    const nowMinuteStr = this.cachedMinuteStr
    const nowSecOfDay = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()

    const state = this.store.getState()

    // 1. 仅在分钟跳变时扫描任务提醒时间到达，大幅降低平时 CPU 轮询开销
    if (minuteChanged) {
      for (const task of state.tasks) {
        if (task.completed) continue
        const triggerAt = task.snoozedUntil || task.reminderAt
        if (!triggerAt || task.reminderFired) continue

        if (nowMinuteStr >= triggerAt) {
          this.store.enqueueAlert(
            {
              id: `alert-task-${task.id}-${Date.now()}`,
              sourceType: 'task',
              sourceId: task.id,
              title: task.title,
              subtitle: task.deadline
                ? `截止时间：${task.deadline.replace('T', ' ')}`
                : task.subtasks.length > 0
                  ? `包含 ${task.subtasks.filter((s) => !s.completed).length} 项未完成事项`
                  : '预设的任务提醒时间已到',
              triggeredAt: now.toISOString(),
              quadrant: task.quadrant,
              color: task.color
            },
            task.id
          )
        }
      }
    }

    // 2. 检查习惯周期提醒（按需惰性构建数组，闲置零分配）
    const latestState = this.store.getState()
    if (latestState.habits.length === 0) return

    const workday = latestState.workday
    const lunchStartSec = parseHmToSeconds(workday.lunchStart)
    const lunchEndSec = parseHmToSeconds(workday.lunchEnd)
    const inLunchRange =
      workday.deductLunch &&
      lunchEndSec > lunchStartSec &&
      nowSecOfDay >= lunchStartSec &&
      nowSecOfDay < lunchEndSec

    let needsHabitUpdate = false
    for (const h of latestState.habits) {
      if (h.lastDate !== todayStr || h.enabled) {
        needsHabitUpdate = true
        break
      }
    }
    if (!needsHabitUpdate) return

    let habitsChanged = false
    const pendingHabitAlerts: HabitItem[] = []

    const nextHabits = latestState.habits.map((habit) => {
      let current = habit
      const mode = current.mode ?? 'countdown'

      // 跨天自动重置今日计数与已触发时段
      if (current.lastDate !== todayStr) {
        current = {
          ...current,
          lastDate: todayStr,
          todayCount: 0,
          firedScheduleTimes: [],
          snoozedUntil: undefined,
          remainingSeconds:
            mode === 'count'
              ? 0
              : mode === 'schedule'
                ? this.computeScheduleRemaining(current.scheduleTimes, nowSecOfDay)
                : current.intervalMinutes * 60
        }
        habitsChanged = true
      }

      if (!current.enabled || mode === 'count') return current

      // 若该习惯已经在弹窗队列等待用户确认，则暂停计时不重复刷屏
      const alreadyAlerting = latestState.alerts.some(
        (a) => a.sourceType === 'habit' && a.sourceId === current.id
      )

      if (mode === 'schedule') {
        if (current.pauseInLunch && inLunchRange) return current

        const nowHm = nowMinuteStr.slice(11, 16)
        const slots = current.scheduleTimes || []
        const fired = current.firedScheduleTimes || []
        const nextRem = current.snoozedUntil
          ? Math.max(0, current.remainingSeconds - 1)
          : this.computeScheduleRemaining(slots, nowSecOfDay)
        if (nextRem !== current.remainingSeconds) {
          habitsChanged = true
        }

        if (!alreadyAlerting && minuteChanged) {
          if (current.snoozedUntil && nowMinuteStr >= current.snoozedUntil) {
            habitsChanged = true
            pendingHabitAlerts.push(current)
            return {
              ...current,
              snoozedUntil: undefined,
              remainingSeconds: this.computeScheduleRemaining(slots, nowSecOfDay)
            }
          }
          if (slots.includes(nowHm) && !fired.includes(nowHm)) {
            habitsChanged = true
            pendingHabitAlerts.push(current)
            return {
              ...current,
              firedScheduleTimes: [...fired, nowHm],
              remainingSeconds: nextRem
            }
          }
        }

        return {
          ...current,
          remainingSeconds: nextRem
        }
      }

      const activeStartSec = parseHmToSeconds(current.activeStart)
      const activeEndSec = parseHmToSeconds(current.activeEnd)
      const inActiveWindow =
        activeEndSec > activeStartSec
          ? nowSecOfDay >= activeStartSec && nowSecOfDay <= activeEndSec
          : true

      if (!inActiveWindow) return current
      if (current.pauseInLunch && inLunchRange) return current
      if (alreadyAlerting) return current

      const nextRem = Math.max(0, current.remainingSeconds - 1)
      habitsChanged = true

      if (nextRem <= 0) {
        pendingHabitAlerts.push(current)
        return {
          ...current,
          remainingSeconds: current.intervalMinutes * 60
        }
      }

      return {
        ...current,
        remainingSeconds: nextRem
      }
    })

    if (habitsChanged) {
      // 每 120 秒做一次磁盘持久化（应用退出时会同步落盘），避免高频磁盘 IO
      this.store.updateHabitsTick(nextHabits, this.tickCounter % 120 === 0)
    }

    for (const h of pendingHabitAlerts) {
      const mode = h.mode ?? 'countdown'
      const subtitle =
        mode === 'schedule'
          ? `今日已完成 ${h.todayCount} / ${h.dailyTarget} 次 · 定点时段提醒（${(h.scheduleTimes || []).join(' / ')}）`
          : `今日已完成 ${h.todayCount} / ${h.dailyTarget} 次 · 每 ${h.intervalMinutes} 分钟提醒`
      this.store.enqueueAlert({
        id: `alert-habit-${h.id}-${Date.now()}`,
        sourceType: 'habit',
        sourceId: h.id,
        title: h.title,
        subtitle,
        triggeredAt: now.toISOString(),
        habitIcon: h.icon,
        todayCount: h.todayCount,
        dailyTarget: h.dailyTarget
      })
    }
  }

  private computeScheduleRemaining(times: string[] | undefined, nowSecOfDay: number): number {
    if (!times || times.length === 0) return 0
    const sorted = [...times].filter((t) => /^\d{2}:\d{2}$/.test(t)).sort()
    if (sorted.length === 0) return 0
    for (const hm of sorted) {
      const sec = parseHmToSeconds(hm)
      if (sec > nowSecOfDay) {
        return sec - nowSecOfDay
      }
    }
    return 86400 - nowSecOfDay + parseHmToSeconds(sorted[0])
  }
}

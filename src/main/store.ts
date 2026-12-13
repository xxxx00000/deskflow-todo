import { app, BrowserWindow } from 'electron'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { join } from 'path'
import { addDays, format } from 'date-fns'
import { computeNextRecurrenceDates, toDateStr, toDateTimeLocalStr } from '@shared/calendarUtils'
import {
  BUILTIN_THEMES,
  type AlertItem,
  type AppSettings,
  type AppState,
  type CapsuleDockMode,
  type ClockConfig,
  type CountdownItem,
  type CreateIconBoxPayload,
  type CreateStickyPayload,
  type DailyFocusState,
  type DesktopLayoutPreset,
  type DesktopScannedEntry,
  type EdgeCapsuleConfig,
  type HabitItem,
  type HabitTickPayload,
  type IconBox,
  type IconBoxEntry,
  type LaunchpadItem,
  type PomodoroState,
  type StickyNote,
  type SysmonConfig,
  type Task,
  type VisualTheme,
  type WidgetKind,
  type WidgetWindowConfig,
  type WorkdayConfig
} from '@shared/types'

const DISPLAY_ONLY_KINDS: WidgetKind[] = [
  'clock',
  'countdown',
  'worktime',
  'yearprogress',
  'sysmon'
]

const SINGLETON_WIDGET_KINDS: WidgetKind[] = [
  'clock',
  'calendar',
  'quadrant',
  'tasks',
  'countdown',
  'worktime',
  'habit',
  'pomodoro',
  'sysmon',
  'launchpad',
  'yearprogress',
  'dailyfocus'
]

function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export function createDefaultWidgetConfig(
  id: string,
  kind: WidgetKind,
  overrides: Partial<WidgetWindowConfig> = {}
): WidgetWindowConfig {
  const defaultsByKind: Record<
    WidgetKind,
    { width: number; height: number; x: number; y: number; hideInPresentation: boolean; enabled: boolean }
  > = {
    clock: { width: 310, height: 175, x: 196, y: 28, hideInPresentation: false, enabled: true },
    calendar: { width: 470, height: 370, x: 960, y: 28, hideInPresentation: false, enabled: true },
    quadrant: { width: 450, height: 340, x: 960, y: 414, hideInPresentation: false, enabled: true },
    tasks: { width: 330, height: 400, x: 196, y: 218, hideInPresentation: false, enabled: true },
    sticky: { width: 310, height: 240, x: 196, y: 634, hideInPresentation: true, enabled: true },
    iconbox: { width: 340, height: 260, x: 44, y: 40, hideInPresentation: false, enabled: true },
    countdown: { width: 300, height: 205, x: 542, y: 668, hideInPresentation: false, enabled: true },
    worktime: { width: 320, height: 205, x: 620, y: 445, hideInPresentation: true, enabled: true },
    habit: { width: 340, height: 225, x: 600, y: 28, hideInPresentation: false, enabled: true },
    pomodoro: { width: 310, height: 230, x: 542, y: 218, hideInPresentation: false, enabled: false },
    sysmon: { width: 300, height: 195, x: 542, y: 460, hideInPresentation: false, enabled: false },
    launchpad: { width: 330, height: 220, x: 960, y: 520, hideInPresentation: true, enabled: false },
    yearprogress: { width: 300, height: 215, x: 620, y: 260, hideInPresentation: false, enabled: false },
    dailyfocus: { width: 320, height: 215, x: 196, y: 440, hideInPresentation: true, enabled: false }
  }

  const base = defaultsByKind[kind]
  return {
    id,
    kind,
    enabled: base.enabled,
    x: base.x,
    y: base.y,
    width: base.width,
    height: base.height,
    pinToBottom: true,
    alwaysOnTop: false,
    lockPosition: false,
    clickThrough: false,
    opacityMode: 'background',
    bgOpacity: 0.82,
    windowOpacity: 0.98,
    hideInPresentation: base.hideInPresentation,
    ...overrides
  }
}

export function createInitialState(): AppState {
  const now = new Date()
  const today = toDateStr(now)
  const tomorrow = toDateStr(addDays(now, 1))
  const inThreeDays = toDateStr(addDays(now, 3))
  const inSevenDays = toDateStr(addDays(now, 7))
  const nowIso = now.toISOString()

  const note1Id = 'note-welcome'

  const sampleTasks: Task[] = [
    {
      id: 'task-span-demo',
      title: '核心模块需求评审与原型联调',
      description: '跨多天任务示例：在桌面日历组件中将自动显示为横跨多天的连续彩色横条',
      color: 'blue',
      quadrant: 'q1',
      startDate: today,
      endDate: inThreeDays,
      durationMinutes: 180,
      deadline: `${inThreeDays}T18:00`,
      recurrence: 'none',
      subtasks: [
        { id: 'sub-1', title: '梳理业务边界与异常流', completed: true, completedAt: nowIso },
        { id: 'sub-2', title: '对齐日历与四象限联动细节', completed: false },
        { id: 'sub-3', title: '输出验收清单并归档', completed: false }
      ],
      completed: false,
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: 'task-single-demo',
      title: '整理今日待办并规划优先级',
      description: '单日任务示例：仅设置了单个排期日期，在日历对应当天格子内显示',
      color: 'emerald',
      quadrant: 'q2',
      startDate: today,
      durationMinutes: 30,
      recurrence: 'daily',
      subtasks: [
        { id: 'sub-4', title: '把紧急事项拖入 Q1 象限', completed: false },
        { id: 'sub-5', title: '检查今日提醒时间设置', completed: false }
      ],
      completed: false,
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: 'task-deadline-demo',
      title: '提交月度阶段总结材料',
      description: '仅设置截止时间示例：日历中自动在截止日显示「截止」标记',
      color: 'rose',
      quadrant: 'q1',
      deadline: `${tomorrow}T17:30`,
      recurrence: 'none',
      subtasks: [],
      completed: false,
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: 'task-q3-demo',
      title: '回复协作群消息与审批单确认',
      description: '',
      color: 'cyan',
      quadrant: 'q3',
      startDate: today,
      durationMinutes: 20,
      recurrence: 'workdays',
      subtasks: [],
      completed: false,
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      id: 'task-q4-demo',
      title: '周末整理书桌与电子阅读清单',
      description: '',
      color: 'violet',
      quadrant: 'q4',
      recurrence: 'none',
      subtasks: [{ id: 'sub-6', title: '挑选下一本技术或人文书籍', completed: false }],
      completed: false,
      createdAt: nowIso,
      updatedAt: nowIso
    }
  ]

  const stickyNotes: StickyNote[] = [
    {
      id: note1Id,
      title: '桌面快捷操作贴士',
      content:
        '• 开启「鼠标穿透」后，按住 Alt 键即可临时点击勾选！\n• 选中本便签任意文字，点底部按钮可一键转为待办任务\n• 按 Alt + Space 随时极速新建任务\n• 开会投屏按 Alt + Shift + P 一键隐藏下班进度条与便签',
      theme: 'yellow',
      updatedAt: nowIso
    }
  ]

  const countdowns: CountdownItem[] = [
    {
      id: 'cd-1',
      title: '下一阶段里程碑发布',
      targetAt: `${inSevenDays}T18:00`,
      countUpAfterExpiry: true,
      color: 'amber'
    },
    {
      id: 'cd-2',
      title: '月度总结提交截止',
      targetAt: `${tomorrow}T17:30`,
      linkedTaskId: 'task-deadline-demo',
      countUpAfterExpiry: false,
      color: 'rose'
    }
  ]

  const workday: WorkdayConfig = {
    startTime: '09:00',
    endTime: '18:00',
    deductLunch: true,
    lunchStart: '12:00',
    lunchEnd: '13:30',
    workDays: [1, 2, 3, 4, 5],
    motto: '专注当下，准点下班'
  }

  const habits: HabitItem[] = [
    {
      id: 'habit-water',
      title: '喝一杯温水',
      icon: 'droplet',
      intervalMinutes: 45,
      dailyTarget: 8,
      enabled: true,
      activeStart: '09:00',
      activeEnd: '18:30',
      pauseInLunch: true,
      remainingSeconds: 45 * 60,
      todayCount: 2,
      lastDate: today,
      history: { [today]: 2 }
    },
    {
      id: 'habit-move',
      title: '起身活动拉伸一下',
      icon: 'activity',
      intervalMinutes: 60,
      dailyTarget: 6,
      enabled: true,
      activeStart: '09:00',
      activeEnd: '18:30',
      pauseInLunch: true,
      remainingSeconds: 60 * 60,
      todayCount: 1,
      lastDate: today,
      history: { [today]: 1 }
    }
  ]

  const widgets: Record<string, WidgetWindowConfig> = {
    clock: createDefaultWidgetConfig('clock', 'clock'),
    calendar: createDefaultWidgetConfig('calendar', 'calendar'),
    quadrant: createDefaultWidgetConfig('quadrant', 'quadrant'),
    tasks: createDefaultWidgetConfig('tasks', 'tasks'),
    [`sticky:${note1Id}`]: createDefaultWidgetConfig(`sticky:${note1Id}`, 'sticky', {
      noteId: note1Id
    }),
    countdown: createDefaultWidgetConfig('countdown', 'countdown'),
    worktime: createDefaultWidgetConfig('worktime', 'worktime'),
    habit: createDefaultWidgetConfig('habit', 'habit'),
    pomodoro: createDefaultWidgetConfig('pomodoro', 'pomodoro'),
    sysmon: createDefaultWidgetConfig('sysmon', 'sysmon'),
    launchpad: createDefaultWidgetConfig('launchpad', 'launchpad'),
    yearprogress: createDefaultWidgetConfig('yearprogress', 'yearprogress'),
    dailyfocus: createDefaultWidgetConfig('dailyfocus', 'dailyfocus')
  }

  const pomodoro: PomodoroState = {
    workMinutes: 25,
    breakMinutes: 5,
    todayCount: 0,
    lastDate: today
  }

  const launchpad: LaunchpadItem[] = [
    { id: 'lp-1', name: 'DeepSeek', target: 'https://chat.deepseek.com', kind: 'url', color: 'blue' },
    { id: 'lp-2', name: 'GitHub', target: 'https://github.com', kind: 'url', color: 'violet' },
    { id: 'lp-3', name: '哔哩哔哩', target: 'https://www.bilibili.com', kind: 'url', color: 'rose' }
  ]

  const dailyFocus: DailyFocusState = {
    date: today,
    mitTitle: '优先推进今日最核心的 1 项关键任务',
    mitDone: false,
    mood: 'focused',
    quotes: [
      '完成比完美更重要，先迈出第一步。',
      '把注意力留给当下真正有价值的事。',
      '保持节奏，适时喝水休息，效率自然来。',
      '每一次微小的勾选，都在推进更大的目标。'
    ],
    quoteIdx: 0
  }

  const sysmonConfig: SysmonConfig = {
    enabledMetrics: ['cpu_usage', 'gpu_usage', 'gpu_vram', 'gpu_temp', 'ram_usage', 'net_speed'],
    layoutMode: 'bars'
  }

  const capsule: EdgeCapsuleConfig = {
    enabled: true,
    side: 'right',
    dockMode: 'right',
    yRatio: 0.36,
    alwaysOnTop: true,
    hideInPresentation: true
  }

  const clockConfig: ClockConfig = {
    style: 'classic',
    subtitleMode: 'auto',
    customText: '保持热爱，专注当下',
    showSeconds: true,
    use24Hour: true,
    showDate: true,
    showTaskBadge: true
  }

  return {
    tasks: sampleTasks,
    stickyNotes,
    iconBoxes: [],
    countdowns,
    workday,
    habits,
    pomodoro,
    launchpad,
    dailyFocus,
    sysmonConfig,
    clockConfig,
    capsule,
    widgets,
    alerts: [],
    missedAlertsInPresentation: [],
    settings: {
      consoleStyle: 'follow-theme',
      autoCompleteParentWhenAllSubtasksDone: true,
      soundEnabled: true,
      presentationMode: false,
      launchAtLogin: false,
      iconSafeLeftPx: 190,
      quickAddShortcut: 'Alt+Space',
      newStickyShortcut: 'Alt+N',
      presentationShortcut: 'Alt+Shift+P',
      toggleClickThroughShortcut: 'Alt+Shift+L',
      doubleClickDesktopHide: true,
      desktopQuickHidden: false,
      hideNativeDesktopIcons: false
    },
    activeThemeId: 'minimal-dark',
    customThemes: []
  }
}

export class StateStore {
  private state: AppState
  private dataFilePath: string
  private backupDirPath: string
  private saveTimer: NodeJS.Timeout | null = null
  private broadcastTimer: NodeJS.Timeout | null = null
  private lastBroadcastAt = 0
  private lastBackupDate = ''
  private listeners: Array<(state: AppState) => void> = []

  constructor() {
    const userData = app.getPath('userData')
    mkdirSync(userData, { recursive: true })
    this.dataFilePath = join(userData, 'deskflow-state.json')
    this.backupDirPath = join(userData, 'backups')
    mkdirSync(this.backupDirPath, { recursive: true })
    this.state = this.loadFromDisk()
  }

  private loadFromDisk(): AppState {
    const fallback = createInitialState()
    let sourcePath = this.dataFilePath
    let migratingLegacy = false

    if (!existsSync(this.dataFilePath)) {
      const legacyPath = join(app.getPath('appData'), 'Electron', 'deskflow-state.json')
      if (existsSync(legacyPath)) {
        sourcePath = legacyPath
        migratingLegacy = true
      } else {
        this.writeAtomically(fallback)
        return fallback
      }
    }

    try {
      const raw = readFileSync(sourcePath, 'utf-8')
      const parsed = JSON.parse(raw) as Partial<AppState>
      const mergedWidgets =
        parsed.widgets && Object.keys(parsed.widgets).length > 0 ? { ...parsed.widgets } : fallback.widgets

      // 回填升级后新增的桌面组件（老用户默认开启 clock，其余 5 款在控制台默认关闭可按需开启）
      for (const kind of SINGLETON_WIDGET_KINDS) {
        if (!mergedWidgets[kind]) {
          mergedWidgets[kind] = createDefaultWidgetConfig(kind, kind, {
            enabled: kind === 'clock'
          })
        }
      }

      // 迁移修复：防止旧版极低透明度配置导致组件不可见；补全 alwaysOnTop 并保障与 pinToBottom 互斥
      for (const [id, w] of Object.entries(mergedWidgets)) {
        if (!w) continue
        const isTop = Boolean(w.alwaysOnTop)
        mergedWidgets[id] = {
          ...w,
          alwaysOnTop: isTop,
          pinToBottom: isTop ? false : w.pinToBottom,
          bgOpacity: migratingLegacy && w.bgOpacity < 0.15 ? 0.82 : w.bgOpacity
        }
      }

      const iconBoxes = Array.isArray(parsed.iconBoxes) ? parsed.iconBoxes : []
      const boxIdSet = new Set(iconBoxes.map((b) => b.id))
      for (const box of iconBoxes) {
        const wId = `iconbox:${box.id}`
        if (!mergedWidgets[wId]) {
          const isSideDocked = box.edgeDock === 'left' || box.edgeDock === 'right'
          const isTopDocked = box.edgeDock === 'top'
          mergedWidgets[wId] = createDefaultWidgetConfig(wId, 'iconbox', {
            boxId: box.id,
            width: isSideDocked ? 32 : box.expandedWidth || 340,
            height: isSideDocked
              ? 128
              : isTopDocked || box.collapsed
                ? 42
                : box.expandedHeight || 260
          })
        }
      }
      for (const [id, w] of Object.entries(mergedWidgets)) {
        if (w?.kind === 'iconbox' && w.boxId && !boxIdSet.has(w.boxId)) {
          delete mergedWidgets[id]
        }
      }

      const customThemes = Array.isArray(parsed.customThemes) ? parsed.customThemes : []
      const rawSettings = (parsed.settings || {}) as Partial<AppSettings> & { theme?: 'dark' | 'light' }
      const { theme: legacyTheme, ...restRawSettings } = rawSettings
      const settings: AppSettings = {
        ...fallback.settings,
        ...restRawSettings,
        consoleStyle: rawSettings.consoleStyle || fallback.settings.consoleStyle,
        iconSafeLeftPx: rawSettings.iconSafeLeftPx ?? 190,
        newStickyShortcut: rawSettings.newStickyShortcut ?? 'Alt+N',
        doubleClickDesktopHide: rawSettings.doubleClickDesktopHide ?? true,
        desktopQuickHidden: false,
        hideNativeDesktopIcons: rawSettings.hideNativeDesktopIcons ?? false
      }
      let activeThemeId = parsed.activeThemeId || ''
      const allThemes = [...BUILTIN_THEMES, ...customThemes]
      const matchedTheme = allThemes.find((t) => t.id === activeThemeId)
      if (!matchedTheme) {
        activeThemeId = legacyTheme === 'light' ? 'minimal-light' : 'minimal-dark'
      }

      const rawCapsule = (parsed.capsule || {}) as Partial<EdgeCapsuleConfig>
      const migratedDockMode: CapsuleDockMode =
        rawCapsule.dockMode === 'left' ||
        rawCapsule.dockMode === 'right' ||
        rawCapsule.dockMode === 'float'
          ? rawCapsule.dockMode
          : rawCapsule.side === 'left'
            ? 'left'
            : 'right'

      const loaded: AppState = {
        ...fallback,
        ...parsed,
        iconBoxes,
        settings,
        workday: { ...fallback.workday, ...(parsed.workday || {}) },
        pomodoro: { ...fallback.pomodoro, ...(parsed.pomodoro || {}) },
        launchpad: Array.isArray(parsed.launchpad) ? parsed.launchpad : fallback.launchpad,
        dailyFocus: { ...fallback.dailyFocus, ...(parsed.dailyFocus || {}) },
        sysmonConfig: {
          ...fallback.sysmonConfig,
          ...(parsed.sysmonConfig || {}),
          enabledMetrics: Array.isArray(parsed.sysmonConfig?.enabledMetrics)
            ? parsed.sysmonConfig.enabledMetrics
            : fallback.sysmonConfig.enabledMetrics
        },
        clockConfig: {
          ...fallback.clockConfig,
          ...(parsed.clockConfig || {})
        },
        capsule: {
          ...fallback.capsule,
          ...rawCapsule,
          dockMode: migratedDockMode,
          side: migratedDockMode === 'left' ? 'left' : migratedDockMode === 'right' ? 'right' : (rawCapsule.side ?? fallback.capsule.side)
        },
        widgets: mergedWidgets,
        alerts: parsed.alerts || [],
        missedAlertsInPresentation: parsed.missedAlertsInPresentation || [],
        activeThemeId,
        customThemes
      }

      if (migratingLegacy) {
        this.writeAtomically(loaded)
      }
      return loaded
    } catch (err) {
      console.error('[Store] Failed to parse state file, using initial state:', err)
      return fallback
    }
  }

  private writeAtomically(data: AppState): void {
    try {
      const tmp = `${this.dataFilePath}.tmp`
      const json = JSON.stringify(data, null, 2)
      writeFileSync(tmp, json, 'utf-8')
      renameSync(tmp, this.dataFilePath)

      const today = format(new Date(), 'yyyy-MM-dd')
      if (this.lastBackupDate !== today) {
        this.lastBackupDate = today
        writeFileSync(join(this.backupDirPath, `deskflow-backup-${today}.json`), json, 'utf-8')
      }
    } catch (err) {
      console.error('[Store] Atomic write failed:', err)
    }
  }

  private scheduleSave(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer)
    this.saveTimer = setTimeout(() => {
      this.writeAtomically(this.state)
      this.saveTimer = null
    }, 150)
  }

  public flushSync(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer)
      this.saveTimer = null
    }
    if (this.broadcastTimer) {
      clearTimeout(this.broadcastTimer)
      this.broadcastTimer = null
    }
    this.writeAtomically(this.state)
  }

  public getState(): AppState {
    return this.state
  }

  public onChange(listener: (state: AppState) => void): () => void {
    this.listeners.push(listener)
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener)
    }
  }

  public broadcast(): void {
    this.lastBroadcastAt = Date.now()
    for (const listener of this.listeners) {
      listener(this.state)
    }
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send('state:updated', this.state)
      }
    }
  }

  private scheduleBroadcast(immediate = false): void {
    if (immediate) {
      if (this.broadcastTimer) {
        clearTimeout(this.broadcastTimer)
        this.broadcastTimer = null
      }
      this.broadcast()
      return
    }

    const elapsed = Date.now() - this.lastBroadcastAt
    if (elapsed >= 16 && !this.broadcastTimer) {
      this.broadcast()
      return
    }
    if (!this.broadcastTimer) {
      this.broadcastTimer = setTimeout(
        () => {
          this.broadcastTimer = null
          this.broadcast()
        },
        Math.max(1, 16 - elapsed)
      )
    }
  }

  private commit(next: AppState, immediate = false): AppState {
    this.state = next
    if (immediate) {
      this.writeAtomically(this.state)
    } else {
      this.scheduleSave()
    }
    this.scheduleBroadcast(immediate)
    return this.state
  }

  // ==================== 任务与子事项操作 ====================

  public upsertTask(
    payload: Partial<Task> & { title: string }
  ): Task {
    const nowIso = new Date().toISOString()
    const existingIdx = payload.id ? this.state.tasks.findIndex((t) => t.id === payload.id) : -1

    if (existingIdx >= 0) {
      const prev = this.state.tasks[existingIdx]
      const reminderChanged = payload.reminderAt !== undefined && payload.reminderAt !== prev.reminderAt
      const nextColor = payload.color ?? prev.color
      const nextCustomHex =
        nextColor === 'custom'
          ? payload.customColorHex || prev.customColorHex || '#ff375f'
          : undefined
      const updated: Task = {
        ...prev,
        ...payload,
        title: payload.title.trim() || prev.title,
        color: nextColor,
        customColorHex: nextCustomHex,
        snoozedUntil: reminderChanged ? undefined : payload.snoozedUntil ?? prev.snoozedUntil,
        reminderFired: reminderChanged ? false : payload.reminderFired ?? prev.reminderFired,
        updatedAt: nowIso
      }
      const nextTasks = [...this.state.tasks]
      nextTasks[existingIdx] = updated

      // 若有绑定该任务的倒计时，自动同步截止时间
      const nextCountdowns = this.state.countdowns.map((cd) =>
        cd.linkedTaskId === updated.id && updated.deadline
          ? { ...cd, targetAt: updated.deadline, title: cd.title || updated.title }
          : cd
      )

      this.commit({ ...this.state, tasks: nextTasks, countdowns: nextCountdowns })
      return updated
    }

    const createdColor = payload.color ?? 'blue'
    const created: Task = {
      id: payload.id || uid('task'),
      title: payload.title.trim(),
      description: payload.description ?? '',
      color: createdColor,
      customColorHex:
        createdColor === 'custom' ? payload.customColorHex || '#ff375f' : undefined,
      quadrant: payload.quadrant ?? 'q2',
      startDate: payload.startDate || undefined,
      endDate: payload.endDate || undefined,
      durationMinutes: payload.durationMinutes,
      deadline: payload.deadline || undefined,
      reminderAt: payload.reminderAt || undefined,
      reminderFired: false,
      recurrence: payload.recurrence ?? 'none',
      subtasks: (payload.subtasks ?? []).map((s) => ({
        id: s.id || uid('sub'),
        title: s.title,
        completed: Boolean(s.completed),
        completedAt: s.completed ? s.completedAt || nowIso : undefined
      })),
      completed: Boolean(payload.completed),
      completedAt: payload.completed ? nowIso : undefined,
      createdAt: nowIso,
      updatedAt: nowIso
    }

    this.commit({ ...this.state, tasks: [created, ...this.state.tasks] })
    return created
  }

  public deleteTask(taskId: string): void {
    this.commit({
      ...this.state,
      tasks: this.state.tasks.filter((t) => t.id !== taskId),
      alerts: this.state.alerts.filter((a) => !(a.sourceType === 'task' && a.sourceId === taskId))
    })
  }

  /**
   * 直接切换父任务完成状态
   * 规则：未勾的子事项保留原本勾选状态不变，随父任务整体归档置灰；若配置了周期重复则自动生成下一期任务
   */
  public toggleTask(taskId: string): void {
    const nowIso = new Date().toISOString()
    let spawnedRecurring: Task | null = null

    const nextTasks = this.state.tasks.map((task) => {
      if (task.id !== taskId) return task
      const nextCompleted = !task.completed
      if (nextCompleted && task.recurrence !== 'none') {
        spawnedRecurring = this.buildNextRecurringTask(task, nowIso)
      }
      return {
        ...task,
        completed: nextCompleted,
        completedAt: nextCompleted ? nowIso : undefined,
        snoozedUntil: nextCompleted ? undefined : task.snoozedUntil,
        updatedAt: nowIso
      }
    })

    if (spawnedRecurring) {
      nextTasks.unshift(spawnedRecurring)
    }

    this.commit({
      ...this.state,
      tasks: nextTasks,
      alerts: this.state.alerts.filter(
        (a) => !(a.sourceType === 'task' && a.sourceId === taskId && nextTasks.find((t) => t.id === taskId)?.completed)
      )
    })
  }

  /**
   * 切换子事项勾选状态
   * 规则：当设置开启时，全部子事项勾选 -> 自动完成父任务；反向取消任一子事项 -> 恢复父任务未完成
   */
  public toggleSubtask(taskId: string, subtaskId: string): void {
    const nowIso = new Date().toISOString()
    const autoParent = this.state.settings.autoCompleteParentWhenAllSubtasksDone
    let spawnedRecurring: Task | null = null

    const nextTasks = this.state.tasks.map((task) => {
      if (task.id !== taskId) return task
      const nextSubtasks = task.subtasks.map((sub) => {
        if (sub.id !== subtaskId) return sub
        const nextDone = !sub.completed
        return {
          ...sub,
          completed: nextDone,
          completedAt: nextDone ? nowIso : undefined
        }
      })

      let nextParentCompleted = task.completed
      let nextParentCompletedAt = task.completedAt

      if (autoParent && nextSubtasks.length > 0) {
        const allDone = nextSubtasks.every((s) => s.completed)
        if (allDone && !task.completed) {
          nextParentCompleted = true
          nextParentCompletedAt = nowIso
          if (task.recurrence !== 'none') {
            spawnedRecurring = this.buildNextRecurringTask(task, nowIso)
          }
        } else if (!allDone && task.completed) {
          nextParentCompleted = false
          nextParentCompletedAt = undefined
        }
      }

      return {
        ...task,
        subtasks: nextSubtasks,
        completed: nextParentCompleted,
        completedAt: nextParentCompletedAt,
        updatedAt: nowIso
      }
    })

    if (spawnedRecurring) {
      nextTasks.unshift(spawnedRecurring)
    }

    this.commit({ ...this.state, tasks: nextTasks })
  }

  public addSubtask(taskId: string, title: string): void {
    const trimmed = title.trim()
    if (!trimmed) return
    const nowIso = new Date().toISOString()
    const autoParent = this.state.settings.autoCompleteParentWhenAllSubtasksDone

    const nextTasks = this.state.tasks.map((t) => {
      if (t.id !== taskId) return t
      return {
        ...t,
        subtasks: [...t.subtasks, { id: uid('sub'), title: trimmed, completed: false }],
        completed: autoParent ? false : t.completed,
        completedAt: autoParent ? undefined : t.completedAt,
        updatedAt: nowIso
      }
    })
    this.commit({ ...this.state, tasks: nextTasks })
  }

  /** 一键将逾期任务顺延到今天 */
  public postponeOverdueTasksToToday(taskId?: string): void {
    const now = new Date()
    const todayStr = toDateStr(now)
    const nowIso = now.toISOString()

    const nextTasks = this.state.tasks.map((task) => {
      if (task.completed) return task
      if (taskId && task.id !== taskId) return task

      const isOverdue =
        (task.deadline && task.deadline < toDateTimeLocalStr(now)) ||
        ((task.endDate || task.startDate) && (task.endDate || task.startDate)! < todayStr)

      if (!isOverdue) return task

      const nextDeadline =
        task.deadline && task.deadline.slice(0, 10) < todayStr
          ? `${todayStr}${task.deadline.slice(10)}`
          : task.deadline

      return {
        ...task,
        startDate: task.startDate ? todayStr : task.startDate,
        endDate: task.endDate && task.endDate < todayStr ? todayStr : task.endDate,
        deadline: nextDeadline,
        updatedAt: nowIso
      }
    })

    this.commit({ ...this.state, tasks: nextTasks })
  }

  private buildNextRecurringTask(task: Task, nowIso: string): Task | null {
    const nextDates = computeNextRecurrenceDates(task)
    if (!nextDates) return null
    return {
      ...task,
      id: uid('task'),
      startDate: nextDates.startDate,
      endDate: nextDates.endDate,
      deadline: nextDates.deadline,
      reminderAt: nextDates.reminderAt,
      snoozedUntil: undefined,
      reminderFired: false,
      completed: false,
      completedAt: undefined,
      subtasks: task.subtasks.map((s) => ({
        id: uid('sub'),
        title: s.title,
        completed: false
      })),
      createdAt: nowIso,
      updatedAt: nowIso
    }
  }

  // ==================== 便签操作 ====================

  public createStickyNote(partial?: CreateStickyPayload): StickyNote {
    const nowIso = new Date().toISOString()
    const id = uid('note')
    const fromCapsule = Boolean(partial?.fromCapsule)
    const minimizedToCapsule = Boolean(partial?.minimizedToCapsule)
    const note: StickyNote = {
      id,
      title: partial?.title ?? '新建便签',
      content: partial?.content ?? '',
      theme: partial?.theme ?? 'yellow',
      fromCapsule,
      minimizedToCapsule,
      updatedAt: nowIso
    }
    const widgetId = `sticky:${id}`
    const isTop = Boolean(partial?.alwaysOnTop)
    const offset = (this.state.stickyNotes.length % 6) * 26
    const widgetCfg = createDefaultWidgetConfig(widgetId, 'sticky', {
      noteId: id,
      enabled: !minimizedToCapsule,
      alwaysOnTop: isTop,
      pinToBottom: !isTop,
      x: partial?.x ?? (isTop ? 560 + offset : 60 + offset),
      y: partial?.y ?? (isTop ? 140 + offset : 440 + offset)
    })

    this.commit({
      ...this.state,
      stickyNotes: [...this.state.stickyNotes, note],
      widgets: { ...this.state.widgets, [widgetId]: widgetCfg }
    })
    return note
  }

  public updateStickyNote(id: string, patch: Partial<StickyNote>): void {
    const nowIso = new Date().toISOString()
    const nextNotes = this.state.stickyNotes.map((n) =>
      n.id === id ? { ...n, ...patch, updatedAt: nowIso } : n
    )
    const widgetId = `sticky:${id}`
    const existingWidget = this.state.widgets[widgetId]
    const nextWidgets =
      patch.minimizedToCapsule !== undefined && existingWidget
        ? {
            ...this.state.widgets,
            [widgetId]: { ...existingWidget, enabled: !patch.minimizedToCapsule }
          }
        : this.state.widgets

    this.commit({ ...this.state, stickyNotes: nextNotes, widgets: nextWidgets })
  }

  public deleteStickyNote(id: string): void {
    const widgetId = `sticky:${id}`
    const nextWidgets = { ...this.state.widgets }
    delete nextWidgets[widgetId]
    this.commit({
      ...this.state,
      stickyNotes: this.state.stickyNotes.filter((n) => n.id !== id),
      widgets: nextWidgets
    })
  }

  // ==================== 仿 Coodesker 桌面图标收纳盒与一键隐藏 ====================

  public createIconBox(partial?: CreateIconBoxPayload): IconBox {
    const nowIso = new Date().toISOString()
    const id = uid('box')
    const mode = partial?.mode ?? 'custom'
    const expandedWidth = Math.max(240, partial?.width ?? 340)
    const expandedHeight = Math.max(160, partial?.height ?? 260)
    const box: IconBox = {
      id,
      title:
        (partial?.title || (mode === 'folder-portal' ? '文件夹映射' : '桌面图标收纳盒')).trim() ||
        '桌面图标收纳盒',
      mode,
      portalFolderPath: partial?.portalFolderPath,
      viewMode: 'grid',
      sortBy: 'type',
      accentColor: partial?.accentColor ?? 'blue',
      collapsed: false,
      edgeDock: null,
      expandedWidth,
      expandedHeight,
      entries: partial?.entries ?? [],
      updatedAt: nowIso
    }

    const widgetId = `iconbox:${id}`
    const existingCount = (this.state.iconBoxes || []).length
    const col = existingCount % 2
    const row = Math.floor(existingCount / 2) % 3
    const widgetCfg = createDefaultWidgetConfig(widgetId, 'iconbox', {
      boxId: id,
      enabled: true,
      x: partial?.x ?? 36 + col * 360,
      y: partial?.y ?? 36 + row * 276,
      width: expandedWidth,
      height: expandedHeight
    })

    this.commit({
      ...this.state,
      iconBoxes: [...(this.state.iconBoxes || []), box],
      widgets: { ...this.state.widgets, [widgetId]: widgetCfg }
    })
    return box
  }

  public updateIconBox(id: string, patch: Partial<IconBox>): void {
    const nowIso = new Date().toISOString()
    const widgetId = `iconbox:${id}`
    const existingWidget = this.state.widgets[widgetId]
    let nextWidgets = this.state.widgets

    const nextBoxes = (this.state.iconBoxes || []).map((box) => {
      if (box.id !== id) return box
      const prevEdgeDock = box.edgeDock ?? null
      const nextEdgeDock = patch.edgeDock !== undefined ? patch.edgeDock : prevEdgeDock

      let expandedWidth =
        patch.expandedWidth ??
        box.expandedWidth ??
        (existingWidget && existingWidget.width >= 240 ? existingWidget.width : 340)
      let expandedHeight = patch.expandedHeight ?? box.expandedHeight ?? 260

      if (patch.edgeDock !== undefined && patch.edgeDock !== prevEdgeDock && existingWidget) {
        if (!prevEdgeDock && !box.collapsed) {
          if (existingWidget.width >= 240) expandedWidth = existingWidget.width
          if (existingWidget.height > 80) expandedHeight = existingWidget.height
        }
        if (patch.edgeDock === 'top') {
          nextWidgets = {
            ...nextWidgets,
            [widgetId]: {
              ...existingWidget,
              y: 0,
              width: Math.max(240, expandedWidth),
              height: 42
            }
          }
        } else if (patch.edgeDock === 'left' || patch.edgeDock === 'right') {
          nextWidgets = {
            ...nextWidgets,
            [widgetId]: {
              ...existingWidget,
              ...(patch.edgeDock === 'left' ? { x: 0 } : {}),
              width: 32,
              height: 128
            }
          }
        } else if (patch.edgeDock === null) {
          nextWidgets = {
            ...nextWidgets,
            [widgetId]: {
              ...existingWidget,
              width: Math.max(240, expandedWidth),
              height: Math.max(160, expandedHeight)
            }
          }
        }
      } else if (
        !nextEdgeDock &&
        patch.collapsed !== undefined &&
        patch.collapsed !== box.collapsed &&
        existingWidget
      ) {
        if (patch.collapsed) {
          expandedHeight =
            existingWidget.height > 80 ? existingWidget.height : box.expandedHeight || 260
          nextWidgets = {
            ...nextWidgets,
            [widgetId]: { ...existingWidget, height: 42 }
          }
        } else {
          nextWidgets = {
            ...nextWidgets,
            [widgetId]: { ...existingWidget, height: Math.max(160, expandedHeight || 260) }
          }
        }
      }
      return {
        ...box,
        ...patch,
        edgeDock: nextEdgeDock,
        expandedWidth,
        expandedHeight,
        updatedAt: nowIso
      }
    })

    this.commit({
      ...this.state,
      iconBoxes: nextBoxes,
      widgets: nextWidgets
    })
  }

  public deleteIconBox(id: string): void {
    const widgetId = `iconbox:${id}`
    const nextWidgets = { ...this.state.widgets }
    delete nextWidgets[widgetId]
    this.commit({
      ...this.state,
      iconBoxes: (this.state.iconBoxes || []).filter((b) => b.id !== id),
      widgets: nextWidgets
    })
  }

  public organizeDesktopIntoBoxes(
    scanned: {
      apps: DesktopScannedEntry[]
      folders: DesktopScannedEntry[]
      files: DesktopScannedEntry[]
    },
    hideNativeIcons = true
  ): { count: number } {
    const nowIso = new Date().toISOString()
    const toEntries = (list: DesktopScannedEntry[]): IconBoxEntry[] =>
      list.map((s) => ({
        id: uid('ico'),
        name: s.name,
        target: s.target,
        kind: s.kind,
        itemType: s.itemType,
        mtimeMs: s.mtimeMs
      }))

    const specs: Array<{
      title: string
      accentColor: IconBox['accentColor']
      entries: IconBoxEntry[]
      x: number
      y: number
      height: number
    }> = []

    if (scanned.apps.length > 0) {
      specs.push({
        title: '常用软件与系统',
        accentColor: 'blue',
        entries: toEntries(scanned.apps),
        x: 36,
        y: 36,
        height: 280
      })
    }
    if (scanned.folders.length > 0) {
      specs.push({
        title: '桌面文件夹',
        accentColor: 'amber',
        entries: toEntries(scanned.folders),
        x: 36,
        y: 332,
        height: 230
      })
    }
    if (scanned.files.length > 0) {
      specs.push({
        title: '文档与资料',
        accentColor: 'emerald',
        entries: toEntries(scanned.files),
        x: 392,
        y: 36,
        height: 260
      })
    }

    let nextBoxes = [...(this.state.iconBoxes || [])]
    const nextWidgets = { ...this.state.widgets }

    for (const spec of specs) {
      const existing = nextBoxes.find((b) => b.title === spec.title && b.mode === 'custom')
      if (existing) {
        const mergedMap = new Map(
          existing.entries.map((e) => [`${e.kind}:${e.target.toLowerCase()}`, e])
        )
        for (const e of spec.entries) {
          const k = `${e.kind}:${e.target.toLowerCase()}`
          if (!mergedMap.has(k)) mergedMap.set(k, e)
        }
        nextBoxes = nextBoxes.map((b) =>
          b.id === existing.id
            ? { ...b, entries: Array.from(mergedMap.values()), collapsed: false, updatedAt: nowIso }
            : b
        )
        const wId = `iconbox:${existing.id}`
        if (nextWidgets[wId]) {
          nextWidgets[wId] = {
            ...nextWidgets[wId],
            enabled: true,
            height: Math.max(160, existing.expandedHeight || spec.height)
          }
        }
      } else {
        const id = uid('box')
        nextBoxes.push({
          id,
          title: spec.title,
          mode: 'custom',
          viewMode: 'grid',
          sortBy: 'type',
          accentColor: spec.accentColor,
          collapsed: false,
          expandedHeight: spec.height,
          entries: spec.entries,
          updatedAt: nowIso
        })
        const wId = `iconbox:${id}`
        nextWidgets[wId] = createDefaultWidgetConfig(wId, 'iconbox', {
          boxId: id,
          enabled: true,
          x: spec.x,
          y: spec.y,
          width: 340,
          height: spec.height
        })
      }
    }

    this.commit({
      ...this.state,
      iconBoxes: nextBoxes,
      widgets: nextWidgets,
      settings: {
        ...this.state.settings,
        hideNativeDesktopIcons: hideNativeIcons
      }
    })
    return { count: specs.length }
  }

  public toggleDesktopQuickHide(): boolean {
    const nextHidden = !this.state.settings.desktopQuickHidden
    this.commit({
      ...this.state,
      settings: {
        ...this.state.settings,
        desktopQuickHidden: nextHidden
      }
    })
    return nextHidden
  }

  // ==================== 倒计时、上班时间、习惯操作 ====================

  public upsertCountdown(item: Partial<CountdownItem> & { title: string; targetAt: string }): void {
    const exists = item.id ? this.state.countdowns.some((c) => c.id === item.id) : false
    const nextList = exists
      ? this.state.countdowns.map((c) => (c.id === item.id ? { ...c, ...item } : c))
      : [
          ...this.state.countdowns,
          {
            id: item.id || uid('cd'),
            title: item.title.trim(),
            targetAt: item.targetAt,
            linkedTaskId: item.linkedTaskId,
            countUpAfterExpiry: item.countUpAfterExpiry ?? true,
            color: item.color ?? 'amber'
          }
        ]
    this.commit({ ...this.state, countdowns: nextList })
  }

  public deleteCountdown(id: string): void {
    this.commit({
      ...this.state,
      countdowns: this.state.countdowns.filter((c) => c.id !== id)
    })
  }

  public updateWorkday(patch: Partial<WorkdayConfig>): void {
    this.commit({
      ...this.state,
      workday: { ...this.state.workday, ...patch }
    })
  }

  private normalizeScheduleTimes(times?: string[]): string[] {
    if (!Array.isArray(times)) return []
    const valid = times
      .map((t) => t.trim())
      .filter((t) => /^\d{2}:\d{2}$/.test(t))
    return [...new Set(valid)].sort()
  }

  private computeScheduleRemainingSeconds(times?: string[], now = new Date()): number {
    const normalized = this.normalizeScheduleTimes(times)
    if (normalized.length === 0) return 0
    const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()
    for (const hm of normalized) {
      const [h, m] = hm.split(':').map(Number)
      const sec = h * 3600 + m * 60
      if (sec > nowSec) {
        return sec - nowSec
      }
    }
    const [fh, fm] = normalized[0].split(':').map(Number)
    return 86400 - nowSec + fh * 3600 + fm * 60
  }

  public upsertHabit(patch: Partial<HabitItem> & { id?: string; title?: string }): void {
    const today = toDateStr(new Date())
    if (patch.id && this.state.habits.some((h) => h.id === patch.id)) {
      const nextHabits = this.state.habits.map((h) => {
        if (h.id !== patch.id) return h
        const nextMode = patch.mode ?? h.mode ?? 'countdown'
        const nextInterval = Math.max(1, patch.intervalMinutes ?? h.intervalMinutes)
        const nextScheduleTimes =
          patch.scheduleTimes !== undefined
            ? this.normalizeScheduleTimes(patch.scheduleTimes)
            : this.normalizeScheduleTimes(h.scheduleTimes)

        const modeChanged = patch.mode !== undefined && patch.mode !== (h.mode ?? 'countdown')
        const intervalChanged =
          patch.intervalMinutes !== undefined && nextInterval !== h.intervalMinutes
        const scheduleChanged = patch.scheduleTimes !== undefined

        let nextRemaining = patch.remainingSeconds ?? h.remainingSeconds
        if (nextMode === 'count') {
          nextRemaining = 0
        } else if (nextMode === 'schedule' && (modeChanged || scheduleChanged)) {
          nextRemaining = this.computeScheduleRemainingSeconds(nextScheduleTimes)
        } else if (nextMode === 'countdown' && (modeChanged || intervalChanged)) {
          nextRemaining = nextInterval * 60
        }

        const nextTodayCount =
          patch.todayCount !== undefined
            ? Math.max(0, Math.round(patch.todayCount))
            : h.todayCount
        const nextLastDate = patch.todayCount !== undefined ? today : h.lastDate
        const nextHistory =
          patch.todayCount !== undefined
            ? { ...h.history, [today]: nextTodayCount }
            : h.history

        return {
          ...h,
          ...patch,
          title: patch.title !== undefined ? patch.title.trim() || h.title : h.title,
          mode: nextMode,
          intervalMinutes: nextInterval,
          scheduleTimes: nextScheduleTimes,
          firedScheduleTimes: scheduleChanged || modeChanged ? [] : h.firedScheduleTimes,
          snoozedUntil: modeChanged || scheduleChanged ? undefined : h.snoozedUntil,
          remainingSeconds: nextRemaining,
          todayCount: nextTodayCount,
          lastDate: nextLastDate,
          history: nextHistory
        }
      })
      this.commit({ ...this.state, habits: nextHabits })
      return
    }

    const mode = patch.mode ?? 'countdown'
    const intervalMinutes = Math.max(1, patch.intervalMinutes ?? 45)
    const scheduleTimes = this.normalizeScheduleTimes(
      patch.scheduleTimes && patch.scheduleTimes.length > 0
        ? patch.scheduleTimes
        : ['09:30', '14:30', '17:30']
    )
    const initialRemaining =
      mode === 'count'
        ? 0
        : mode === 'schedule'
          ? this.computeScheduleRemainingSeconds(scheduleTimes)
          : intervalMinutes * 60

    const created: HabitItem = {
      id: uid('habit'),
      title: (patch.title || '新习惯提醒').trim(),
      icon: patch.icon ?? 'sparkles',
      mode,
      intervalMinutes,
      scheduleTimes,
      firedScheduleTimes: [],
      dailyTarget: Math.max(1, patch.dailyTarget ?? (mode === 'schedule' ? scheduleTimes.length || 3 : 6)),
      enabled: patch.enabled ?? true,
      activeStart: patch.activeStart ?? '09:00',
      activeEnd: patch.activeEnd ?? '18:30',
      pauseInLunch: patch.pauseInLunch ?? true,
      remainingSeconds: initialRemaining,
      todayCount: 0,
      lastDate: today,
      history: {}
    }
    this.commit({ ...this.state, habits: [...this.state.habits, created] })
  }

  public deleteHabit(id: string): void {
    this.commit({
      ...this.state,
      habits: this.state.habits.filter((h) => h.id !== id),
      alerts: this.state.alerts.filter((a) => !(a.sourceType === 'habit' && a.sourceId === id))
    })
  }

  /** 习惯打卡完成（累加今日计数并重置下一轮倒计时/时段等待） */
  public checkInHabit(habitId: string): void {
    const today = toDateStr(new Date())
    const nextHabits = this.state.habits.map((h) => {
      if (h.id !== habitId) return h
      const baseCount = h.lastDate === today ? h.todayCount : 0
      const nextCount = baseCount + 1
      const mode = h.mode ?? 'countdown'
      const nextRemaining =
        mode === 'count'
          ? 0
          : mode === 'schedule'
            ? this.computeScheduleRemainingSeconds(h.scheduleTimes)
            : h.intervalMinutes * 60
      return {
        ...h,
        lastDate: today,
        todayCount: nextCount,
        snoozedUntil: undefined,
        remainingSeconds: nextRemaining,
        history: { ...h.history, [today]: nextCount }
      }
    })
    this.commit({
      ...this.state,
      habits: nextHabits,
      alerts: this.state.alerts.filter((a) => !(a.sourceType === 'habit' && a.sourceId === habitId))
    })
  }

  /** 跳过或推迟当前习惯轮次 */
  public deferOrSkipHabit(habitId: string, snoozeMinutes?: number): void {
    const nextHabits = this.state.habits.map((h) => {
      if (h.id !== habitId) return h
      const mode = h.mode ?? 'countdown'
      if (mode === 'schedule') {
        const snoozedUntil = snoozeMinutes
          ? toDateTimeLocalStr(new Date(Date.now() + snoozeMinutes * 60_000))
          : undefined
        return {
          ...h,
          snoozedUntil,
          remainingSeconds: snoozeMinutes
            ? snoozeMinutes * 60
            : this.computeScheduleRemainingSeconds(h.scheduleTimes)
        }
      }
      return {
        ...h,
        remainingSeconds: snoozeMinutes ? snoozeMinutes * 60 : h.intervalMinutes * 60
      }
    })
    this.commit({
      ...this.state,
      habits: nextHabits,
      alerts: this.state.alerts.filter((a) => !(a.sourceType === 'habit' && a.sourceId === habitId))
    })
  }

  /** 供后台秒级调度器更新习惯剩余秒数（仅发轻量 habit:tick 事件，并在习惯组件未显示时跳过 IPC 广播） */
  public updateHabitsTick(habits: HabitItem[], persist = false): void {
    this.state = { ...this.state, habits }
    if (persist) {
      this.scheduleSave()
    }
    const habitCfg = this.state.widgets.habit
    const habitVisible = Boolean(
      habitCfg?.enabled && !(this.state.settings.presentationMode && habitCfg.hideInPresentation)
    )
    if (!habitVisible) return

    const payload: HabitTickPayload = {}
    for (const h of habits) {
      payload[h.id] = {
        remainingSeconds: h.remainingSeconds,
        todayCount: h.todayCount
      }
    }
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send('habit:tick', payload)
      }
    }
  }

  // ==================== 主题与外观工坊 ====================

  public selectTheme(themeId: string): void {
    const allThemes = [...BUILTIN_THEMES, ...(this.state.customThemes || [])]
    const matched = allThemes.find((t) => t.id === themeId)
    if (!matched) return
    this.commit({
      ...this.state,
      activeThemeId: matched.id
    })
  }

  public upsertCustomTheme(theme: VisualTheme): VisualTheme {
    const id = theme.id && !theme.isBuiltin ? theme.id : uid('theme')
    const saved: VisualTheme = {
      ...theme,
      id,
      name: theme.name.trim() || '自定义主题方案',
      isBuiltin: false
    }
    const existing = this.state.customThemes || []
    const idx = existing.findIndex((t) => t.id === id)
    const nextCustom =
      idx >= 0 ? existing.map((t, i) => (i === idx ? saved : t)) : [saved, ...existing]

    this.commit({
      ...this.state,
      customThemes: nextCustom,
      activeThemeId: saved.id
    })
    return saved
  }

  public deleteCustomTheme(themeId: string): void {
    const nextCustom = (this.state.customThemes || []).filter((t) => t.id !== themeId)
    const isCurrent = this.state.activeThemeId === themeId
    this.commit({
      ...this.state,
      customThemes: nextCustom,
      activeThemeId: isCurrent ? 'minimal-dark' : this.state.activeThemeId
    })
  }

  // ==================== 桌面组件窗口与全局设置 ====================

  public updateWidgetConfig(widgetId: string, patch: Partial<WidgetWindowConfig>): void {
    const current = this.state.widgets[widgetId]
    if (!current) return
    const nextCfg: WidgetWindowConfig = { ...current, ...patch }
    if (patch.alwaysOnTop === true) {
      nextCfg.pinToBottom = false
    } else if (patch.pinToBottom === true) {
      nextCfg.alwaysOnTop = false
    }
    const nextNotes =
      current.kind === 'sticky' && current.noteId && patch.enabled === true
        ? this.state.stickyNotes.map((n) =>
            n.id === current.noteId && n.minimizedToCapsule
              ? { ...n, minimizedToCapsule: false }
              : n
          )
        : this.state.stickyNotes

    this.commit({
      ...this.state,
      stickyNotes: nextNotes,
      widgets: {
        ...this.state.widgets,
        [widgetId]: nextCfg
      }
    })
  }

  public batchUpdateAllWidgets(patch: Partial<WidgetWindowConfig>): void {
    const nextWidgets: Record<string, WidgetWindowConfig> = {}
    for (const [id, cfg] of Object.entries(this.state.widgets)) {
      const updated: WidgetWindowConfig = { ...cfg, ...patch }
      if (patch.alwaysOnTop === true) {
        updated.pinToBottom = false
      } else if (patch.pinToBottom === true) {
        updated.alwaysOnTop = false
      }
      nextWidgets[id] = updated
    }
    this.commit({ ...this.state, widgets: nextWidgets })
  }

  // ==================== 番茄钟、快捷启动坞、每日核心目标 ====================

  public updatePomodoro(patch: Partial<PomodoroState>): void {
    const today = toDateStr(new Date())
    const baseCount = this.state.pomodoro.lastDate === today ? this.state.pomodoro.todayCount : 0
    this.commit({
      ...this.state,
      pomodoro: {
        ...this.state.pomodoro,
        ...patch,
        lastDate: today,
        todayCount: patch.todayCount ?? baseCount
      }
    })
  }

  public completePomodoroSession(mode: 'work' | 'break', taskTitle?: string): void {
    const today = toDateStr(new Date())
    const baseCount = this.state.pomodoro.lastDate === today ? this.state.pomodoro.todayCount : 0
    const nextCount = mode === 'work' ? baseCount + 1 : baseCount

    this.state = {
      ...this.state,
      pomodoro: {
        ...this.state.pomodoro,
        lastDate: today,
        todayCount: nextCount
      }
    }

    this.enqueueAlert({
      id: `alert-pomodoro-${Date.now()}`,
      sourceType: 'pomodoro',
      sourceId: 'pomodoro',
      title: mode === 'work' ? '番茄专注时间完成！' : '短休结束，准备下一轮专注',
      subtitle:
        mode === 'work'
          ? taskTitle
            ? `已完成「${taskTitle}」一轮专注 · 今日累计 ${nextCount} 个番茄`
            : `起来喝口水放松眼睛 · 今日已累计 ${nextCount} 个番茄`
          : '点击进入下一轮高效专注时刻',
      triggeredAt: new Date().toISOString()
    })
  }

  public upsertLaunchpadItem(
    item: Partial<LaunchpadItem> & { name: string; target: string; kind: 'url' | 'path' }
  ): void {
    const exists = item.id ? this.state.launchpad.some((x) => x.id === item.id) : false
    const nextList = exists
      ? this.state.launchpad.map((x) => (x.id === item.id ? { ...x, ...item } : x))
      : [
          ...this.state.launchpad,
          {
            id: item.id || uid('lp'),
            name: item.name.trim(),
            target: item.target.trim(),
            kind: item.kind,
            color: item.color || 'blue'
          }
        ]
    this.commit({ ...this.state, launchpad: nextList })
  }

  public deleteLaunchpadItem(id: string): void {
    this.commit({
      ...this.state,
      launchpad: this.state.launchpad.filter((x) => x.id !== id)
    })
  }

  public updateDailyFocus(patch: Partial<DailyFocusState>): void {
    const today = toDateStr(new Date())
    const prev = this.state.dailyFocus
    const sameDay = prev.date === today
    this.commit({
      ...this.state,
      dailyFocus: {
        ...prev,
        ...patch,
        date: today,
        mitDone: patch.mitDone !== undefined ? patch.mitDone : sameDay ? prev.mitDone : false
      }
    })
  }

  public updateSysmonConfig(patch: Partial<SysmonConfig>): void {
    this.commit({
      ...this.state,
      sysmonConfig: {
        ...this.state.sysmonConfig,
        ...patch
      }
    })
  }

  public updateClockConfig(patch: Partial<ClockConfig>): void {
    this.commit({
      ...this.state,
      clockConfig: {
        ...this.state.clockConfig,
        ...patch
      }
    })
  }

  public updateCapsuleConfig(patch: Partial<EdgeCapsuleConfig>): void {
    const next: EdgeCapsuleConfig = {
      ...this.state.capsule,
      ...patch
    }
    if (patch.dockMode === 'left' || patch.dockMode === 'right') {
      next.side = patch.dockMode
    } else if (patch.side && !patch.dockMode && this.state.capsule.dockMode !== 'float') {
      next.dockMode = patch.side
    }
    this.commit({
      ...this.state,
      capsule: next
    })
  }

  public setDisplayWidgetsClickThrough(enabled: boolean): void {
    const nextWidgets: Record<string, WidgetWindowConfig> = {}
    for (const [id, cfg] of Object.entries(this.state.widgets)) {
      if (DISPLAY_ONLY_KINDS.includes(cfg.kind)) {
        nextWidgets[id] = { ...cfg, clickThrough: enabled }
      } else {
        nextWidgets[id] = cfg
      }
    }
    this.commit({ ...this.state, widgets: nextWidgets })
  }

  /** 一键智能防遮挡排版：自动避开左侧桌面图标安全区并支持环绕壁纸中心 */
  public applyLayoutPreset(
    preset: DesktopLayoutPreset,
    rawW: number,
    rawH: number
  ): void {
    const screenW = Math.max(1024, Math.round(rawW || 1920))
    const screenH = Math.max(680, Math.round(rawH || 1040))
    const safeLeft = Math.max(0, Math.min(420, this.state.settings.iconSafeLeftPx ?? 190))
    const gap = 12
    const topPad = 24
    const bottomPad = 20
    const rightPad = 20

    const nextWidgets: Record<string, WidgetWindowConfig> = {}
    for (const [id, cfg] of Object.entries(this.state.widgets)) {
      nextWidgets[id] = { ...cfg }
    }

    if (preset === 'minimal-four') {
      const firstSticky = Object.values(nextWidgets).find((w) => w.kind === 'sticky')
      const keepIds = new Set(['clock', 'tasks', 'worktime'])
      if (firstSticky) keepIds.add(firstSticky.id)

      for (const [id, cfg] of Object.entries(nextWidgets)) {
        nextWidgets[id] = { ...cfg, enabled: keepIds.has(id) }
      }

      const leftW = Math.min(320, Math.max(250, Math.floor((screenW - safeLeft) * 0.25)))
      const rightW = Math.min(330, Math.max(260, Math.floor((screenW - safeLeft) * 0.26)))
      const rightX = Math.max(safeLeft + leftW + 40, screenW - rightW - rightPad)

      if (nextWidgets.clock) {
        nextWidgets.clock = { ...nextWidgets.clock, x: safeLeft, y: topPad, width: leftW, height: 168 }
      }
      if (nextWidgets.tasks) {
        const tasksH = Math.min(420, Math.max(260, screenH - topPad - 168 - gap - bottomPad))
        nextWidgets.tasks = {
          ...nextWidgets.tasks,
          x: safeLeft,
          y: topPad + 168 + gap,
          width: leftW,
          height: tasksH
        }
      }
      if (nextWidgets.worktime) {
        nextWidgets.worktime = {
          ...nextWidgets.worktime,
          x: rightX,
          y: topPad,
          width: rightW,
          height: 195
        }
      }
      if (firstSticky) {
        nextWidgets[firstSticky.id] = {
          ...nextWidgets[firstSticky.id],
          x: rightX,
          y: topPad + 195 + gap,
          width: rightW,
          height: 240
        }
      }

      this.commit({ ...this.state, widgets: nextWidgets })
      return
    }

    const enabledList = Object.values(nextWidgets).filter((w) => w.enabled)

    if (preset === 'right-dock') {
      const colW = Math.min(390, Math.max(280, Math.floor((screenW - safeLeft - 48) / 2)))
      const col2X = screenW - colW - rightPad
      const col1X = Math.max(safeLeft, col2X - colW - gap)

      let y1 = topPad
      let y2 = topPad

      const ordered = [...enabledList].sort((a, b) => a.kind.localeCompare(b.kind))
      for (const w of ordered) {
        const wWidth = Math.min(colW, Math.max(250, w.width))
        const wHeight = Math.min(Math.floor((screenH - topPad - bottomPad) * 0.48), Math.max(160, w.height))

        if (y2 <= y1 && y2 + wHeight <= screenH - bottomPad) {
          nextWidgets[w.id] = { ...w, x: col2X + (colW - wWidth), y: y2, width: wWidth, height: wHeight }
          y2 += wHeight + gap
        } else if (y1 + wHeight <= screenH - bottomPad) {
          nextWidgets[w.id] = { ...w, x: col1X + (colW - wWidth), y: y1, width: wWidth, height: wHeight }
          y1 += wHeight + gap
        } else {
          // 空间紧凑时顺延叠放并保持在图标安全区右侧
          const fallbackY = Math.max(topPad, screenH - wHeight - bottomPad)
          nextWidgets[w.id] = { ...w, x: col1X, y: fallbackY, width: wWidth, height: wHeight }
        }
      }

      this.commit({ ...this.state, widgets: nextWidgets })
      return
    }

    // 'surround-wallpaper'：环绕壁纸中心，避开左侧图标 safeLeft 与屏幕正中央人物区域
    const leftWingKinds: WidgetKind[] = ['clock', 'tasks', 'sticky', 'dailyfocus', 'pomodoro']
    const leftItems = enabledList.filter((w) => leftWingKinds.includes(w.kind))
    const rightItems = enabledList.filter((w) => !leftWingKinds.includes(w.kind))

    const leftW = Math.min(320, Math.max(250, Math.floor((screenW - safeLeft) * 0.26)))
    const rightW = Math.min(440, Math.max(290, Math.floor((screenW - safeLeft) * 0.34)))
    const rightX = Math.max(safeLeft + leftW + 24, screenW - rightW - rightPad)

    let ly = topPad
    let leftOverflowX = safeLeft + leftW + gap
    let leftOverflowY = Math.max(topPad, screenH - 220 - bottomPad)

    for (const w of leftItems) {
      const targetW = leftW
      const targetH =
        w.kind === 'clock'
          ? 162
          : w.kind === 'tasks'
            ? Math.min(340, Math.max(240, Math.floor(screenH * 0.36)))
            : w.kind === 'sticky'
              ? 200
              : 200
      if (ly + targetH <= screenH - bottomPad) {
        nextWidgets[w.id] = { ...w, x: safeLeft, y: ly, width: targetW, height: targetH }
        ly += targetH + gap
      } else {
        const clampedX = Math.min(leftOverflowX, Math.max(safeLeft, rightX - targetW - gap))
        nextWidgets[w.id] = { ...w, x: clampedX, y: leftOverflowY, width: targetW, height: targetH }
        leftOverflowX += targetW + gap
        if (leftOverflowX + targetW > rightX) {
          leftOverflowX = safeLeft
          leftOverflowY = Math.max(topPad, leftOverflowY - targetH - gap)
        }
      }
    }

    let ry = topPad
    let innerRightX = Math.max(safeLeft + leftW + gap, rightX - 315 - gap)
    let innerRightY = Math.max(topPad, screenH - 205 - bottomPad)

    // 优先排布日历、四象限在右翼主列，其余自动置于底部副列不挡画面中心上方
    const priorityOrder: WidgetKind[] = [
      'calendar',
      'quadrant',
      'habit',
      'worktime',
      'countdown',
      'sysmon',
      'launchpad',
      'yearprogress'
    ]
    rightItems.sort(
      (a, b) => priorityOrder.indexOf(a.kind) - priorityOrder.indexOf(b.kind)
    )

    for (const w of rightItems) {
      const isWide = w.kind === 'calendar' || w.kind === 'quadrant'
      const targetW = isWide ? rightW : Math.min(315, rightW)
      const targetH =
        w.kind === 'calendar'
          ? Math.min(340, Math.max(260, Math.floor(screenH * 0.37)))
          : w.kind === 'quadrant'
            ? Math.min(310, Math.max(240, Math.floor(screenH * 0.34)))
            : 190

      if (ry + targetH <= screenH - bottomPad) {
        nextWidgets[w.id] = {
          ...w,
          x: rightX + (rightW - targetW),
          y: ry,
          width: targetW,
          height: targetH
        }
        ry += targetH + gap
      } else {
        const clampedX = Math.max(safeLeft, innerRightX)
        nextWidgets[w.id] = { ...w, x: clampedX, y: innerRightY, width: targetW, height: targetH }
        innerRightY = Math.max(topPad, innerRightY - targetH - gap)
        if (innerRightY <= topPad + 160) {
          innerRightX = Math.max(safeLeft, innerRightX - targetW - gap)
          innerRightY = Math.max(topPad, screenH - targetH - bottomPad)
        }
      }
    }

    this.commit({ ...this.state, widgets: nextWidgets })
  }

  public updateSettings(patch: Partial<AppSettings>): void {
    const prevPresentation = this.state.settings.presentationMode
    const nextSettings = { ...this.state.settings, ...patch }
    let nextAlerts = this.state.alerts
    let nextMissed = this.state.missedAlertsInPresentation

    // 退出演示模式时，将演示期间静默拦截的重要提醒恢复展示
    if (prevPresentation && patch.presentationMode === false && nextMissed.length > 0) {
      nextAlerts = [...nextAlerts, ...nextMissed]
      nextMissed = []
    }

    this.commit({
      ...this.state,
      settings: nextSettings,
      alerts: nextAlerts,
      missedAlertsInPresentation: nextMissed
    })
  }

  // ==================== 置顶强提醒弹窗队列操作 ====================

  public enqueueAlert(alert: AlertItem, markTaskFiredId?: string): void {
    let nextTasks = this.state.tasks
    if (markTaskFiredId) {
      nextTasks = this.state.tasks.map((t) =>
        t.id === markTaskFiredId ? { ...t, reminderFired: true, snoozedUntil: undefined } : t
      )
    }

    // 防止同一来源重复堆积在弹窗中
    const deduped = this.state.alerts.filter(
      (a) => !(a.sourceType === alert.sourceType && a.sourceId === alert.sourceId)
    )

    if (this.state.settings.presentationMode) {
      this.commit({
        ...this.state,
        tasks: nextTasks,
        missedAlertsInPresentation: [...this.state.missedAlertsInPresentation, alert]
      })
      return
    }

    this.commit({
      ...this.state,
      tasks: nextTasks,
      alerts: [...deduped, alert]
    })
  }

  public dismissAlert(alertId: string): void {
    this.commit({
      ...this.state,
      alerts: this.state.alerts.filter((a) => a.id !== alertId)
    })
  }

  public snoozeTaskAlert(alertId: string, taskId: string, minutes: number): void {
    const snoozeTarget = toDateTimeLocalStr(new Date(Date.now() + minutes * 60 * 1000))
    const nextTasks = this.state.tasks.map((t) =>
      t.id === taskId
        ? { ...t, snoozedUntil: snoozeTarget, reminderFired: false, updatedAt: new Date().toISOString() }
        : t
    )
    this.commit({
      ...this.state,
      tasks: nextTasks,
      alerts: this.state.alerts.filter((a) => a.id !== alertId)
    })
  }

  // ==================== 备份导入与恢复 ====================

  public replaceFullState(imported: AppState): void {
    const fallback = createInitialState()
    this.commit(
      {
        ...fallback,
        ...imported,
        settings: { ...fallback.settings, ...(imported.settings || {}) },
        workday: { ...fallback.workday, ...(imported.workday || {}) }
      },
      true
    )
  }

  public resetDemoState(): void {
    this.commit(createInitialState(), true)
  }
}

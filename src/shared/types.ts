export type PresetTaskColor = 'blue' | 'emerald' | 'rose' | 'amber' | 'violet' | 'cyan'

export type TaskColor = PresetTaskColor | 'custom'

export const PRESET_TASK_COLORS: PresetTaskColor[] = [
  'blue',
  'emerald',
  'rose',
  'amber',
  'violet',
  'cyan'
]

export type QuadrantLevel = 'q1' | 'q2' | 'q3' | 'q4'

export type RecurrenceType = 'none' | 'daily' | 'workdays' | 'weekly' | 'monthly'

export interface Subtask {
  id: string
  title: string
  completed: boolean
  completedAt?: string
}

export interface Task {
  id: string
  title: string
  description: string
  color: TaskColor
  customColorHex?: string
  quadrant: QuadrantLevel
  /** 排期开始日期 YYYY-MM-DD（单日任务仅填此项，或与 endDate 相同） */
  startDate?: string
  /** 排期结束日期 YYYY-MM-DD（大于 startDate 时在日历中横跨多天展示） */
  endDate?: string
  /** 预估专注/持续分钟数（如 30、60、120 分钟，可选） */
  durationMinutes?: number
  /** 截止时间 YYYY-MM-DDTHH:mm */
  deadline?: string
  /** 提醒时间 YYYY-MM-DDTHH:mm */
  reminderAt?: string
  /** 贪睡延后提醒时间 YYYY-MM-DDTHH:mm */
  snoozedUntil?: string
  /** 当前提醒周期是否已触发过弹窗 */
  reminderFired?: boolean
  recurrence: RecurrenceType
  subtasks: Subtask[]
  completed: boolean
  completedAt?: string
  createdAt: string
  updatedAt: string
}

export type StickyTheme = 'yellow' | 'mint' | 'sky' | 'pink' | 'slate'

export interface StickyNote {
  id: string
  title: string
  content: string
  theme: StickyTheme
  /** 是否由小胶囊新建/归属胶囊收纳管理 */
  fromCapsule?: boolean
  /** 是否已最小化收纳在胶囊中（为 true 时隐藏桌面组件） */
  minimizedToCapsule?: boolean
  updatedAt: string
}

export interface CountdownItem {
  id: string
  title: string
  /** YYYY-MM-DDTHH:mm */
  targetAt: string
  /** 可选关联某个任务的截止时间 */
  linkedTaskId?: string
  /** 到期后是否转为正数计时（已过去多久） */
  countUpAfterExpiry: boolean
  color: TaskColor
}

export interface WorkdayConfig {
  /** HH:mm */
  startTime: string
  /** HH:mm */
  endTime: string
  deductLunch: boolean
  /** HH:mm */
  lunchStart: string
  /** HH:mm */
  lunchEnd: string
  /** 0=周日, 1=周一 ... 6=周六 */
  workDays: number[]
  /** 针对法定调休上班或临时请假的当日覆盖 */
  todayOverride?: {
    date: string
    mode: 'auto' | 'work' | 'rest'
  }
  motto: string
}

export type HabitIcon = 'droplet' | 'activity' | 'eye' | 'coffee' | 'sparkles'
export type HabitMode = 'countdown' | 'schedule' | 'count'

export interface HabitItem {
  id: string
  title: string
  icon: HabitIcon
  /** 习惯模式：倒计时循环 / 按时间段定点提醒 / 纯按次数打卡（缺省兼容旧数据按 countdown） */
  mode?: HabitMode
  /** 间隔多少分钟提醒一次（countdown 模式） */
  intervalMinutes: number
  /** 定点提醒时间列表 HH:mm（schedule 模式） */
  scheduleTimes?: string[]
  /** 今日已触发过的定点时间 HH:mm（schedule 模式跨天重置） */
  firedScheduleTimes?: string[]
  /** 推迟提醒到达时间 YYYY-MM-DDTHH:mm（schedule 模式点击推迟时使用） */
  snoozedUntil?: string
  /** 每日目标打卡次数 */
  dailyTarget: number
  enabled: boolean
  /** 生效开始时间 HH:mm */
  activeStart: string
  /** 生效结束时间 HH:mm */
  activeEnd: string
  /** 午休时段是否暂停打扰 */
  pauseInLunch: boolean
  /** 当前轮次剩余秒数（或 schedule 距下次提醒秒数） */
  remainingSeconds: number
  /** 今日已完成打卡次数 */
  todayCount: number
  /** YYYY-MM-DD，跨天自动归零 todayCount */
  lastDate: string
  /** 历史打卡记录 YYYY-MM-DD -> count */
  history: Record<string, number>
}

export type WidgetKind =
  | 'calendar'
  | 'quadrant'
  | 'tasks'
  | 'sticky'
  | 'iconbox'
  | 'countdown'
  | 'worktime'
  | 'habit'
  | 'clock'
  | 'pomodoro'
  | 'sysmon'
  | 'launchpad'
  | 'yearprogress'
  | 'dailyfocus'

export type IconBoxMode = 'custom' | 'folder-portal'
export type IconBoxEdgeDock = 'top' | 'left' | 'right'
export type IconBoxViewMode = 'grid' | 'list'
export type IconBoxSortBy = 'name' | 'type' | 'mtime'
export type ShellSpecialKind = 'this-pc' | 'recycle-bin' | 'downloads' | 'documents' | 'control-panel'

export interface IconBoxEntry {
  id: string
  name: string
  /** kind === 'path': 本地绝对路径; 'url': 网址; 'shell': ShellSpecialKind */
  target: string
  kind: 'path' | 'url' | 'shell'
  itemType?: 'app' | 'folder' | 'file' | 'url' | 'shell'
  mtimeMs?: number
}

export interface IconBox {
  id: string
  title: string
  mode: IconBoxMode
  /** mode === 'folder-portal' 时实时映射的本地目录路径 */
  portalFolderPath?: string
  viewMode: IconBoxViewMode
  sortBy: IconBoxSortBy
  accentColor: TaskColor
  /** 双击标题栏卷帘收起态 */
  collapsed: boolean
  /** 靠屏幕边缘自动折叠停靠方向（上/左/右），null 或空表示自由悬浮于桌面 */
  edgeDock?: IconBoxEdgeDock | null
  /** 卷帘收起或贴左右边折叠前保存的展开宽度 */
  expandedWidth?: number
  /** 卷帘收起前保存的展开高度 */
  expandedHeight: number
  entries: IconBoxEntry[]
  updatedAt: string
}

export interface CreateIconBoxPayload {
  title?: string
  mode?: IconBoxMode
  portalFolderPath?: string
  accentColor?: TaskColor
  entries?: IconBoxEntry[]
  x?: number
  y?: number
  width?: number
  height?: number
}

export interface DesktopScannedEntry {
  name: string
  target: string
  itemType: 'app' | 'folder' | 'file' | 'shell'
  kind: 'path' | 'shell'
  ext: string
  mtimeMs: number
  iconDataUrl?: string
}

export interface PomodoroState {
  workMinutes: number
  breakMinutes: number
  todayCount: number
  lastDate: string
  linkedTaskId?: string
}

export interface LaunchpadItem {
  id: string
  name: string
  target: string
  kind: 'url' | 'path'
  color: TaskColor
}

export type MoodType = 'energetic' | 'focused' | 'calm' | 'happy' | 'tired'

export interface DailyFocusState {
  date: string
  mitTitle: string
  mitDone: boolean
  mood: MoodType
  quotes: string[]
  quoteIdx: number
}

export type SysmonMetricKey =
  | 'cpu_usage'
  | 'cpu_freq'
  | 'gpu_usage'
  | 'gpu_vram'
  | 'gpu_temp'
  | 'ram_usage'
  | 'disk_usage'
  | 'net_speed'
  | 'battery'
  | 'uptime'

export interface SysmonConfig {
  enabledMetrics: SysmonMetricKey[]
  layoutMode: 'bars' | 'grid'
}

export interface SystemStatsSnapshot {
  cpuPercent: number
  cpuModel: string
  cpuSpeedGhz: number
  cpuCores: number
  gpuName: string
  gpuPercent: number | null
  gpuMemUsedGb: number | null
  gpuMemTotalGb: number | null
  gpuMemPercent: number | null
  gpuTempC: number | null
  gpuPowerW: number | null
  memUsedGb: number
  memTotalGb: number
  memPercent: number
  diskDrive: string
  diskUsedGb: number
  diskTotalGb: number
  diskPercent: number
  netUpBps: number
  netDownBps: number
  hasBattery: boolean
  batteryPercent: number | null
  isCharging: boolean
  uptimeSeconds: number
}

export interface WindowShapeRect {
  x: number
  y: number
  width: number
  height: number
}

export type CanvasLayer = 'bottom' | 'top'

export interface CreateStickyPayload extends Partial<StickyNote> {
  alwaysOnTop?: boolean
  x?: number
  y?: number
}

export type CapsuleDockMode = 'left' | 'right' | 'float'

export type ClockStyle = 'classic' | 'flip' | 'minimal' | 'dial' | 'cyber'
export type ClockSubtitleMode = 'auto' | 'custom' | 'hidden'

export interface ClockConfig {
  style: ClockStyle
  subtitleMode: ClockSubtitleMode
  customText: string
  showSeconds: boolean
  use24Hour: boolean
  showDate: boolean
  showTaskBadge: boolean
}

export interface EdgeCapsuleConfig {
  enabled: boolean
  side: 'left' | 'right'
  /** 'left' | 'right' 靠边隐藏；'float' 自由悬浮在屏幕任意位置 */
  dockMode: CapsuleDockMode
  /** 0.05 ~ 0.85 屏幕工作区纵向相对比例（贴边模式） */
  yRatio: number
  /** 自由悬浮模式下的屏幕可视坐标 */
  floatX?: number
  floatY?: number
  alwaysOnTop: boolean
  hideInPresentation: boolean
}

export type DesktopLayoutPreset = 'surround-wallpaper' | 'right-dock' | 'minimal-four'

export type OpacityMode = 'background' | 'window'

export interface WidgetWindowConfig {
  /** 唯一标识：如 'calendar' 或 'sticky:note-1' */
  id: string
  kind: WidgetKind
  /** 当 kind === 'sticky' 时对应的便签 ID */
  noteId?: string
  /** 当 kind === 'iconbox' 时对应的桌面图标收纳盒 ID */
  boxId?: string
  enabled: boolean
  x?: number
  y?: number
  width: number
  height: number
  /** 桌面置底（壁纸之上、普通窗口之下，防 Win+D 最小化） */
  pinToBottom: boolean
  /** 窗口常驻置顶（浮于普通应用窗口上方，与 pinToBottom 互斥） */
  alwaysOnTop: boolean
  /** 锁定位置与大小（允许点击勾选，禁止拖动与缩放） */
  lockPosition: boolean
  /** 鼠标穿透（点击直达下层窗口/桌面图标；按住 Alt 键临时恢复交互） */
  clickThrough: boolean
  /** 透明度作用模式：仅背景透明 vs 整体窗口透明 */
  opacityMode: OpacityMode
  /** 背景不透明度 0.05 ~ 1.0 */
  bgOpacity: number
  /** 整体窗口不透明度 0.15 ~ 1.0 */
  windowOpacity: number
  /** 开启投屏演示防社死模式时是否自动隐藏该组件 */
  hideInPresentation: boolean
}

export interface AlertItem {
  id: string
  sourceType: 'task' | 'habit' | 'pomodoro'
  sourceId: string
  title: string
  subtitle: string
  triggeredAt: string
  quadrant?: QuadrantLevel
  color?: TaskColor
  habitIcon?: HabitIcon
  todayCount?: number
  dailyTarget?: number
}

export type ThemeStyleVariant = 'minimal' | 'cyber' | 'glass' | 'paper'

export interface VisualTheme {
  id: string
  name: string
  description: string
  isBuiltin?: boolean
  variant: ThemeStyleVariant
  isLight: boolean
  surfaceHex: string
  accentHex: string
  secondaryAccentHex: string
  textPrimaryHex: string
  textSecondaryHex: string
  /** 0 ~ 28 px */
  borderRadius: number
  /** 0 ~ 0.7 */
  borderAlpha: number
  /** 0 ~ 1 */
  glowIntensity: number
  /** 0 ~ 28 px */
  backdropBlur: number
  monoNumbers: boolean
}

export const BUILTIN_THEMES: VisualTheme[] = [
  {
    id: 'minimal-dark',
    name: '极简曜石黑',
    description: '克制沉稳的无边界极简深色，突出文字与任务焦点',
    isBuiltin: true,
    variant: 'minimal',
    isLight: false,
    surfaceHex: '#121316',
    accentHex: '#60a5fa',
    secondaryAccentHex: '#34d399',
    textPrimaryHex: '#f4f4f5',
    textSecondaryHex: '#a1a1aa',
    borderRadius: 18,
    borderAlpha: 0.09,
    glowIntensity: 0,
    backdropBlur: 14,
    monoNumbers: false
  },
  {
    id: 'minimal-light',
    name: '极简晨雾白',
    description: '通透留白的现代瑞士风浅色界面，清爽不压迫',
    isBuiltin: true,
    variant: 'minimal',
    isLight: true,
    surfaceHex: '#fbfcfe',
    accentHex: '#18181b',
    secondaryAccentHex: '#2563eb',
    textPrimaryHex: '#0f172a',
    textSecondaryHex: '#64748b',
    borderRadius: 18,
    borderAlpha: 0.08,
    glowIntensity: 0,
    backdropBlur: 14,
    monoNumbers: false
  },
  {
    id: 'cyber-hud',
    name: '赛博科技 HUD',
    description: '高对比霓虹切角、微网格与机甲等宽数字终端美学',
    isBuiltin: true,
    variant: 'cyber',
    isLight: false,
    surfaceHex: '#050b14',
    accentHex: '#00f0ff',
    secondaryAccentHex: '#a855f7',
    textPrimaryHex: '#e2f8ff',
    textSecondaryHex: '#67e8f9',
    borderRadius: 6,
    borderAlpha: 0.42,
    glowIntensity: 0.65,
    backdropBlur: 12,
    monoNumbers: true
  },
  {
    id: 'frosted-glass',
    name: '极光毛玻璃',
    description: '深邃高糊晶莹毛玻璃，与任意桌面壁纸优雅融合',
    isBuiltin: true,
    variant: 'glass',
    isLight: false,
    surfaceHex: '#0f172a',
    accentHex: '#818cf8',
    secondaryAccentHex: '#38bdf8',
    textPrimaryHex: '#f8fafc',
    textSecondaryHex: '#cbd5e1',
    borderRadius: 24,
    borderAlpha: 0.22,
    glowIntensity: 0.2,
    backdropBlur: 24,
    monoNumbers: false
  },
  {
    id: 'warm-paper',
    name: '温润手账纸',
    description: '柔和米白手账纸质感，长时间看桌面依然舒适护眼',
    isBuiltin: true,
    variant: 'paper',
    isLight: true,
    surfaceHex: '#f6f1e7',
    accentHex: '#b45309',
    secondaryAccentHex: '#4d7c0f',
    textPrimaryHex: '#292018',
    textSecondaryHex: '#786b5d',
    borderRadius: 14,
    borderAlpha: 0.12,
    glowIntensity: 0,
    backdropBlur: 6,
    monoNumbers: false
  }
]

export function hexToRgbTuple(hex: string): string {
  const cleaned = hex.replace(/^#/, '').trim()
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    const r = parseInt(cleaned.slice(0, 2), 16)
    const g = parseInt(cleaned.slice(2, 4), 16)
    const b = parseInt(cleaned.slice(4, 6), 16)
    return `${r}, ${g}, ${b}`
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = parseInt(cleaned[0] + cleaned[0], 16)
    const g = parseInt(cleaned[1] + cleaned[1], 16)
    const b = parseInt(cleaned[2] + cleaned[2], 16)
    return `${r}, ${g}, ${b}`
  }
  return '18, 19, 22'
}

export type ConsoleStyleId =
  | 'follow-theme'
  | 'obsidian'
  | 'daylight'
  | 'cyber'
  | 'aurora'
  | 'paper'

export interface ConsoleStyleResolved {
  id: ConsoleStyleId
  tone: 'dark' | 'light'
  variant: ThemeStyleVariant
  bgHex: string
  headerHex: string
  accentHex: string
  secondaryAccentHex: string
  accentRgb: string
}

export const CONSOLE_STYLE_OPTIONS: Array<{
  id: ConsoleStyleId
  name: string
  desc: string
  previewBg: string
  previewAccent: string
  isLight?: boolean
}> = [
  {
    id: 'follow-theme',
    name: '跟随桌面主题',
    desc: '自动同步当前所选桌面主题的明暗、材质与强调色',
    previewBg: 'linear-gradient(135deg, #0f172a 50%, #f8fafc 50%)',
    previewAccent: '#38bdf8'
  },
  {
    id: 'obsidian',
    name: '极简曜石黑',
    desc: '深邃碳黑高对比暗色工作台，专注无干扰',
    previewBg: '#090d16',
    previewAccent: '#38bdf8'
  },
  {
    id: 'daylight',
    name: '晨雾纯净白',
    desc: '通透瑞士浅色界面，日间办公清晰明亮',
    previewBg: '#f1f5f9',
    previewAccent: '#2563eb',
    isLight: true
  },
  {
    id: 'cyber',
    name: '赛博矩阵 HUD',
    desc: '微距科技网格与霓虹青紫终端光效',
    previewBg: '#050b14',
    previewAccent: '#00f0ff'
  },
  {
    id: 'aurora',
    name: '极光深海蓝',
    desc: '靛蓝深海氛围渐变与星云高亮层次',
    previewBg: '#0b1124',
    previewAccent: '#818cf8'
  },
  {
    id: 'paper',
    name: '温润手账宣纸',
    desc: '暖调米白手账纹理基底，长时间阅读更护眼',
    previewBg: '#f5efe4',
    previewAccent: '#b45309',
    isLight: true
  }
]

export function resolveConsoleStyle(
  styleId: ConsoleStyleId | undefined,
  activeTheme: VisualTheme
): ConsoleStyleResolved {
  const id = styleId || 'follow-theme'
  if (id === 'follow-theme') {
    const isLight = activeTheme.isLight
    const accentHex =
      isLight && activeTheme.accentHex.toLowerCase() === '#18181b'
        ? '#2563eb'
        : activeTheme.accentHex
    return {
      id,
      tone: isLight ? 'light' : 'dark',
      variant: activeTheme.variant,
      bgHex: activeTheme.surfaceHex,
      headerHex: isLight
        ? activeTheme.variant === 'paper'
          ? '#fcf8f0'
          : '#ffffff'
        : activeTheme.surfaceHex,
      accentHex,
      secondaryAccentHex: activeTheme.secondaryAccentHex,
      accentRgb: hexToRgbTuple(accentHex)
    }
  }

  switch (id) {
    case 'daylight':
      return {
        id,
        tone: 'light',
        variant: 'minimal',
        bgHex: '#f1f5f9',
        headerHex: '#ffffff',
        accentHex: '#2563eb',
        secondaryAccentHex: '#059669',
        accentRgb: hexToRgbTuple('#2563eb')
      }
    case 'cyber':
      return {
        id,
        tone: 'dark',
        variant: 'cyber',
        bgHex: '#050b14',
        headerHex: '#081222',
        accentHex: '#00f0ff',
        secondaryAccentHex: '#a855f7',
        accentRgb: hexToRgbTuple('#00f0ff')
      }
    case 'aurora':
      return {
        id,
        tone: 'dark',
        variant: 'glass',
        bgHex: '#0b1124',
        headerHex: '#101836',
        accentHex: '#818cf8',
        secondaryAccentHex: '#38bdf8',
        accentRgb: hexToRgbTuple('#818cf8')
      }
    case 'paper':
      return {
        id,
        tone: 'light',
        variant: 'paper',
        bgHex: '#f5efe4',
        headerHex: '#fcf8f0',
        accentHex: '#b45309',
        secondaryAccentHex: '#4d7c0f',
        accentRgb: hexToRgbTuple('#b45309')
      }
    case 'obsidian':
    default:
      return {
        id: 'obsidian',
        tone: 'dark',
        variant: 'minimal',
        bgHex: '#090d16',
        headerHex: '#0f172a',
        accentHex: '#38bdf8',
        secondaryAccentHex: '#34d399',
        accentRgb: hexToRgbTuple('#38bdf8')
      }
  }
}

export type HabitTickPayload = Record<string, { remainingSeconds: number; todayCount: number }>

export interface AppSettings {
  /** 主控制台界面视觉风格 */
  consoleStyle: ConsoleStyleId
  /** 子事项全部完成时是否自动勾选父任务完成 */
  autoCompleteParentWhenAllSubtasksDone: boolean
  /** 置顶提醒弹窗是否播放轻提示音 */
  soundEnabled: boolean
  /** 投屏/演示防社死模式开关 */
  presentationMode: boolean
  /** 开机自启动 */
  launchAtLogin: boolean
  /** 左侧桌面图标安全避让宽度（px） */
  iconSafeLeftPx: number
  quickAddShortcut: string
  newStickyShortcut: string
  presentationShortcut: string
  toggleClickThroughShortcut: string
  /** 双击桌面空白处隐藏/恢复桌面组件与系统图标 */
  doubleClickDesktopHide?: boolean
  /** 双击桌面触发的当前全隐藏状态 */
  desktopQuickHidden?: boolean
  /** 启用收纳盒后隐藏系统原生桌面图标（退出软件自动恢复） */
  hideNativeDesktopIcons?: boolean
}

export interface AppState {
  tasks: Task[]
  stickyNotes: StickyNote[]
  iconBoxes: IconBox[]
  countdowns: CountdownItem[]
  workday: WorkdayConfig
  habits: HabitItem[]
  pomodoro: PomodoroState
  launchpad: LaunchpadItem[]
  dailyFocus: DailyFocusState
  sysmonConfig: SysmonConfig
  clockConfig: ClockConfig
  capsule: EdgeCapsuleConfig
  widgets: Record<string, WidgetWindowConfig>
  alerts: AlertItem[]
  missedAlertsInPresentation: AlertItem[]
  settings: AppSettings
  activeThemeId: string
  customThemes: VisualTheme[]
}

export function resolveActiveTheme(state?: AppState | null): VisualTheme {
  if (!state) return BUILTIN_THEMES[0]
  const all = [...BUILTIN_THEMES, ...(state.customThemes || [])]
  const matched = all.find((t) => t.id === state.activeThemeId)
  return matched || BUILTIN_THEMES[0]
}

export interface RuntimeStatus {
  /** 用户当前是否正按住 Alt 键临时解除鼠标穿透 */
  altTempUnlockActive: boolean
}

export const QUADRANT_META: Record<
  QuadrantLevel,
  { label: string; shortLabel: string; badgeClass: string; borderClass: string }
> = {
  q1: {
    label: '重要且紧急',
    shortLabel: '重要且紧急',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    borderClass: 'border-rose-500/40'
  },
  q2: {
    label: '重要不紧急',
    shortLabel: '重要不紧急',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    borderClass: 'border-amber-500/40'
  },
  q3: {
    label: '紧急不重要',
    shortLabel: '紧急不重要',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    borderClass: 'border-sky-500/40'
  },
  q4: {
    label: '不重要不紧急',
    shortLabel: '不重要不紧急',
    badgeClass: 'bg-slate-500/20 text-slate-300 border-slate-500/40',
    borderClass: 'border-slate-500/40'
  }
}

export const TASK_COLOR_META: Record<
  TaskColor,
  { name: string; hex: string; barBg: string; dotBg: string; textClass: string }
> = {
  blue: {
    name: '工作蓝',
    hex: '#3b82f6',
    barBg: 'bg-blue-500/85 text-white',
    dotBg: 'bg-blue-400',
    textClass: 'text-blue-400'
  },
  emerald: {
    name: '个人绿',
    hex: '#10b981',
    barBg: 'bg-emerald-500/85 text-white',
    dotBg: 'bg-emerald-400',
    textClass: 'text-emerald-400'
  },
  rose: {
    name: '紧急红',
    hex: '#f43f5e',
    barBg: 'bg-rose-500/85 text-white',
    dotBg: 'bg-rose-400',
    textClass: 'text-rose-400'
  },
  amber: {
    name: '重点橙',
    hex: '#f59e0b',
    barBg: 'bg-amber-500/85 text-slate-950',
    dotBg: 'bg-amber-400',
    textClass: 'text-amber-400'
  },
  violet: {
    name: '学习紫',
    hex: '#8b5cf6',
    barBg: 'bg-violet-500/85 text-white',
    dotBg: 'bg-violet-400',
    textClass: 'text-violet-400'
  },
  cyan: {
    name: '日常青',
    hex: '#06b6d4',
    barBg: 'bg-cyan-500/85 text-slate-950',
    dotBg: 'bg-cyan-400',
    textClass: 'text-cyan-400'
  },
  custom: {
    name: '自定义',
    hex: '#ff375f',
    barBg: 'bg-pink-500/85 text-white',
    dotBg: 'bg-pink-400',
    textClass: 'text-pink-400'
  }
}

export function resolveTaskColor(
  color: TaskColor,
  customColorHex?: string
): { name: string; hex: string; textOnSolid: string } {
  const validCustom =
    color === 'custom' && customColorHex && /^#[0-9a-fA-F]{6}$/.test(customColorHex)
      ? customColorHex.toLowerCase()
      : null
  const meta = TASK_COLOR_META[color] || TASK_COLOR_META.blue
  const hex = validCustom || meta.hex
  const c = hex.replace('#', '')
  const r = parseInt(c.slice(0, 2), 16)
  const g = parseInt(c.slice(2, 4), 16)
  const b = parseInt(c.slice(4, 6), 16)
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return {
    name: meta.name,
    hex,
    textOnSolid: lum > 0.62 ? '#090d16' : '#ffffff'
  }
}

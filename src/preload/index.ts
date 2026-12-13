import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type {
  AppSettings,
  AppState,
  CanvasLayer,
  ClockConfig,
  CountdownItem,
  CreateIconBoxPayload,
  CreateStickyPayload,
  DailyFocusState,
  DesktopLayoutPreset,
  DesktopScannedEntry,
  EdgeCapsuleConfig,
  HabitItem,
  HabitTickPayload,
  IconBox,
  LaunchpadItem,
  PomodoroState,
  RuntimeStatus,
  StickyNote,
  SysmonConfig,
  SystemStatsSnapshot,
  Task,
  VisualTheme,
  WidgetWindowConfig,
  WindowShapeRect,
  WorkdayConfig
} from '@shared/types'

const deskflowApi = {
  getState: (): Promise<AppState> => ipcRenderer.invoke('state:get'),
  getRuntimeStatus: (): Promise<RuntimeStatus> => ipcRenderer.invoke('runtime:get'),

  onStateUpdated: (cb: (state: AppState) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, state: AppState) => cb(state)
    ipcRenderer.on('state:updated', handler)
    return () => ipcRenderer.removeListener('state:updated', handler)
  },

  onRuntimeUpdated: (cb: (status: RuntimeStatus) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, status: RuntimeStatus) => cb(status)
    ipcRenderer.on('runtime:updated', handler)
    return () => ipcRenderer.removeListener('runtime:updated', handler)
  },

  onHabitTick: (cb: (payload: HabitTickPayload) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: HabitTickPayload) => cb(payload)
    ipcRenderer.on('habit:tick', handler)
    return () => ipcRenderer.removeListener('habit:tick', handler)
  },

  onMainNavigate: (
    cb: (payload: { tab?: string; editTaskId?: string; createTaskTitle?: string } | string) => void
  ): (() => void) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      payload: { tab?: string; editTaskId?: string; createTaskTitle?: string } | string
    ) => cb(payload)
    ipcRenderer.on('main:navigate', handler)
    return () => ipcRenderer.removeListener('main:navigate', handler)
  },

  onQuickAddOpened: (cb: (payload: { prefillDate?: string }) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: { prefillDate?: string }) =>
      cb(payload)
    ipcRenderer.on('quickadd:opened', handler)
    return () => ipcRenderer.removeListener('quickadd:opened', handler)
  },

  onCancelInteractions: (cb: () => void): (() => void) => {
    const handler = () => cb()
    ipcRenderer.on('desktop:cancel-interactions', handler)
    return () => ipcRenderer.removeListener('desktop:cancel-interactions', handler)
  },

  // 任务与事项
  upsertTask: (payload: Partial<Task> & { title: string }): Promise<Task> =>
    ipcRenderer.invoke('task:upsert', payload),
  deleteTask: (taskId: string): Promise<void> => ipcRenderer.invoke('task:delete', taskId),
  toggleTask: (taskId: string): Promise<void> => ipcRenderer.invoke('task:toggle', taskId),
  toggleSubtask: (taskId: string, subtaskId: string): Promise<void> =>
    ipcRenderer.invoke('subtask:toggle', taskId, subtaskId),
  addSubtask: (taskId: string, title: string): Promise<void> =>
    ipcRenderer.invoke('subtask:add', taskId, title),
  postponeOverdueTasks: (taskId?: string): Promise<void> =>
    ipcRenderer.invoke('task:postpone-overdue', taskId),

  // 便签
  createStickyNote: (partial?: CreateStickyPayload): Promise<StickyNote> =>
    ipcRenderer.invoke('sticky:create', partial),
  updateStickyNote: (id: string, patch: Partial<StickyNote>): Promise<void> =>
    ipcRenderer.invoke('sticky:update', id, patch),
  deleteStickyNote: (id: string): Promise<void> => ipcRenderer.invoke('sticky:delete', id),

  // 仿 Coodesker 桌面图标收纳盒与桌面一键显隐
  createIconBox: (partial?: CreateIconBoxPayload): Promise<IconBox> =>
    ipcRenderer.invoke('iconbox:create', partial),
  updateIconBox: (id: string, patch: Partial<IconBox>): Promise<void> =>
    ipcRenderer.invoke('iconbox:update', id, patch),
  deleteIconBox: (id: string): Promise<void> => ipcRenderer.invoke('iconbox:delete', id),
  autoOrganizeDesktopIcons: (hideNativeIcons = true): Promise<{ count: number }> =>
    ipcRenderer.invoke('iconbox:auto-organize', hideNativeIcons),
  scanFolderEntries: (folderPath: string): Promise<DesktopScannedEntry[]> =>
    ipcRenderer.invoke('iconbox:scan-folder', folderPath),
  inspectIconBoxPaths: (paths: string[]): Promise<DesktopScannedEntry[]> =>
    ipcRenderer.invoke('iconbox:inspect-paths', paths),
  resolveIconsForTargets: (targets: string[]): Promise<Record<string, string>> =>
    ipcRenderer.invoke('iconbox:resolve-icons', targets),
  openIconBoxEntry: (
    kind: 'path' | 'url' | 'shell',
    target: string
  ): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('iconbox:open-entry', kind, target),
  revealInExplorer: (targetPath: string): Promise<void> =>
    ipcRenderer.invoke('iconbox:reveal', targetPath),
  toggleDesktopQuickHide: (): Promise<boolean> =>
    ipcRenderer.invoke('desktop:toggle-quick-hide'),
  getPathForFile: (file: File): string => {
    try {
      return webUtils.getPathForFile(file)
    } catch {
      return ''
    }
  },

  // 倒计时、考勤、习惯
  upsertCountdown: (
    item: Partial<CountdownItem> & { title: string; targetAt: string }
  ): Promise<void> => ipcRenderer.invoke('countdown:upsert', item),
  deleteCountdown: (id: string): Promise<void> => ipcRenderer.invoke('countdown:delete', id),
  updateWorkday: (patch: Partial<WorkdayConfig>): Promise<void> =>
    ipcRenderer.invoke('workday:update', patch),
  upsertHabit: (patch: Partial<HabitItem> & { id?: string; title?: string }): Promise<void> =>
    ipcRenderer.invoke('habit:upsert', patch),
  deleteHabit: (id: string): Promise<void> => ipcRenderer.invoke('habit:delete', id),
  checkInHabit: (id: string): Promise<void> => ipcRenderer.invoke('habit:checkin', id),
  deferHabit: (id: string, snoozeMinutes?: number): Promise<void> =>
    ipcRenderer.invoke('habit:defer', id, snoozeMinutes),

  // 组件、双图层、主题与设置
  setLayerInteractive: (layer: CanvasLayer, interactive: boolean): Promise<void> =>
    ipcRenderer.invoke('desktop:set-interactive', layer, interactive),
  setLayerShape: (layer: CanvasLayer, rects: WindowShapeRect[]): void =>
    ipcRenderer.send('desktop:set-shape', layer, rects),
  focusLayerWindow: (layer: CanvasLayer): Promise<void> =>
    ipcRenderer.invoke('desktop:focus-layer', layer),
  updateWidget: (widgetId: string, patch: Partial<WidgetWindowConfig>): Promise<void> =>
    ipcRenderer.invoke('widget:update', widgetId, patch),
  batchUpdateWidgets: (patch: Partial<WidgetWindowConfig>): Promise<void> =>
    ipcRenderer.invoke('widget:batch-update', patch),
  applyLayoutPreset: (
    preset: DesktopLayoutPreset,
    screenW: number,
    screenH: number
  ): Promise<void> => ipcRenderer.invoke('widget:apply-layout', preset, screenW, screenH),
  setDisplayWidgetsClickThrough: (enabled: boolean): Promise<void> =>
    ipcRenderer.invoke('widget:display-passthrough', enabled),
  selectTheme: (themeId: string): Promise<void> => ipcRenderer.invoke('theme:select', themeId),
  saveCustomTheme: (theme: VisualTheme): Promise<VisualTheme> =>
    ipcRenderer.invoke('theme:save-custom', theme),
  deleteCustomTheme: (themeId: string): Promise<void> =>
    ipcRenderer.invoke('theme:delete-custom', themeId),
  updateSettings: (patch: Partial<AppSettings>): Promise<void> =>
    ipcRenderer.invoke('settings:update', patch),

  // 系统监控、靠边小胶囊、番茄钟、快捷启动坞、今日核心目标
  getSystemStats: (): Promise<SystemStatsSnapshot> => ipcRenderer.invoke('sysmon:get'),
  updateSysmonConfig: (patch: Partial<SysmonConfig>): Promise<void> =>
    ipcRenderer.invoke('sysmon:update-config', patch),
  updateClockConfig: (patch: Partial<ClockConfig>): Promise<void> =>
    ipcRenderer.invoke('clock:update-config', patch),
  updateCapsule: (patch: Partial<EdgeCapsuleConfig>): Promise<void> =>
    ipcRenderer.invoke('capsule:update', patch),
  updatePomodoro: (patch: Partial<PomodoroState>): Promise<void> =>
    ipcRenderer.invoke('pomodoro:update', patch),
  completePomodoroSession: (mode: 'work' | 'break', taskTitle?: string): Promise<void> =>
    ipcRenderer.invoke('pomodoro:complete', mode, taskTitle),
  upsertLaunchpadItem: (
    item: Partial<LaunchpadItem> & { name: string; target: string; kind: 'url' | 'path' }
  ): Promise<void> => ipcRenderer.invoke('launchpad:upsert', item),
  deleteLaunchpadItem: (id: string): Promise<void> => ipcRenderer.invoke('launchpad:delete', id),
  openLaunchpadTarget: (kind: 'url' | 'path', target: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('launchpad:open', kind, target),
  pickLaunchpadPath: (
    pickMode?: 'file' | 'folder'
  ): Promise<{ ok: boolean; target?: string; name?: string }> =>
    ipcRenderer.invoke('launchpad:pick', pickMode),
  updateDailyFocus: (patch: Partial<DailyFocusState>): Promise<void> =>
    ipcRenderer.invoke('dailyfocus:update', patch),

  // 提醒弹窗
  dismissAlert: (alertId: string): Promise<void> => ipcRenderer.invoke('alert:dismiss', alertId),
  snoozeTaskAlert: (alertId: string, taskId: string, minutes: number): Promise<void> =>
    ipcRenderer.invoke('alert:snooze-task', alertId, taskId, minutes),
  triggerTestAlert: (): Promise<void> => ipcRenderer.invoke('alert:test'),

  // 窗口控制
  openMainWindow: (tab?: string, editTaskId?: string, createTaskTitle?: string): Promise<void> =>
    ipcRenderer.invoke('window:open-main', tab, editTaskId, createTaskTitle),
  minimizeMainWindow: (): Promise<void> => ipcRenderer.invoke('window:main-minimize'),
  toggleMaximizeMainWindow: (): Promise<void> => ipcRenderer.invoke('window:main-maximize'),
  hideMainWindow: (): Promise<void> => ipcRenderer.invoke('window:main-hide'),
  openQuickAdd: (prefillDate?: string): Promise<void> =>
    ipcRenderer.invoke('window:quick-add', prefillDate),
  hideQuickAdd: (): Promise<void> => ipcRenderer.invoke('window:quick-add-hide'),

  // 备份与恢复
  exportBackup: (): Promise<{ ok: boolean; filePath?: string }> =>
    ipcRenderer.invoke('backup:export'),
  importBackup: (): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('backup:import'),
  resetDemoState: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('backup:reset-demo')
}

export type DeskflowApi = typeof deskflowApi

contextBridge.exposeInMainWorld('deskflow', deskflowApi)

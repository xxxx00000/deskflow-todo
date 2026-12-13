import { app, BrowserWindow, dialog, ipcMain, powerMonitor, shell } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { basename, dirname, join } from 'path'
import { format } from 'date-fns'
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
  EdgeCapsuleConfig,
  HabitItem,
  IconBox,
  LaunchpadItem,
  PomodoroState,
  StickyNote,
  SysmonConfig,
  Task,
  VisualTheme,
  WidgetWindowConfig,
  WindowShapeRect,
  WorkdayConfig
} from '@shared/types'
import { StateStore } from './store'
import { WindowManager } from './windowManager'
import { ReminderScheduler } from './scheduler'
import { TrayAndShortcutManager } from './tray'
import { sampleFullSystemStats } from './sysmon'
import {
  classifyPathMetadata,
  getFileIconDataUrl,
  openIconBoxEntry,
  resolveIconsForTargets,
  revealInExplorer,
  scanFolderEntries,
  scanSystemDesktop
} from './desktopIcons'

app.setName('DeskFlow')
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch(
  'disable-features',
  'TranslateUI,AutofillServerCommunication,CalculateNativeWinOcclusion'
)
app.commandLine.appendSwitch('disable-spell-checking')
app.commandLine.appendSwitch('renderer-process-limit', '1')
app.commandLine.appendSwitch('disable-site-isolation-trials')
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=64 --optimize-for-size')
app.commandLine.appendSwitch('disk-cache-size', '1')
app.commandLine.appendSwitch('media-cache-size', '1')
app.commandLine.appendSwitch('disable-gpu-shader-disk-cache')
app.commandLine.appendSwitch('disable-webgl')
app.commandLine.appendSwitch('disable-webgl2')
app.commandLine.appendSwitch('disable-component-update')
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('disable-default-apps')
app.commandLine.appendSwitch('disable-extensions')

// 若可执行文件同级存在 DeskFlow-Data 文件夹，则启用完全免配置便携存储（适合拷进 U 盘跨电脑使用）
const portableExecDir = process.env.PORTABLE_EXECUTABLE_DIR || dirname(process.execPath)
const portableDataDir = join(portableExecDir, 'DeskFlow-Data')
if (existsSync(portableDataDir)) {
  app.setPath('userData', portableDataDir)
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
}

let store: StateStore
let winMgr: WindowManager
let scheduler: ReminderScheduler
let trayMgr: TrayAndShortcutManager

function registerIpcHandlers(): void {
  ipcMain.handle('state:get', () => store.getState())
  ipcMain.handle('runtime:get', () => winMgr.getRuntimeStatus())

  // 任务与事项
  ipcMain.handle('task:upsert', (_e, payload: Partial<Task> & { title: string }) =>
    store.upsertTask(payload)
  )
  ipcMain.handle('task:delete', (_e, taskId: string) => store.deleteTask(taskId))
  ipcMain.handle('task:toggle', (_e, taskId: string) => store.toggleTask(taskId))
  ipcMain.handle('subtask:toggle', (_e, taskId: string, subtaskId: string) =>
    store.toggleSubtask(taskId, subtaskId)
  )
  ipcMain.handle('subtask:add', (_e, taskId: string, title: string) =>
    store.addSubtask(taskId, title)
  )
  ipcMain.handle('task:postpone-overdue', (_e, taskId?: string) =>
    store.postponeOverdueTasksToToday(taskId)
  )

  // 便签
  ipcMain.handle('sticky:create', (_e, partial?: CreateStickyPayload) => {
    const note = store.createStickyNote(partial)
    if (partial?.alwaysOnTop) {
      winMgr.focusLayerWindow('top')
    }
    return note
  })
  ipcMain.handle('sticky:update', (_e, id: string, patch: Partial<StickyNote>) =>
    store.updateStickyNote(id, patch)
  )
  ipcMain.handle('sticky:delete', (_e, id: string) => store.deleteStickyNote(id))

  // 仿 Coodesker 桌面图标收纳盒与双击桌面隐藏
  ipcMain.handle('iconbox:create', (_e, partial?: CreateIconBoxPayload) =>
    store.createIconBox(partial)
  )
  ipcMain.handle('iconbox:update', (_e, id: string, patch: Partial<IconBox>) =>
    store.updateIconBox(id, patch)
  )
  ipcMain.handle('iconbox:delete', (_e, id: string) => store.deleteIconBox(id))
  ipcMain.handle('iconbox:auto-organize', async (_e, hideNativeIcons = true) => {
    const scanned = await scanSystemDesktop()
    return store.organizeDesktopIntoBoxes(scanned, hideNativeIcons)
  })
  ipcMain.handle('iconbox:scan-folder', (_e, folderPath: string) => scanFolderEntries(folderPath))
  ipcMain.handle('iconbox:inspect-paths', async (_e, paths: string[]) => {
    const unique = [...new Set((paths || []).filter(Boolean))]
    return Promise.all(
      unique.map(async (target) => {
        const meta = classifyPathMetadata(target)
        const iconDataUrl =
          meta.itemType === 'folder' ? '' : await getFileIconDataUrl(target)
        return {
          name: meta.name,
          target,
          itemType: meta.itemType,
          kind: 'path' as const,
          ext: '',
          mtimeMs: meta.mtimeMs,
          iconDataUrl
        }
      })
    )
  })
  ipcMain.handle('iconbox:resolve-icons', (_e, targets: string[]) =>
    resolveIconsForTargets(targets)
  )
  ipcMain.handle('iconbox:open-entry', (_e, kind: 'path' | 'url' | 'shell', target: string) =>
    openIconBoxEntry(kind, target)
  )
  ipcMain.handle('iconbox:reveal', (_e, targetPath: string) => revealInExplorer(targetPath))
  ipcMain.handle('desktop:toggle-quick-hide', () => store.toggleDesktopQuickHide())

  // 倒计时、上班时间、习惯
  ipcMain.handle(
    'countdown:upsert',
    (_e, item: Partial<CountdownItem> & { title: string; targetAt: string }) =>
      store.upsertCountdown(item)
  )
  ipcMain.handle('countdown:delete', (_e, id: string) => store.deleteCountdown(id))
  ipcMain.handle('workday:update', (_e, patch: Partial<WorkdayConfig>) =>
    store.updateWorkday(patch)
  )
  ipcMain.handle('habit:upsert', (_e, patch: Partial<HabitItem> & { id?: string; title?: string }) =>
    store.upsertHabit(patch)
  )
  ipcMain.handle('habit:delete', (_e, id: string) => store.deleteHabit(id))
  ipcMain.handle('habit:checkin', (_e, id: string) => store.checkInHabit(id))
  ipcMain.handle('habit:defer', (_e, id: string, snoozeMinutes?: number) =>
    store.deferOrSkipHabit(id, snoozeMinutes)
  )

  // 组件、图层、主题与设置
  ipcMain.handle('desktop:set-interactive', (_e, layer: CanvasLayer, interactive: boolean) => {
    winMgr.setLayerInteractive(layer, Boolean(interactive))
  })
  ipcMain.on('desktop:set-shape', (_e, layer: CanvasLayer, rects: WindowShapeRect[]) => {
    winMgr.setLayerShape(layer, rects || [])
  })
  ipcMain.handle('desktop:focus-layer', (_e, layer: CanvasLayer) => winMgr.focusLayerWindow(layer))
  ipcMain.handle('widget:update', (_e, widgetId: string, patch: Partial<WidgetWindowConfig>) =>
    store.updateWidgetConfig(widgetId, patch)
  )
  ipcMain.handle('widget:batch-update', (_e, patch: Partial<WidgetWindowConfig>) =>
    store.batchUpdateAllWidgets(patch)
  )
  ipcMain.handle(
    'widget:apply-layout',
    (_e, preset: DesktopLayoutPreset, screenW: number, screenH: number) =>
      store.applyLayoutPreset(preset, screenW, screenH)
  )
  ipcMain.handle('widget:display-passthrough', (_e, enabled: boolean) =>
    store.setDisplayWidgetsClickThrough(enabled)
  )
  ipcMain.handle('theme:select', (_e, themeId: string) => store.selectTheme(themeId))
  ipcMain.handle('theme:save-custom', (_e, theme: VisualTheme) => store.upsertCustomTheme(theme))
  ipcMain.handle('theme:delete-custom', (_e, themeId: string) => store.deleteCustomTheme(themeId))
  ipcMain.handle('settings:update', (_e, patch: Partial<AppSettings>) => {
    store.updateSettings(patch)
    if (patch.launchAtLogin !== undefined && app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: patch.launchAtLogin })
    }
  })

  // 新增组件业务通道：系统监控、时钟样式、靠边小胶囊、番茄钟、快捷启动坞、今日核心目标
  ipcMain.handle('sysmon:get', () =>
    sampleFullSystemStats(store.getState().sysmonConfig.enabledMetrics)
  )
  ipcMain.handle('sysmon:update-config', (_e, patch: Partial<SysmonConfig>) =>
    store.updateSysmonConfig(patch)
  )
  ipcMain.handle('clock:update-config', (_e, patch: Partial<ClockConfig>) =>
    store.updateClockConfig(patch)
  )
  ipcMain.handle('capsule:update', (_e, patch: Partial<EdgeCapsuleConfig>) =>
    store.updateCapsuleConfig(patch)
  )
  ipcMain.handle('pomodoro:update', (_e, patch: Partial<PomodoroState>) =>
    store.updatePomodoro(patch)
  )
  ipcMain.handle('pomodoro:complete', (_e, mode: 'work' | 'break', taskTitle?: string) =>
    store.completePomodoroSession(mode, taskTitle)
  )
  ipcMain.handle(
    'launchpad:upsert',
    (_e, item: Partial<LaunchpadItem> & { name: string; target: string; kind: 'url' | 'path' }) =>
      store.upsertLaunchpadItem(item)
  )
  ipcMain.handle('launchpad:delete', (_e, id: string) => store.deleteLaunchpadItem(id))
  ipcMain.handle('launchpad:open', async (_e, kind: 'url' | 'path', target: string) => {
    if (kind === 'url') {
      if (!/^https?:\/\//i.test(target)) return { ok: false }
      await shell.openExternal(target)
      return { ok: true }
    }
    const err = await shell.openPath(target)
    return { ok: !err, error: err || undefined }
  })
  ipcMain.handle('launchpad:pick', async (_e, pickMode: 'file' | 'folder' = 'file') => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: pickMode === 'folder' ? '选择快捷打开的本地文件夹' : '选择快捷启动的本地程序或文件',
      properties: [pickMode === 'folder' ? 'openDirectory' : 'openFile']
    })
    if (canceled || filePaths.length === 0) return { ok: false }
    const target = filePaths[0]
    const rawName = basename(target).replace(/\.[^.]+$/, '') || target
    return { ok: true, target, name: rawName }
  })
  ipcMain.handle('dailyfocus:update', (_e, patch: Partial<DailyFocusState>) =>
    store.updateDailyFocus(patch)
  )

  // 提醒弹窗操作
  ipcMain.handle('alert:dismiss', (_e, alertId: string) => store.dismissAlert(alertId))
  ipcMain.handle('alert:snooze-task', (_e, alertId: string, taskId: string, minutes: number) =>
    store.snoozeTaskAlert(alertId, taskId, minutes)
  )
  ipcMain.handle('alert:test', () => {
    store.enqueueAlert({
      id: `alert-demo-${Date.now()}`,
      sourceType: 'habit',
      sourceId: store.getState().habits[0]?.id || 'habit-water',
      title: '置顶强提醒弹窗测试：喝一杯温水',
      subtitle: '即使正在全屏写代码或看文档，也能清晰看到并直接一键打卡或推迟',
      triggeredAt: new Date().toISOString(),
      habitIcon: 'droplet',
      todayCount: store.getState().habits[0]?.todayCount ?? 2,
      dailyTarget: store.getState().habits[0]?.dailyTarget ?? 8
    })
  })

  // 窗口导航与控制
  ipcMain.handle(
    'window:open-main',
    (_e, tab?: string, editTaskId?: string, createTaskTitle?: string) => {
      winMgr.openOrFocusMainWindow(tab, editTaskId, createTaskTitle)
    }
  )
  ipcMain.handle('window:main-minimize', () => winMgr.minimizeMainWindow())
  ipcMain.handle('window:main-maximize', () => winMgr.toggleMaximizeMainWindow())
  ipcMain.handle('window:main-hide', () => winMgr.hideMainWindow())
  ipcMain.handle('window:quick-add', (_e, prefillDate?: string) =>
    winMgr.toggleQuickAddWindow(prefillDate)
  )
  ipcMain.handle('window:quick-add-hide', () => winMgr.hideQuickAddWindow())

  // 数据备份导出与导入
  ipcMain.handle('backup:export', async () => {
    const { canceled, filePath } = await dialog.showSaveDialog({
      title: '导出 DeskFlow 备份数据',
      defaultPath: `deskflow-backup-${format(new Date(), 'yyyy-MM-dd')}.json`,
      filters: [{ name: 'JSON Backup', extensions: ['json'] }]
    })
    if (canceled || !filePath) return { ok: false }
    writeFileSync(filePath, JSON.stringify(store.getState(), null, 2), 'utf-8')
    return { ok: true, filePath }
  })

  ipcMain.handle('backup:import', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: '导入 DeskFlow 备份数据',
      properties: ['openFile'],
      filters: [{ name: 'JSON Backup', extensions: ['json'] }]
    })
    if (canceled || filePaths.length === 0) return { ok: false }
    try {
      const raw = readFileSync(filePaths[0], 'utf-8')
      const parsed = JSON.parse(raw) as AppState
      store.replaceFullState(parsed)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: String(err) }
    }
  })

  ipcMain.handle('backup:reset-demo', () => {
    store.resetDemoState()
    return { ok: true }
  })
}

app.whenReady().then(() => {
  store = new StateStore()
  winMgr = new WindowManager(store)
  scheduler = new ReminderScheduler(store)
  trayMgr = new TrayAndShortcutManager(store, winMgr)

  registerIpcHandlers()
  winMgr.initScreenListeners()
  trayMgr.init()

  // 启动主界面与单一全屏桌面小组件图层
  winMgr.openOrFocusMainWindow()
  winMgr.syncAllWithState(store.getState())
  scheduler.start()

  powerMonitor.on('suspend', () => {
    scheduler.setPaused(true)
    winMgr.setSystemIdle(true)
  })
  powerMonitor.on('lock-screen', () => {
    scheduler.setPaused(true)
    winMgr.setSystemIdle(true)
  })
  powerMonitor.on('resume', () => {
    scheduler.setPaused(false)
    winMgr.setSystemIdle(false)
  })
  powerMonitor.on('unlock-screen', () => {
    scheduler.setPaused(false)
    winMgr.setSystemIdle(false)
  })

  if (process.argv.includes('--smoke-test')) {
    setTimeout(async () => {
      const mainOk = await winMgr.verifyMainWindowHealth()
      winMgr.hideMainWindow()
      setTimeout(async () => {
        const audit = await winMgr.verifyOverlayProtection(process.env.DESKFLOW_SMOKE_DIR)
        const wins = BrowserWindow.getAllWindows()
        const st = store.getState()
        const visible = Object.values(st.widgets).filter(
          (w) => w.enabled && !(st.settings.presentationMode && w.hideInPresentation)
        )
        const capVisible =
          st.capsule.enabled && !(st.settings.presentationMode && st.capsule.hideInPresentation)
        const bottomExpected =
          visible.some((w) => !w.alwaysOnTop) || (capVisible && !st.capsule.alwaysOnTop) ? 1 : 0
        const topExpected =
          visible.some((w) => Boolean(w.alwaysOnTop)) || (capVisible && st.capsule.alwaysOnTop)
            ? 1
            : 0
        const expectedBg = bottomExpected + topExpected
        console.log(
          `[SMOKE_TEST_V341_OK] main_ok=${mainOk} bg_windows=${wins.length} bottom_pass=${audit.bottomPassed} bottom_rgn=${audit.bottom?.rgnType ?? 0}@${audit.bottom?.rgnTopPx ?? 0}px top_pass=${audit.topPassed} top_rgn=${audit.top?.rgnType ?? 0}@${audit.top?.rgnTopPx ?? 0}px top_ex_trans=${audit.top?.exTransparent ?? false}`
        )
        const passed = mainOk && wins.length === expectedBg && audit.passed
        winMgr.setQuitting(true)
        scheduler.stop()
        trayMgr.dispose()
        store.flushSync()
        app.exit(passed ? 0 : 1)
      }, 800)
    }, 2200)
  }

  app.on('second-instance', () => {
    winMgr.openOrFocusMainWindow()
  })
})

app.on('window-all-closed', () => {
  // 托盘常驻应用：关闭主窗口时继续保持桌面组件与提醒运行
})

app.on('before-quit', () => {
  if (winMgr) winMgr.setQuitting(true)
  if (scheduler) scheduler.stop()
  if (trayMgr) trayMgr.dispose()
  if (store) store.flushSync()
})

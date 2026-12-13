import { app, BrowserWindow, screen, session, type Rectangle } from 'electron'
import { existsSync, mkdirSync, writeFileSync } from 'fs'
import { join } from 'path'
import {
  resolveActiveTheme,
  resolveConsoleStyle,
  type AppState,
  type CanvasLayer,
  type EdgeCapsuleConfig,
  type RuntimeStatus,
  type WidgetWindowConfig,
  type WindowShapeRect
} from '@shared/types'
import type { StateStore } from './store'
import {
  applyWindowBottomPin,
  DesktopDoubleClickDetector,
  inspectWindowKernelProtection,
  isAltKeyPressed,
  setNativeDesktopIconsVisible,
  sinkWindowToBottom,
  stripFramelessWindowBorder,
  syncDesktopBottomZOrder,
  trimProcessesMemory,
  type KernelProtectionReport
} from './win32'

export const DESKTOP_TOP_GUARD_PX = 48
const ALERT_TOP_GUARD_PX = 48
const QUICKADD_TOP_GUARD_PX = 48

function computeLayerInitialShapes(
  widgets: WidgetWindowConfig[],
  includeCapsule: boolean,
  capsule: EdgeCapsuleConfig,
  workBounds: { width: number; height: number },
  effectiveContentH?: number
): Rectangle[] {
  const SHAPE_PAD = 3
  const padRect = (rx: number, ry: number, rw: number, rh: number): Rectangle => {
    const x0 = Math.max(0, Math.floor(rx) - SHAPE_PAD)
    const y0 = Math.max(DESKTOP_TOP_GUARD_PX, DESKTOP_TOP_GUARD_PX + Math.floor(ry) - SHAPE_PAD)
    const x1 = Math.min(workBounds.width, Math.ceil(rx + rw) + SHAPE_PAD)
    const y1 = Math.min(
      workBounds.height,
      DESKTOP_TOP_GUARD_PX + Math.ceil(ry + rh) + SHAPE_PAD
    )
    return {
      x: x0,
      y: y0,
      width: Math.max(1, x1 - x0),
      height: Math.max(1, y1 - y0)
    }
  }

  const rects: Rectangle[] = []
  for (const cfg of widgets) {
    const minW = cfg.kind === 'iconbox' ? 28 : 240
    const w = Math.max(minW, Math.min(cfg.width, workBounds.width))
    const minH = cfg.kind === 'iconbox' ? 40 : 150
    const h = Math.max(minH, Math.min(cfg.height, workBounds.height))
    const rawX = cfg.x ?? 40
    const rawY = cfg.y ?? 40
    const x = Math.max(0, Math.min(rawX, Math.max(0, workBounds.width - Math.min(w, 120))))
    const y = Math.max(0, Math.min(rawY, Math.max(0, workBounds.height - Math.min(h, 80))))
    rects.push(padRect(x, y, w, h))
  }
  if (includeCapsule) {
    const contentH = effectiveContentH ?? Math.max(400, workBounds.height - DESKTOP_TOP_GUARD_PX)
    if (capsule.dockMode === 'float') {
      const fx = Math.max(
        4,
        Math.min(workBounds.width - 210, Math.round(capsule.floatX ?? workBounds.width * 0.72))
      )
      const fy = Math.max(
        4,
        Math.min(contentH - 56, Math.round(capsule.floatY ?? contentH * 0.28))
      )
      rects.push(padRect(fx, fy, 204, 46))
    } else {
      const vy = Math.round(
        Math.max(12, Math.min(Math.max(12, contentH - 220), contentH * capsule.yRatio))
      )
      const cx = capsule.dockMode === 'left' ? 0 : Math.max(0, workBounds.width - 24)
      rects.push(padRect(cx, vy, 24, 78))
    }
  }
  return rects.length > 0 ? rects : [{ x: 0, y: DESKTOP_TOP_GUARD_PX, width: 1, height: 1 }]
}

export class WindowManager {
  private store: StateStore
  private mainWindow: BrowserWindow | null = null
  private layerWindows: Record<CanvasLayer, BrowserWindow | null> = { bottom: null, top: null }
  private layerInteractive: Record<CanvasLayer, boolean> = { bottom: true, top: true }
  private layerHasClickThrough: Record<CanvasLayer, boolean> = { bottom: false, top: false }
  private layerRendererShapeSet: Record<CanvasLayer, boolean> = { bottom: false, top: false }
  private layerAllowClose: Record<CanvasLayer, boolean> = { bottom: false, top: false }
  private pendingLayerFocus: Record<CanvasLayer, boolean> = { bottom: false, top: false }
  private lastBottomPinned: boolean | null = null
  private alertWindow: BrowserWindow | null = null
  private quickAddWindow: BrowserWindow | null = null
  private altPollTimer: NodeJS.Timeout | null = null
  private bottomZOrderTimer: NodeJS.Timeout | null = null
  private desktopDblClickDetector: DesktopDoubleClickDetector
  private altTempUnlockActive = false
  private systemIdle = false
  private lastSyncKey = ''
  private screenListenersBound = false
  private isQuitting = false
  private memTrimTimer: NodeJS.Timeout | null = null
  private bgTrimInterval: NodeJS.Timeout | null = null

  constructor(store: StateStore) {
    this.store = store
    this.desktopDblClickDetector = new DesktopDoubleClickDetector(() => {
      this.store.toggleDesktopQuickHide()
    })
    this.store.onChange((state) => {
      this.syncAllWithState(state)
    })
  }

  public setQuitting(quitting: boolean): void {
    this.isQuitting = quitting
    if (quitting) {
      this.desktopDblClickDetector.stop()
      if (!process.argv.includes('--smoke-test')) {
        setNativeDesktopIconsVisible(true)
      }
      if (this.memTrimTimer) {
        clearTimeout(this.memTrimTimer)
        this.memTrimTimer = null
      }
      if (this.bgTrimInterval) {
        clearInterval(this.bgTrimInterval)
        this.bgTrimInterval = null
      }
      if (this.bottomZOrderTimer) {
        clearInterval(this.bottomZOrderTimer)
        this.bottomZOrderTimer = null
      }
    }
  }

  public scheduleMemoryTrim(delayMs = 1800): void {
    if (this.isQuitting) return
    if (this.memTrimTimer) {
      clearTimeout(this.memTrimTimer)
    }
    this.memTrimTimer = setTimeout(() => {
      this.memTrimTimer = null
      if (this.isQuitting) return
      try {
        session.defaultSession.clearCache().catch(() => {})
        session.defaultSession.clearCodeCaches({}).catch(() => {})
      } catch {
        // ignore session cache clear error
      }
      trimProcessesMemory(app.getAppMetrics().map((m) => m.pid))
    }, delayMs)
  }

  public setSystemIdle(idle: boolean): void {
    this.systemIdle = idle
    this.lastSyncKey = ''
    for (const layer of ['bottom', 'top'] as const) {
      const win = this.layerWindows[layer]
      if (win && !win.isDestroyed()) {
        win.webContents.setBackgroundThrottling(idle)
      }
    }
    if (idle) {
      this.desktopDblClickDetector.stop()
      if (this.altPollTimer) {
        clearInterval(this.altPollTimer)
        this.altPollTimer = null
      }
      if (this.altTempUnlockActive) {
        this.altTempUnlockActive = false
        this.broadcastRuntimeStatus()
      }
      this.scheduleMemoryTrim(600)
    } else {
      const st = this.store.getState()
      this.updateAltPollerState(st)
      this.updateDesktopDoubleClickDetector(st)
    }
    this.updateBottomZOrderWatchdog()
  }

  private getAppIconPath(): string | undefined {
    const candidates = [
      join(__dirname, '../../resources/icon.png'),
      join(app.getAppPath(), 'resources/icon.png')
    ]
    return candidates.find((p) => existsSync(p))
  }

  public cancelLayerInteractions(): void {
    for (const layer of ['bottom', 'top'] as const) {
      const win = this.layerWindows[layer]
      if (win && !win.isDestroyed()) {
        win.webContents.send('desktop:cancel-interactions')
      }
    }
  }

  public getRuntimeStatus(): RuntimeStatus {
    return { altTempUnlockActive: this.altTempUnlockActive }
  }

  private prepareCleanTransparentWindow(win: BrowserWindow): void {
    win.setTitle('')
    win.setSkipTaskbar(true)
    if (win.listenerCount('page-title-updated') === 0) {
      win.on('page-title-updated', (e) => e.preventDefault())
    }
    stripFramelessWindowBorder(win)
  }

  /** 轻量 Win+D 守护定时器：桌面置底激活时每 250ms 对齐壁纸/桌面宿主的 Z-Order */
  private updateBottomZOrderWatchdog(): void {
    const active =
      !this.isQuitting &&
      !this.systemIdle &&
      Boolean(
        this.lastBottomPinned &&
          this.layerWindows.bottom &&
          !this.layerWindows.bottom.isDestroyed()
      )

    if (active && !this.bottomZOrderTimer) {
      this.bottomZOrderTimer = setInterval(() => {
        const bWin = this.layerWindows.bottom
        if (!bWin || bWin.isDestroyed() || !this.lastBottomPinned) {
          this.updateBottomZOrderWatchdog()
          return
        }
        syncDesktopBottomZOrder(bWin, this.layerWindows.top)
      }, 250)
    } else if (!active && this.bottomZOrderTimer) {
      clearInterval(this.bottomZOrderTimer)
      this.bottomZOrderTimer = null
    }
  }

  /** 校验主控制台窗口是否真实处于可见绘制且已挂载 DOM（防 Chromium 误判遮挡冻结在 0 FPS） */
  public async verifyMainWindowHealth(): Promise<boolean> {
    const win = this.mainWindow
    if (!win || win.isDestroyed()) return false
    try {
      const stats = (await win.webContents.executeJavaScript(
        '({ vis: document.visibilityState, len: document.getElementById("root")?.innerHTML?.length || 0 })'
      )) as { vis: string; len: number }
      return stats.vis === 'visible' && stats.len > 500
    } catch {
      return false
    }
  }

  /** 对双图层底层与置顶层的 Win32 内核裁剪区、样式、置顶标志、任务栏排除与离屏截图做确定性验证 */
  public async verifyOverlayProtection(smokeDir?: string): Promise<{
    bottom: KernelProtectionReport | null
    top: KernelProtectionReport | null
    bottomPassed: boolean
    topPassed: boolean
    passed: boolean
  }> {
    const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))
    const focusTarget = this.layerWindows.top || this.layerWindows.bottom
    if (focusTarget && !focusTarget.isDestroyed()) {
      focusTarget.focus()
      await delay(140)
      focusTarget.blur()
      await delay(140)
    }

    const checkLayer = (layer: CanvasLayer): { report: KernelProtectionReport | null; ok: boolean } => {
      const win = this.layerWindows[layer]
      if (!win || win.isDestroyed()) {
        return { report: null, ok: true }
      }
      const scale = screen.getDisplayMatching(win.getBounds()).scaleFactor || 1
      const minGuardPx = Math.round(DESKTOP_TOP_GUARD_PX * scale) - 2
      const report = inspectWindowKernelProtection(win)
      const topPinnedOk = layer === 'top' ? win.isAlwaysOnTop() : true
      const exTransOk = this.layerHasClickThrough[layer] ? true : !report.exTransparent
      const ok =
        report.cleanPopup &&
        report.ncDelta === 0 &&
        report.titleLen === 0 &&
        report.rgnType >= 2 &&
        report.rgnTopPx >= minGuardPx &&
        report.exToolWindow &&
        topPinnedOk &&
        exTransOk
      return { report, ok }
    }

    const b = checkLayer('bottom')
    const t = checkLayer('top')

    let bottomDomOk = true
    if (this.layerWindows.bottom && !this.layerWindows.bottom.isDestroyed()) {
      try {
        const bDom = (await this.layerWindows.bottom.webContents.executeJavaScript(
          '({ vis: document.visibilityState, len: document.getElementById("root")?.innerHTML?.length || 0 })'
        )) as { vis: string; len: number }
        bottomDomOk = bDom.vis === 'visible' && bDom.len > 100
      } catch {
        bottomDomOk = false
      }
    }

    let topDomOk = true
    if (this.layerWindows.top && !this.layerWindows.top.isDestroyed()) {
      try {
        const tDom = (await this.layerWindows.top.webContents.executeJavaScript(
          '({ vis: document.visibilityState, len: document.getElementById("root")?.innerHTML?.length || 0 })'
        )) as { vis: string; len: number }
        topDomOk = tDom.vis === 'visible' && tDom.len > 100
      } catch {
        topDomOk = false
      }
    }

    if (smokeDir) {
      mkdirSync(smokeDir, { recursive: true })
      if (this.layerWindows.bottom && !this.layerWindows.bottom.isDestroyed()) {
        const img = await this.layerWindows.bottom.capturePage()
        writeFileSync(join(smokeDir, 'smoke-bottom.png'), img.toPNG())
      }
      if (this.layerWindows.top && !this.layerWindows.top.isDestroyed()) {
        const img = await this.layerWindows.top.capturePage()
        writeFileSync(join(smokeDir, 'smoke-top.png'), img.toPNG())
      }
    }

    const bottomPassed = b.ok && bottomDomOk
    const topPassed = t.ok && topDomOk
    return {
      bottom: b.report,
      top: t.report,
      bottomPassed,
      topPassed,
      passed: bottomPassed && topPassed
    }
  }

  public initScreenListeners(): void {
    if (this.screenListenersBound) return
    this.screenListenersBound = true
    this.scheduleMemoryTrim(4500)
    this.bgTrimInterval = setInterval(() => {
      if (!this.isQuitting && (!this.mainWindow || this.mainWindow.isDestroyed())) {
        this.scheduleMemoryTrim(100)
      }
    }, 5 * 60_000)
    const updateBounds = (): void => {
      const bounds = this.getVirtualWorkAreaBounds()
      for (const layer of ['bottom', 'top'] as const) {
        const win = this.layerWindows[layer]
        if (win && !win.isDestroyed()) {
          win.setBounds({
            x: bounds.x,
            y: bounds.y - DESKTOP_TOP_GUARD_PX,
            width: bounds.width,
            height: bounds.height + DESKTOP_TOP_GUARD_PX
          })
          stripFramelessWindowBorder(win)
        }
      }
    }
    screen.on('display-metrics-changed', updateBounds)
    screen.on('display-added', updateBounds)
    screen.on('display-removed', updateBounds)
  }

  private loadRoute(win: BrowserWindow, hashRoute: string): void {
    const devUrl = process.env['ELECTRON_RENDERER_URL']
    if (!app.isPackaged && devUrl) {
      win.loadURL(`${devUrl}#${hashRoute}`)
    } else {
      win.loadFile(join(__dirname, '../renderer/index.html'), {
        hash: hashRoute
      })
    }
  }

  /** 计算覆盖所有显示器工作区的虚拟联合矩形，承载透明画布图层 */
  private getVirtualWorkAreaBounds(): { x: number; y: number; width: number; height: number } {
    const displays = screen.getAllDisplays()
    if (displays.length === 0) {
      return screen.getPrimaryDisplay().workArea
    }
    let minX = Infinity
    let minY = Infinity
    let maxRight = -Infinity
    let maxBottom = -Infinity
    for (const d of displays) {
      const wa = d.workArea
      if (wa.x < minX) minX = wa.x
      if (wa.y < minY) minY = wa.y
      if (wa.x + wa.width > maxRight) maxRight = wa.x + wa.width
      if (wa.y + wa.height > maxBottom) maxBottom = wa.y + wa.height
    }
    return {
      x: minX,
      y: minY,
      width: Math.max(800, maxRight - minX),
      height: Math.max(600, maxBottom - minY)
    }
  }

  // ==================== 主管理中心窗口（关闭即彻底销毁释放内存） ====================

  public openOrFocusMainWindow(
    initialTab?: string,
    editTaskId?: string,
    createTaskTitle?: string
  ): BrowserWindow {
    this.cancelLayerInteractions()
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      if (!this.mainWindow.isVisible()) this.mainWindow.show()
      if (this.mainWindow.isMinimized()) this.mainWindow.restore()
      this.mainWindow.focus()
      if (initialTab || editTaskId || createTaskTitle !== undefined) {
        this.mainWindow.webContents.send('main:navigate', {
          tab:
            initialTab || (editTaskId || createTaskTitle !== undefined ? 'tasks' : undefined),
          editTaskId,
          createTaskTitle
        })
      }
      return this.mainWindow
    }

    const st = this.store.getState()
    const consoleStyle = resolveConsoleStyle(st.settings.consoleStyle, resolveActiveTheme(st))
    const primary = screen.getPrimaryDisplay().workArea
    const width = Math.min(1180, primary.width - 60)
    const height = Math.min(780, primary.height - 50)

    const win = new BrowserWindow({
      width,
      height,
      minWidth: 920,
      minHeight: 620,
      frame: false,
      transparent: false,
      backgroundColor: consoleStyle.bgHex,
      icon: this.getAppIconPath(),
      show: false,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        sandbox: false,
        contextIsolation: true,
        spellcheck: false,
        webgl: false,
        backgroundThrottling: false
      }
    })

    win.once('ready-to-show', () => {
      if (!win.isDestroyed()) {
        win.show()
        win.focus()
      }
    })

    win.on('close', (e) => {
      if (!this.isQuitting) {
        e.preventDefault()
        win.destroy()
        if (this.mainWindow === win) {
          this.mainWindow = null
        }
        this.scheduleMemoryTrim(1800)
      }
    })

    win.on('closed', () => {
      if (this.mainWindow === win) {
        this.mainWindow = null
      }
      this.scheduleMemoryTrim(1800)
    })

    const params = new URLSearchParams()
    const targetTab =
      initialTab || (editTaskId || createTaskTitle !== undefined ? 'tasks' : '')
    if (targetTab) params.set('tab', targetTab)
    if (editTaskId) params.set('editTaskId', editTaskId)
    if (createTaskTitle !== undefined) params.set('createTaskTitle', createTaskTitle)
    const qs = params.toString()
    const route = qs ? `/main?${qs}` : '/main'
    this.loadRoute(win, route)
    this.mainWindow = win
    return win
  }

  public minimizeMainWindow(): void {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.minimize()
    }
  }

  public toggleMaximizeMainWindow(): void {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return
    if (this.mainWindow.isMaximized()) {
      this.mainWindow.unmaximize()
    } else {
      this.mainWindow.maximize()
    }
  }

  public hideMainWindow(): void {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.destroy()
      this.mainWindow = null
      this.scheduleMemoryTrim(1800)
    }
  }

  // ==================== 双透明画布图层：桌面置底层(bottom) + 常驻置顶层(top) ====================

  private updateDesktopDoubleClickDetector(state: AppState): void {
    const shouldListen =
      !this.isQuitting &&
      !this.systemIdle &&
      !process.argv.includes('--smoke-test') &&
      Boolean(state.settings.doubleClickDesktopHide ?? true)

    if (shouldListen) {
      this.desktopDblClickDetector.start()
    } else {
      this.desktopDblClickDetector.stop()
    }
  }

  public syncAllWithState(state: AppState): void {
    const widgetSig = Object.values(state.widgets)
      .map(
        (w) =>
          `${w.id}:${w.enabled ? 1 : 0}:${w.alwaysOnTop ? 1 : 0}:${w.pinToBottom ? 1 : 0}:${w.clickThrough ? 1 : 0}:${w.lockPosition ? 1 : 0}:${w.hideInPresentation ? 1 : 0}`
      )
      .join(',')
    const quickHidden = Boolean(state.settings.desktopQuickHidden)
    const hideNativeIcons = Boolean(state.settings.hideNativeDesktopIcons)
    const dblHideEnabled = Boolean(state.settings.doubleClickDesktopHide ?? true)
    const syncKey = `${state.settings.presentationMode ? 1 : 0}|${quickHidden ? 1 : 0}|${hideNativeIcons ? 1 : 0}|${dblHideEnabled ? 1 : 0}|${state.alerts.length}:${state.alerts[0]?.id || ''}|${state.capsule.enabled ? 1 : 0}:${state.capsule.dockMode}:${state.capsule.alwaysOnTop ? 1 : 0}:${state.capsule.hideInPresentation ? 1 : 0}|${widgetSig}`
    if (syncKey === this.lastSyncKey) {
      return
    }
    this.lastSyncKey = syncKey

    const visibleWidgets = quickHidden
      ? []
      : Object.values(state.widgets).filter(
          (cfg) => cfg.enabled && !(state.settings.presentationMode && cfg.hideInPresentation)
        )
    const bottomWidgets = visibleWidgets.filter((w) => !w.alwaysOnTop)
    const topWidgets = visibleWidgets.filter((w) => Boolean(w.alwaysOnTop))

    const capsuleVisible =
      !quickHidden &&
      state.capsule.enabled &&
      !(state.settings.presentationMode && state.capsule.hideInPresentation)
    const bottomHasCapsule = capsuleVisible && !state.capsule.alwaysOnTop
    const topHasCapsule = capsuleVisible && state.capsule.alwaysOnTop

    this.syncLayerWindow('bottom', bottomWidgets, bottomHasCapsule, state.capsule)
    this.syncLayerWindow('top', topWidgets, topHasCapsule, state.capsule)

    if (!process.argv.includes('--smoke-test')) {
      setNativeDesktopIconsVisible(!(quickHidden || hideNativeIcons))
    }

    this.syncAlertPopupWindow(state)
    this.updateAltPollerState(state)
    this.updateDesktopDoubleClickDetector(state)
  }

  private syncLayerWindow(
    layer: CanvasLayer,
    widgets: WidgetWindowConfig[],
    includeCapsule: boolean,
    capsule: EdgeCapsuleConfig
  ): void {
    const activeCount = widgets.length + (includeCapsule ? 1 : 0)
    const existing = this.layerWindows[layer]

    if (activeCount === 0) {
      if (existing) {
        this.layerAllowClose[layer] = true
        if (!existing.isDestroyed()) {
          existing.destroy()
        }
        this.layerWindows[layer] = null
        this.layerInteractive[layer] = true
        this.layerHasClickThrough[layer] = false
        this.layerRendererShapeSet[layer] = false
        this.pendingLayerFocus[layer] = false
        if (layer === 'bottom') {
          this.lastBottomPinned = null
          this.updateBottomZOrderWatchdog()
        }
      }
      return
    }

    const anyClickThrough = widgets.some((w) => w.clickThrough && !this.altTempUnlockActive)
    this.layerHasClickThrough[layer] = anyClickThrough

    if (!existing || existing.isDestroyed()) {
      const bounds = this.getVirtualWorkAreaBounds()
      const win = new BrowserWindow({
        x: bounds.x,
        y: bounds.y - DESKTOP_TOP_GUARD_PX,
        width: bounds.width,
        height: bounds.height + DESKTOP_TOP_GUARD_PX,
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        roundedCorners: false,
        thickFrame: false,
        hasShadow: false,
        skipTaskbar: true,
        alwaysOnTop: layer === 'top',
        title: '',
        show: false,
        webPreferences: {
          preload: join(__dirname, '../preload/index.js'),
          sandbox: false,
          contextIsolation: true,
          spellcheck: false,
          webgl: false,
          backgroundThrottling: false
        }
      })

      this.prepareCleanTransparentWindow(win)
      this.layerRendererShapeSet[layer] = false
      this.layerAllowClose[layer] = false
      win.setShape(computeLayerInitialShapes(widgets, includeCapsule, capsule, bounds))
      if (layer === 'top') {
        win.setAlwaysOnTop(true, 'normal')
      }
      win.on('will-resize', (e) => e.preventDefault())

      // 彻底拦截来自系统/Alt+F4/任务栏误触发的 WM_CLOSE，避免胶囊与桌面组件被误叉掉
      win.on('close', (e) => {
        if (!this.isQuitting && !this.layerAllowClose[layer]) {
          e.preventDefault()
          this.prepareCleanTransparentWindow(win)
        }
      })

      win.on('show', () => {
        if (!win.isDestroyed()) {
          this.prepareCleanTransparentWindow(win)
        }
      })

      this.layerWindows[layer] = win
      this.layerInteractive[layer] = !anyClickThrough
      if (layer === 'bottom') {
        this.lastBottomPinned = null
      }

      win.once('ready-to-show', () => {
        if (win.isDestroyed()) return
        this.prepareCleanTransparentWindow(win)
        const latestWidgets = Object.values(this.store.getState().widgets).filter(
          (w) =>
            w.enabled &&
            !(this.store.getState().settings.presentationMode && w.hideInPresentation) &&
            (layer === 'top' ? Boolean(w.alwaysOnTop) : !w.alwaysOnTop)
        )
        if (!this.layerRendererShapeSet[layer]) {
          const contentH = Math.max(400, win.getContentBounds().height - DESKTOP_TOP_GUARD_PX)
          win.setShape(
            computeLayerInitialShapes(
              latestWidgets,
              includeCapsule,
              this.store.getState().capsule,
              bounds,
              contentH
            )
          )
        }
        if (layer === 'top') {
          win.setAlwaysOnTop(true, 'normal')
        }
        win.showInactive()
        this.prepareCleanTransparentWindow(win)
        if (this.layerHasClickThrough[layer]) {
          win.setIgnoreMouseEvents(true, { forward: true })
          this.layerInteractive[layer] = false
        } else {
          win.setIgnoreMouseEvents(false)
          this.layerInteractive[layer] = true
        }
        if (layer === 'bottom') {
          this.applyBottomPinIfNeeded(win, latestWidgets.some((w) => w.pinToBottom))
        }
        if (this.pendingLayerFocus[layer]) {
          this.pendingLayerFocus[layer] = false
          win.focus()
        }
      })

      if (layer === 'bottom') {
        win.on('minimize', () => {
          if (this.lastBottomPinned && !win.isDestroyed()) {
            win.restore()
            setImmediate(() => {
              if (!win.isDestroyed()) {
                this.prepareCleanTransparentWindow(win)
                applyWindowBottomPin(win, true, this.layerWindows.top)
              }
            })
          }
        })
        win.on('focus', () => {
          if (!win.isDestroyed()) {
            this.prepareCleanTransparentWindow(win)
            if (this.lastBottomPinned) {
              setImmediate(() => {
                if (!win.isDestroyed()) sinkWindowToBottom(win, this.layerWindows.top)
              })
            }
          }
        })
        win.on('blur', () => {
          if (this.lastBottomPinned && !win.isDestroyed()) {
            sinkWindowToBottom(win, this.layerWindows.top)
          }
        })
      } else {
        win.on('minimize', () => {
          if (!this.isQuitting && !win.isDestroyed()) {
            win.restore()
            setImmediate(() => {
              if (!win.isDestroyed()) {
                this.prepareCleanTransparentWindow(win)
                win.setAlwaysOnTop(true, 'normal')
              }
            })
          }
        })
        win.on('focus', () => {
          if (!win.isDestroyed()) {
            this.prepareCleanTransparentWindow(win)
          }
        })
      }

      win.on('closed', () => {
        if (this.layerWindows[layer] === win) {
          this.layerWindows[layer] = null
          this.layerInteractive[layer] = true
          this.layerHasClickThrough[layer] = false
          this.layerRendererShapeSet[layer] = false
          this.layerAllowClose[layer] = false
          this.pendingLayerFocus[layer] = false
          this.lastSyncKey = ''
          if (layer === 'bottom') {
            this.lastBottomPinned = null
            this.updateBottomZOrderWatchdog()
          }
        }
      })

      this.loadRoute(win, `/desktop?layer=${layer}`)
      return
    }

    if (!anyClickThrough && !this.layerInteractive[layer]) {
      this.setLayerInteractive(layer, true)
    }

    if (layer === 'bottom') {
      this.applyBottomPinIfNeeded(existing, widgets.some((w) => w.pinToBottom))
    }

    if (!existing.isVisible()) {
      existing.showInactive()
      this.prepareCleanTransparentWindow(existing)
    }
  }

  private applyBottomPinIfNeeded(win: BrowserWindow, anyPinned: boolean): void {
    if (this.lastBottomPinned === anyPinned) return
    this.lastBottomPinned = anyPinned
    applyWindowBottomPin(win, anyPinned, this.layerWindows.top)
    this.updateBottomZOrderWatchdog()
  }

  public setLayerInteractive(layer: CanvasLayer, interactive: boolean): void {
    const win = this.layerWindows[layer]
    if (!win || win.isDestroyed()) return
    const effective = !this.layerHasClickThrough[layer] ? true : interactive
    if (this.layerInteractive[layer] === effective) return
    this.layerInteractive[layer] = effective
    if (effective) {
      win.setIgnoreMouseEvents(false)
    } else {
      win.setIgnoreMouseEvents(true, { forward: true })
    }
  }

  public setLayerShape(layer: CanvasLayer, rects: WindowShapeRect[]): void {
    const win = this.layerWindows[layer]
    if (!win || win.isDestroyed()) return
    this.layerRendererShapeSet[layer] = true
    const sanitized: Rectangle[] = rects
      .map((r) => ({
        x: Math.max(0, Math.round(r.x)),
        y: Math.max(DESKTOP_TOP_GUARD_PX, Math.round(r.y)),
        width: Math.max(1, Math.round(r.width)),
        height: Math.max(1, Math.round(r.height))
      }))
      .filter((r) => r.width >= 1 && r.height >= 1)

    win.setShape(
      sanitized.length > 0 ? sanitized : [{ x: 0, y: DESKTOP_TOP_GUARD_PX, width: 1, height: 1 }]
    )
  }

  public focusLayerWindow(layer: CanvasLayer): void {
    const win = this.layerWindows[layer]
    if (!win || win.isDestroyed()) {
      this.pendingLayerFocus[layer] = true
      return
    }
    this.pendingLayerFocus[layer] = false
    if (!win.isFocused()) {
      win.focus()
    }
  }

  // ==================== Alt 按住临时解除穿透/锁定轮询器 ====================

  private updateAltPollerState(state: AppState): void {
    const needsAltPoller = Object.values(state.widgets).some(
      (w) =>
        w.enabled &&
        !(state.settings.presentationMode && w.hideInPresentation) &&
        (w.clickThrough || w.lockPosition)
    )

    if (!this.systemIdle && needsAltPoller && !this.altPollTimer) {
      this.altPollTimer = setInterval(() => {
        const pressed = isAltKeyPressed()
        if (pressed !== this.altTempUnlockActive) {
          this.altTempUnlockActive = pressed
          const st = this.store.getState()
          for (const layer of ['bottom', 'top'] as const) {
            const hasCt = Object.values(st.widgets).some(
              (w) =>
                w.enabled &&
                !(st.settings.presentationMode && w.hideInPresentation) &&
                (layer === 'top' ? Boolean(w.alwaysOnTop) : !w.alwaysOnTop) &&
                w.clickThrough &&
                !pressed
            )
            this.layerHasClickThrough[layer] = hasCt
            if (!hasCt) {
              this.setLayerInteractive(layer, true)
            }
          }
          this.broadcastRuntimeStatus()
        }
      }, 140)
    } else if ((!needsAltPoller || this.systemIdle) && this.altPollTimer) {
      clearInterval(this.altPollTimer)
      this.altPollTimer = null
      if (this.altTempUnlockActive) {
        this.altTempUnlockActive = false
        this.broadcastRuntimeStatus()
      }
    }
  }

  private broadcastRuntimeStatus(): void {
    const status = this.getRuntimeStatus()
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send('runtime:updated', status)
      }
    }
  }

  // ==================== 置顶强提醒队列弹窗（关闭即销毁） ====================

  private syncAlertPopupWindow(state: AppState): void {
    const shouldShow = state.alerts.length > 0 && !state.settings.presentationMode

    if (!shouldShow) {
      if (this.alertWindow) {
        if (!this.alertWindow.isDestroyed()) {
          this.alertWindow.destroy()
        }
        this.alertWindow = null
      }
      return
    }

    if (this.alertWindow && !this.alertWindow.isDestroyed()) {
      this.positionAlertWindow(this.alertWindow)
      if (!this.alertWindow.isVisible()) {
        this.alertWindow.show()
      }
      this.alertWindow.setAlwaysOnTop(true, 'screen-saver')
      return
    }

    const win = new BrowserWindow({
      width: 428,
      height: 298 + ALERT_TOP_GUARD_PX,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      roundedCorners: false,
      thickFrame: false,
      hasShadow: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      title: '',
      show: false,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        sandbox: false,
        contextIsolation: true,
        spellcheck: false,
        webgl: false,
        backgroundThrottling: false
      }
    })

    this.prepareCleanTransparentWindow(win)
    win.setShape([{ x: 0, y: ALERT_TOP_GUARD_PX, width: 428, height: 298 }])
    win.on('will-resize', (e) => e.preventDefault())

    this.positionAlertWindow(win)
    win.setAlwaysOnTop(true, 'screen-saver')

    win.once('ready-to-show', () => {
      if (!win.isDestroyed() && this.store.getState().alerts.length > 0) {
        this.prepareCleanTransparentWindow(win)
        win.setShape([{ x: 0, y: ALERT_TOP_GUARD_PX, width: 428, height: 298 }])
        win.show()
        win.setAlwaysOnTop(true, 'screen-saver')
      }
    })

    win.on('closed', () => {
      if (this.alertWindow === win) {
        this.alertWindow = null
      }
    })

    this.loadRoute(win, '/popup/alert')
    this.alertWindow = win
  }

  private positionAlertWindow(win: BrowserWindow): void {
    const wa = screen.getPrimaryDisplay().workArea
    const x = Math.round(wa.x + wa.width - 444)
    const y = Math.round(wa.y + 24 - ALERT_TOP_GUARD_PX)
    win.setBounds({ x, y, width: 428, height: 298 + ALERT_TOP_GUARD_PX })
  }

  // ==================== Alt + Space 全局极速新建任务窗（失焦即销毁） ====================

  public toggleQuickAddWindow(prefillDate?: string): void {
    if (
      this.quickAddWindow &&
      !this.quickAddWindow.isDestroyed() &&
      this.quickAddWindow.isVisible() &&
      !prefillDate
    ) {
      this.quickAddWindow.destroy()
      this.quickAddWindow = null
      return
    }

    const wa = screen.getPrimaryDisplay().workArea
    const width = 568
    const contentH = 296
    const height = contentH + QUICKADD_TOP_GUARD_PX
    const x = Math.round(wa.x + (wa.width - width) / 2)
    const y = Math.round(wa.y + Math.max(80, wa.height * 0.18) - QUICKADD_TOP_GUARD_PX)

    if (this.quickAddWindow && !this.quickAddWindow.isDestroyed()) {
      this.quickAddWindow.setBounds({ x, y, width, height })
      this.quickAddWindow.setShape([{ x: 0, y: QUICKADD_TOP_GUARD_PX, width, height: contentH }])
      this.quickAddWindow.show()
      this.quickAddWindow.focus()
      this.quickAddWindow.setAlwaysOnTop(true, 'pop-up-menu')
      this.quickAddWindow.webContents.send('quickadd:opened', { prefillDate })
      return
    }

    const win = new BrowserWindow({
      x,
      y,
      width,
      height,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      roundedCorners: false,
      thickFrame: false,
      hasShadow: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      title: '',
      show: false,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        sandbox: false,
        contextIsolation: true,
        spellcheck: false,
        webgl: false,
        backgroundThrottling: false
      }
    })

    this.prepareCleanTransparentWindow(win)
    win.setShape([{ x: 0, y: QUICKADD_TOP_GUARD_PX, width, height: contentH }])
    win.on('will-resize', (e) => e.preventDefault())

    win.setAlwaysOnTop(true, 'pop-up-menu')

    win.once('ready-to-show', () => {
      if (!win.isDestroyed()) {
        this.prepareCleanTransparentWindow(win)
        win.setShape([{ x: 0, y: QUICKADD_TOP_GUARD_PX, width, height: contentH }])
        win.show()
        win.focus()
        win.webContents.send('quickadd:opened', { prefillDate })
      }
    })

    win.on('blur', () => {
      if (!win.isDestroyed()) {
        win.destroy()
      }
      if (this.quickAddWindow === win) {
        this.quickAddWindow = null
      }
    })

    win.on('closed', () => {
      if (this.quickAddWindow === win) {
        this.quickAddWindow = null
      }
    })

    const route = prefillDate
      ? `/popup/quick-add?date=${encodeURIComponent(prefillDate)}`
      : '/popup/quick-add'
    this.loadRoute(win, route)
    this.quickAddWindow = win
  }

  public hideQuickAddWindow(): void {
    if (this.quickAddWindow && !this.quickAddWindow.isDestroyed()) {
      this.quickAddWindow.destroy()
    }
    this.quickAddWindow = null
  }
}

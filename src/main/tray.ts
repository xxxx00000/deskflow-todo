import { app, globalShortcut, Menu, nativeImage, Tray } from 'electron'
import type { WidgetKind } from '@shared/types'
import type { StateStore } from './store'
import type { WindowManager } from './windowManager'

/** 生成 32x32 高清圆角渐变托盘图标（BGRA 像素缓冲，零外部资源路径依赖） */
function createTrayNativeImage(presentationActive: boolean) {
  const size = 32
  const buf = Buffer.alloc(size * size * 4)

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4
      // 圆角矩形裁剪 (半径 7)
      const cx = x < 7 ? 7 : x > 24 ? 24 : x
      const cy = y < 7 ? 7 : y > 24 ? 24 : y
      const dist = Math.hypot(x - cx, y - cy)

      if (dist > 7.2) {
        buf[idx] = 0
        buf[idx + 1] = 0
        buf[idx + 2] = 0
        buf[idx + 3] = 0
        continue
      }

      const t = (x + y) / (size * 2)
      let r = presentationActive ? Math.round(245 - t * 40) : Math.round(29 - t * 15)
      let g = presentationActive ? Math.round(158 - t * 40) : Math.round(78 + t * 104)
      let b = presentationActive ? Math.round(11 + t * 30) : Math.round(216 - t * 4)

      // 绘制白色对勾符号
      const inLeftStroke = x >= 8 && x <= 14 && y >= 15 && y <= 21 && Math.abs(y - (x + 7)) <= 1.7
      const inRightStroke =
        x >= 13 && x <= 24 && y >= 10 && y <= 21 && Math.abs(y - (34 - x)) <= 1.7

      if (inLeftStroke || inRightStroke) {
        r = 255
        g = 255
        b = 255
      }

      // Windows BGRA 排列
      buf[idx] = b
      buf[idx + 1] = g
      buf[idx + 2] = r
      buf[idx + 3] = dist > 6.3 ? Math.round((7.2 - dist) * 255) : 255
    }
  }

  return nativeImage.createFromBitmap(buf, { width: size, height: size })
}

const WIDGET_KIND_LABEL: Record<WidgetKind, string> = {
  clock: '极简数字大时钟组件',
  calendar: '日历组件（周历/月历）',
  quadrant: '四象限优先级组件',
  tasks: '任务与事项总览组件',
  sticky: '桌面便签组件',
  iconbox: '桌面图标收纳盒',
  countdown: '目标倒计时组件',
  worktime: '上班时间进度条组件',
  habit: '喝水与运动习惯组件',
  pomodoro: '专注番茄钟组件',
  sysmon: '硬件性能监控仪组件',
  launchpad: '桌面快捷启动坞组件',
  yearprogress: '四维光阴进度条组件',
  dailyfocus: '今日核心目标与心情卡'
}

function buildTrayMenuKey(state: ReturnType<StateStore['getState']>): string {
  const widgetKey = Object.values(state.widgets)
    .map(
      (w) =>
        `${w.id}:${w.enabled ? 1 : 0}:${w.clickThrough ? 1 : 0}:${w.lockPosition ? 1 : 0}:${w.pinToBottom ? 1 : 0}`
    )
    .join(',')
  const stickyKey = state.stickyNotes.map((n) => `${n.id}:${n.title}`).join(',')
  const boxKey = (state.iconBoxes || []).map((b) => `${b.id}:${b.title}`).join(',')
  const s = state.settings
  return `${s.presentationMode ? 1 : 0}|${s.desktopQuickHidden ? 1 : 0}|${s.doubleClickDesktopHide ? 1 : 0}|${s.hideNativeDesktopIcons ? 1 : 0}|${s.launchAtLogin ? 1 : 0}|${s.quickAddShortcut}|${s.newStickyShortcut}|${s.presentationShortcut}|${state.capsule.enabled ? 1 : 0}|${widgetKey}|${stickyKey}|${boxKey}`
}

export class TrayAndShortcutManager {
  private store: StateStore
  private winMgr: WindowManager
  private tray: Tray | null = null
  private normalIcon: Electron.NativeImage | null = null
  private presentationIcon: Electron.NativeImage | null = null
  private lastPresentationMode: boolean | null = null
  private lastMenuKey = ''
  private lastShortcutKey = ''
  private menuTimer: NodeJS.Timeout | null = null

  constructor(store: StateStore, winMgr: WindowManager) {
    this.store = store
    this.winMgr = winMgr
  }

  public init(): void {
    const state = this.store.getState()
    this.normalIcon = createTrayNativeImage(false)
    this.presentationIcon = createTrayNativeImage(true)
    this.lastPresentationMode = state.settings.presentationMode

    this.tray = new Tray(state.settings.presentationMode ? this.presentationIcon : this.normalIcon)
    this.tray.setToolTip('DeskFlow — 桌面待办与效率组件中心')

    this.tray.on('double-click', () => {
      this.winMgr.openOrFocusMainWindow()
    })

    this.lastMenuKey = buildTrayMenuKey(state)
    this.rebuildMenu()
    this.registerShortcuts()

    // 仅在相关状态真正发生变化时更新图标或防抖重建菜单，彻底消除主进程阻塞
    this.store.onChange((nextState) => {
      if (this.tray && nextState.settings.presentationMode !== this.lastPresentationMode) {
        this.lastPresentationMode = nextState.settings.presentationMode
        this.tray.setImage(
          nextState.settings.presentationMode
            ? this.presentationIcon || createTrayNativeImage(true)
            : this.normalIcon || createTrayNativeImage(false)
        )
      }

      const nextMenuKey = buildTrayMenuKey(nextState)
      if (nextMenuKey !== this.lastMenuKey) {
        this.lastMenuKey = nextMenuKey
        if (this.menuTimer) clearTimeout(this.menuTimer)
        this.menuTimer = setTimeout(() => {
          this.menuTimer = null
          this.rebuildMenu()
        }, 180)
      }

      this.registerShortcuts()
    })
  }

  private registerShortcuts(): void {
    const {
      quickAddShortcut,
      newStickyShortcut,
      presentationShortcut,
      toggleClickThroughShortcut
    } = this.store.getState().settings
    const nextKey = `${quickAddShortcut}|${newStickyShortcut}|${presentationShortcut}|${toggleClickThroughShortcut}`
    if (nextKey === this.lastShortcutKey) return
    this.lastShortcutKey = nextKey

    globalShortcut.unregisterAll()

    const safeRegister = (accel: string, fn: () => void): void => {
      if (!accel) return
      try {
        globalShortcut.register(accel, fn)
      } catch (err) {
        console.warn(`[Shortcut] Failed to register ${accel}:`, err)
      }
    }

    safeRegister(quickAddShortcut, () => {
      this.winMgr.toggleQuickAddWindow()
    })

    safeRegister(newStickyShortcut, () => {
      this.store.createStickyNote()
    })

    safeRegister(presentationShortcut, () => {
      const cur = this.store.getState().settings.presentationMode
      this.store.updateSettings({ presentationMode: !cur })
    })

    safeRegister(toggleClickThroughShortcut, () => {
      const widgets = Object.values(this.store.getState().widgets)
      const allPassthrough = widgets.length > 0 && widgets.every((w) => w.clickThrough)
      this.store.batchUpdateAllWidgets({ clickThrough: !allPassthrough })
    })
  }

  private rebuildMenu(): void {
    if (!this.tray) return
    const state = this.store.getState()
    const widgetList = Object.values(state.widgets)

    const allClickThrough = widgetList.length > 0 && widgetList.every((w) => w.clickThrough)
    const allLocked = widgetList.length > 0 && widgetList.every((w) => w.lockPosition)
    const allPinned = widgetList.length > 0 && widgetList.every((w) => w.pinToBottom)

    const widgetSubmenu: Electron.MenuItemConstructorOptions[] = widgetList.map((w) => {
      let label = WIDGET_KIND_LABEL[w.kind]
      if (w.kind === 'sticky' && w.noteId) {
        const note = state.stickyNotes.find((n) => n.id === w.noteId)
        label = `便签：${note?.title || '未命名'}`
      } else if (w.kind === 'iconbox' && w.boxId) {
        const box = (state.iconBoxes || []).find((b) => b.id === w.boxId)
        label = `收纳盒：${box?.title || '未命名'}`
      }
      return {
        label,
        type: 'checkbox',
        checked: w.enabled,
        click: () => {
          this.store.updateWidgetConfig(w.id, { enabled: !w.enabled })
        }
      }
    })

    widgetSubmenu.push(
      { type: 'separator' },
      {
        label: '+ 新建一张桌面便签',
        click: () => {
          this.store.createStickyNote()
        }
      },
      {
        label: '+ 新建桌面图标收纳盒',
        click: () => {
          this.store.createIconBox()
        }
      },
      {
        label: '一键显示全部桌面组件',
        click: () => {
          this.store.batchUpdateAllWidgets({ enabled: true })
        }
      },
      {
        label: '一键隐藏全部桌面组件',
        click: () => {
          this.store.batchUpdateAllWidgets({ enabled: false })
        }
      }
    )

    const menu = Menu.buildFromTemplate([
      ...(state.settings.desktopQuickHidden
        ? [
            {
              label: '✦ 恢复显示桌面组件与图标（当前已双击隐藏）',
              click: () => this.store.toggleDesktopQuickHide()
            },
            { type: 'separator' as const }
          ]
        : []),
      {
        label: '打开 DeskFlow 主管理中心',
        click: () => this.winMgr.openOrFocusMainWindow()
      },
      {
        label: `极速新建任务 (${state.settings.quickAddShortcut})`,
        click: () => this.winMgr.toggleQuickAddWindow()
      },
      {
        label: `极速新建桌面便签 (${state.settings.newStickyShortcut})`,
        click: () => this.store.createStickyNote()
      },
      {
        label: '靠边置顶快捷小胶囊',
        type: 'checkbox',
        checked: state.capsule.enabled,
        click: () => {
          this.store.updateCapsuleConfig({ enabled: !state.capsule.enabled })
        }
      },
      { type: 'separator' },
      {
        label: '双击桌面空白处隐藏/恢复组件与图标',
        type: 'checkbox',
        checked: Boolean(state.settings.doubleClickDesktopHide ?? true),
        click: () => {
          const cur = Boolean(this.store.getState().settings.doubleClickDesktopHide ?? true)
          this.store.updateSettings({ doubleClickDesktopHide: !cur })
        }
      },
      {
        label: '隐藏系统原生桌面图标（保留收纳盒）',
        type: 'checkbox',
        checked: Boolean(state.settings.hideNativeDesktopIcons),
        click: () => {
          const cur = Boolean(this.store.getState().settings.hideNativeDesktopIcons)
          this.store.updateSettings({ hideNativeDesktopIcons: !cur })
        }
      },
      {
        label: `投屏演示防社死模式 (${state.settings.presentationShortcut})`,
        type: 'checkbox',
        checked: state.settings.presentationMode,
        click: () => {
          this.store.updateSettings({ presentationMode: !state.settings.presentationMode })
        }
      },
      { type: 'separator' },
      {
        label: '全局开启鼠标穿透（按住 Alt 键临时点击）',
        type: 'checkbox',
        checked: allClickThrough,
        click: () => {
          this.store.batchUpdateAllWidgets({ clickThrough: !allClickThrough })
        }
      },
      {
        label: '全局锁定组件位置与大小',
        type: 'checkbox',
        checked: allLocked,
        click: () => {
          this.store.batchUpdateAllWidgets({ lockPosition: !allLocked })
        }
      },
      {
        label: '全局桌面置底（防遮挡与防 Win+D）',
        type: 'checkbox',
        checked: allPinned,
        click: () => {
          this.store.batchUpdateAllWidgets({ pinToBottom: !allPinned })
        }
      },
      {
        label: '桌面小组件显隐管理',
        submenu: widgetSubmenu
      },
      { type: 'separator' },
      {
        label: '开机自动启动',
        type: 'checkbox',
        checked: state.settings.launchAtLogin,
        click: () => {
          const next = !state.settings.launchAtLogin
          this.store.updateSettings({ launchAtLogin: next })
          if (app.isPackaged) {
            app.setLoginItemSettings({ openAtLogin: next })
          }
        }
      },
      { type: 'separator' },
      {
        label: '退出 DeskFlow',
        click: () => {
          this.winMgr.setQuitting(true)
          this.store.flushSync()
          app.quit()
        }
      }
    ])

    this.tray.setContextMenu(menu)
  }

  public dispose(): void {
    if (this.menuTimer) {
      clearTimeout(this.menuTimer)
      this.menuTimer = null
    }
    globalShortcut.unregisterAll()
    if (this.tray) {
      this.tray.destroy()
      this.tray = null
    }
  }
}

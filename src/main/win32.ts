import type { BrowserWindow } from 'electron'
import koffi from 'koffi'

const HWND_TOP = 0
const HWND_TOPMOST = -1
const HWND_NOTOPMOST = -2
const HWND_BOTTOM = 1
const SWP_NOSIZE = 0x0001
const SWP_NOMOVE = 0x0002
const SWP_NOZORDER = 0x0004
const SWP_NOACTIVATE = 0x0010
const SWP_FRAMECHANGED = 0x0020
const SW_HIDE = 0
const SW_SHOWNOACTIVATE = 4
const GW_HWNDNEXT = 2
const GW_HWNDPREV = 3
const GA_ROOT = 2
const GWLP_HWNDPARENT = -8
const GWL_STYLE = -16
const GWL_EXSTYLE = -20
const WS_POPUP = 0x80000000n
const WS_EX_TOPMOST = 0x00000008n
const WS_EX_TRANSPARENT = 0x00000020n
const WS_EX_TOOLWINDOW = 0x00000080n
const WS_EX_APPWINDOW = 0x00040000n
const STRIP_FRAME_MASK = 0x00cf0000n // WS_CAPTION | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX | WS_SYSMENU
const DWMWA_DISALLOW_PEEK = 11
const DWMWA_EXCLUDED_FROM_PEEK = 12
const DWMWA_WINDOW_CORNER_PREFERENCE = 33
const DWMWCP_DONOTROUND = 1
const DWMWA_BORDER_COLOR = 34
const DWMWA_COLOR_NONE = 0xfffffffe
const VK_LBUTTON = 0x01
const VK_MENU = 0x12 // Alt 键
const LVM_GETSELECTEDCOUNT = 0x1032
const SMTO_ABORTIFHUNG = 0x0002
const SM_CXDOUBLECLK = 36
const SM_CYDOUBLECLK = 37

interface PointStruct {
  x: number
  y: number
}

interface RectStruct {
  left: number
  top: number
  right: number
  bottom: number
}

interface SystemPowerStatusStruct {
  ACLineStatus: number
  BatteryFlag: number
  BatteryLifePercent: number
  SystemStatusFlag: number
  BatteryLifeTime: number
  BatteryFullLifeTime: number
}

interface Win32Api {
  SetWindowPos: (
    hWnd: bigint,
    hWndInsertAfter: number | bigint,
    X: number,
    Y: number,
    cx: number,
    cy: number,
    uFlags: number
  ) => boolean
  FindWindowW: (lpClassName: string | null, lpWindowName: string | null) => bigint
  FindWindowExW: (
    hWndParent: bigint,
    hWndChildAfter: bigint,
    lpszClass: string | null,
    lpszWindow: string | null
  ) => bigint
  GetWindow: (hWnd: bigint, uCmd: number) => bigint | number
  GetAncestor: (hwnd: bigint, gaFlags: number) => bigint | number
  GetWindowLongPtrW: (hWnd: bigint, nIndex: number) => bigint | number
  SetWindowLongPtrW: (hWnd: bigint, nIndex: number, dwNewLong: bigint) => bigint
  GetAsyncKeyState: (vKey: number) => number
  GetWindowRect: (hWnd: bigint, lpRect: RectStruct) => boolean
  GetClientRect: (hWnd: bigint, lpRect: RectStruct) => boolean
  SetWindowTextW: (hWnd: bigint, lpString: string) => boolean
  GetWindowTextLengthW: (hWnd: bigint) => number
  GetWindowRgnBox: (hWnd: bigint, lprc: RectStruct) => number
  ShowWindow: (hWnd: bigint, nCmdShow: number) => boolean
  IsWindowVisible: (hWnd: bigint) => boolean
  GetCursorPos: (lpPoint: PointStruct) => boolean
  WindowFromPoint: (pt: PointStruct) => bigint | number
  GetClassNameW: (hWnd: bigint, lpClassName: Uint16Array, nMaxCount: number) => number
  GetDoubleClickTime: () => number
  GetSystemMetrics: (nIndex: number) => number
  SendMessageTimeoutW: (
    hWnd: bigint,
    Msg: number,
    wParam: number | bigint,
    lParam: number | bigint,
    fuFlags: number,
    uTimeout: number,
    lpdwResult: BigUint64Array
  ) => bigint | number
  DwmSetWindowAttribute?: (
    hwnd: bigint,
    dwAttribute: number,
    pvAttribute: number[],
    cbAttribute: number
  ) => number
  GetSystemPowerStatus?: (lpSystemPowerStatus: SystemPowerStatusStruct) => boolean
  OpenProcess?: (dwDesiredAccess: number, bInheritHandle: boolean, dwProcessId: number) => bigint | number
  SetProcessWorkingSetSize?: (
    hProcess: bigint,
    dwMinimumWorkingSetSize: number,
    dwMaximumWorkingSetSize: number
  ) => boolean
  CloseHandle?: (hObject: bigint) => boolean
}

let api: Win32Api | null = null

function getApi(): Win32Api | null {
  if (process.platform !== 'win32') return null
  if (api) return api
  try {
    const user32 = koffi.load('user32.dll')
    koffi.struct('RECT', {
      left: 'int',
      top: 'int',
      right: 'int',
      bottom: 'int'
    })
    koffi.struct('POINT', {
      x: 'int',
      y: 'int'
    })
    const is64 = process.arch === 'x64' || process.arch === 'arm64'

    let dwmAttrFn: Win32Api['DwmSetWindowAttribute'] | undefined
    try {
      const dwmapi = koffi.load('dwmapi.dll')
      dwmAttrFn = dwmapi.func(
        'int __stdcall DwmSetWindowAttribute(uintptr hwnd, uint dwAttribute, uint *pvAttribute, uint cbAttribute)'
      )
    } catch {
      dwmAttrFn = undefined
    }

    let powerFn: Win32Api['GetSystemPowerStatus'] | undefined
    let openProcessFn: Win32Api['OpenProcess'] | undefined
    let setWorkingSetFn: Win32Api['SetProcessWorkingSetSize'] | undefined
    let closeHandleFn: Win32Api['CloseHandle'] | undefined
    try {
      const kernel32 = koffi.load('kernel32.dll')
      koffi.struct('SYSTEM_POWER_STATUS', {
        ACLineStatus: 'uint8',
        BatteryFlag: 'uint8',
        BatteryLifePercent: 'uint8',
        SystemStatusFlag: 'uint8',
        BatteryLifeTime: 'uint',
        BatteryFullLifeTime: 'uint'
      })
      powerFn = kernel32.func(
        'bool __stdcall GetSystemPowerStatus(_Out_ SYSTEM_POWER_STATUS *lpSystemPowerStatus)'
      )
      openProcessFn = kernel32.func(
        'uintptr __stdcall OpenProcess(uint dwDesiredAccess, bool bInheritHandle, uint dwProcessId)'
      )
      setWorkingSetFn = kernel32.func(
        'bool __stdcall SetProcessWorkingSetSize(uintptr hProcess, intptr dwMinimumWorkingSetSize, intptr dwMaximumWorkingSetSize)'
      )
      closeHandleFn = kernel32.func('bool __stdcall CloseHandle(uintptr hObject)')
    } catch {
      powerFn = undefined
    }

    api = {
      SetWindowPos: user32.func(
        'bool __stdcall SetWindowPos(uintptr hWnd, intptr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags)'
      ),
      FindWindowW: user32.func(
        'uintptr __stdcall FindWindowW(str16 lpClassName, str16 lpWindowName)'
      ),
      FindWindowExW: user32.func(
        'uintptr __stdcall FindWindowExW(uintptr hWndParent, uintptr hWndChildAfter, str16 lpszClass, str16 lpszWindow)'
      ),
      GetWindow: user32.func('uintptr __stdcall GetWindow(uintptr hWnd, uint uCmd)'),
      GetAncestor: user32.func('uintptr __stdcall GetAncestor(uintptr hwnd, uint gaFlags)'),
      GetWindowLongPtrW: user32.func(
        is64
          ? 'uintptr __stdcall GetWindowLongPtrW(uintptr hWnd, int nIndex)'
          : 'uintptr __stdcall GetWindowLongW(uintptr hWnd, int nIndex)'
      ),
      SetWindowLongPtrW: user32.func(
        is64
          ? 'uintptr __stdcall SetWindowLongPtrW(uintptr hWnd, int nIndex, uintptr dwNewLong)'
          : 'uintptr __stdcall SetWindowLongW(uintptr hWnd, int nIndex, uintptr dwNewLong)'
      ),
      GetAsyncKeyState: user32.func('short __stdcall GetAsyncKeyState(int vKey)'),
      GetWindowRect: user32.func('bool __stdcall GetWindowRect(uintptr hWnd, _Out_ RECT *lpRect)'),
      GetClientRect: user32.func('bool __stdcall GetClientRect(uintptr hWnd, _Out_ RECT *lpRect)'),
      SetWindowTextW: user32.func('bool __stdcall SetWindowTextW(uintptr hWnd, str16 lpString)'),
      GetWindowTextLengthW: user32.func('int __stdcall GetWindowTextLengthW(uintptr hWnd)'),
      GetWindowRgnBox: user32.func('int __stdcall GetWindowRgnBox(uintptr hWnd, _Out_ RECT *lprc)'),
      ShowWindow: user32.func('bool __stdcall ShowWindow(uintptr hWnd, int nCmdShow)'),
      IsWindowVisible: user32.func('bool __stdcall IsWindowVisible(uintptr hWnd)'),
      GetCursorPos: user32.func('bool __stdcall GetCursorPos(_Out_ POINT *lpPoint)'),
      WindowFromPoint: user32.func('uintptr __stdcall WindowFromPoint(POINT Point)'),
      GetClassNameW: user32.func(
        'int __stdcall GetClassNameW(uintptr hWnd, _Out_ uint16 *lpClassName, int nMaxCount)'
      ),
      GetDoubleClickTime: user32.func('uint __stdcall GetDoubleClickTime()'),
      GetSystemMetrics: user32.func('int __stdcall GetSystemMetrics(int nIndex)'),
      SendMessageTimeoutW: user32.func(
        'intptr __stdcall SendMessageTimeoutW(uintptr hWnd, uint Msg, uintptr wParam, intptr lParam, uint fuFlags, uint uTimeout, _Out_ uintptr *lpdwResult)'
      ),
      DwmSetWindowAttribute: dwmAttrFn,
      GetSystemPowerStatus: powerFn,
      OpenProcess: openProcessFn,
      SetProcessWorkingSetSize: setWorkingSetFn,
      CloseHandle: closeHandleFn
    }
    return api
  } catch (err) {
    console.error('[Win32] Failed to bind user32.dll via koffi:', err)
    return null
  }
}

function getHwndBigInt(win: BrowserWindow): bigint | null {
  if (win.isDestroyed()) return null
  try {
    const buf = win.getNativeWindowHandle()
    if (buf.length >= 8) {
      return buf.readBigUInt64LE(0)
    }
    if (buf.length >= 4) {
      return BigInt(buf.readUInt32LE(0))
    }
    return null
  } catch {
    return null
  }
}

/** 剥离 Win11 DWM 标题栏/白边、强制 WS_EX_TOOLWINDOW 禁止上任务栏，并豁免 Win+D / Aero Peek 隐藏 */
export function stripFramelessWindowBorder(win: BrowserWindow): void {
  const w32 = getApi()
  const hwnd = getHwndBigInt(win)
  if (!w32 || !hwnd) return

  try {
    w32.SetWindowTextW(hwnd, '')

    const curStyle = BigInt(w32.GetWindowLongPtrW(hwnd, GWL_STYLE))
    const cleanStyle = (curStyle & ~STRIP_FRAME_MASK) | WS_POPUP
    let changed = false
    if (cleanStyle !== curStyle) {
      w32.SetWindowLongPtrW(hwnd, GWL_STYLE, cleanStyle)
      changed = true
    }

    const curExStyle = BigInt(w32.GetWindowLongPtrW(hwnd, GWL_EXSTYLE))
    const cleanExStyle = (curExStyle | WS_EX_TOOLWINDOW) & ~WS_EX_APPWINDOW
    if (cleanExStyle !== curExStyle) {
      w32.SetWindowLongPtrW(hwnd, GWL_EXSTYLE, cleanExStyle)
      changed = true
    }

    if (changed) {
      w32.SetWindowPos(
        hwnd,
        0,
        0,
        0,
        0,
        0,
        SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED
      )
    }

    if (w32.DwmSetWindowAttribute) {
      w32.DwmSetWindowAttribute(hwnd, DWMWA_BORDER_COLOR, [DWMWA_COLOR_NONE], 4)
      w32.DwmSetWindowAttribute(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, [DWMWCP_DONOTROUND], 4)
      w32.DwmSetWindowAttribute(hwnd, DWMWA_EXCLUDED_FROM_PEEK, [1], 4)
      w32.DwmSetWindowAttribute(hwnd, DWMWA_DISALLOW_PEEK, [1], 4)
    }
  } catch (err) {
    console.error('[Win32] stripFramelessWindowBorder error:', err)
  }
}

/** 查找桌面壁纸/图标顶层宿主窗口（Progman 或包含 SHELLDLL_DefView 的顶层 WorkerW，非子窗口） */
function findDesktopHostHwnd(w32: Win32Api): bigint {
  try {
    const progman = BigInt(w32.FindWindowW('Progman', null) || 0)
    if (progman !== 0n) {
      const defView = BigInt(w32.FindWindowExW(progman, 0n, 'SHELLDLL_DefView', null) || 0)
      if (defView !== 0n) {
        return BigInt(w32.GetAncestor(defView, GA_ROOT) || 0) || progman
      }
    }
    let workerW = 0n
    for (let i = 0; i < 48; i++) {
      workerW = BigInt(w32.FindWindowExW(0n, workerW, 'WorkerW', null) || 0)
      if (workerW === 0n) break
      const defView = BigInt(w32.FindWindowExW(workerW, 0n, 'SHELLDLL_DefView', null) || 0)
      if (defView !== 0n) {
        return BigInt(w32.GetAncestor(defView, GA_ROOT) || 0) || workerW
      }
    }
    return progman
  } catch {
    return 0n
  }
}

function isWindowAbove(w32: Win32Api, upper: bigint, lower: bigint): boolean {
  let cur = upper
  for (let i = 0; i < 512 && cur !== 0n; i++) {
    cur = BigInt(w32.GetWindow(cur, GW_HWNDNEXT) || 0)
    if (cur === lower) return true
  }
  return false
}

/**
 * 动态守护「桌面置底」Z-Order：
 * - 常态下置于桌面顶层宿主正上方、所有普通软件正下方
 * - 按下 Win+D（桌面宿主升至 HWND_TOPMOST）时同步短暂上浮于桌面之上，切回普通软件立即退回底层
 */
export function syncDesktopBottomZOrder(
  win: BrowserWindow,
  topOverlayWin?: BrowserWindow | null
): void {
  const w32 = getApi()
  const hwnd = getHwndBigInt(win)
  if (!w32 || !hwnd) return

  try {
    stripFramelessWindowBorder(win)
    const desktopHost = findDesktopHostHwnd(w32)
    if (desktopHost === 0n) {
      w32.SetWindowPos(hwnd, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)
      return
    }

    const curOwner = BigInt(w32.GetWindowLongPtrW(hwnd, GWLP_HWNDPARENT) || 0)
    if (curOwner !== desktopHost) {
      w32.SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, desktopHost)
    }

    const hostEx = BigInt(w32.GetWindowLongPtrW(desktopHost, GWL_EXSTYLE))
    const bottomEx = BigInt(w32.GetWindowLongPtrW(hwnd, GWL_EXSTYLE))
    const hostIsTopmost = (hostEx & WS_EX_TOPMOST) !== 0n
    const bottomIsTopmost = (bottomEx & WS_EX_TOPMOST) !== 0n

    if (hostIsTopmost) {
      // Win+D 显示桌面激活：桌面自身位于 TOPMOST，底层组件跟进置于 desktopHost 上方，top 置顶层保持最前
      if (!bottomIsTopmost || !isWindowAbove(w32, hwnd, desktopHost)) {
        w32.SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)
        if (topOverlayWin && !topOverlayWin.isDestroyed()) {
          const topHwnd = getHwndBigInt(topOverlayWin)
          if (topHwnd) {
            w32.SetWindowPos(
              topHwnd,
              HWND_TOPMOST,
              0,
              0,
              0,
              0,
              SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE
            )
          }
        }
      }
      return
    }

    if (bottomIsTopmost) {
      w32.SetWindowPos(hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)
    }

    const prev = BigInt(w32.GetWindow(desktopHost, GW_HWNDPREV) || 0)
    if (prev === hwnd) return
    if (prev === 0n) {
      w32.SetWindowPos(hwnd, HWND_TOP, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)
    } else {
      w32.SetWindowPos(hwnd, prev, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)
    }
  } catch (err) {
    console.error('[Win32] syncDesktopBottomZOrder error:', err)
  }
}

/**
 * 设置或取消桌面组件窗口「桌面置底」
 */
export function applyWindowBottomPin(
  win: BrowserWindow,
  pinToBottom: boolean,
  topOverlayWin?: BrowserWindow | null
): void {
  const w32 = getApi()
  const hwnd = getHwndBigInt(win)
  if (!w32 || !hwnd) return

  try {
    if (pinToBottom) {
      syncDesktopBottomZOrder(win, topOverlayWin)
    } else {
      w32.SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, 0n)
      w32.SetWindowPos(
        hwnd,
        HWND_NOTOPMOST,
        0,
        0,
        0,
        0,
        SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE
      )
      stripFramelessWindowBorder(win)
    }
  } catch (err) {
    console.error('[Win32] applyWindowBottomPin error:', err)
  }
}

/** 仅刷新窗口沉底 Z-Order，不丢弃 Win+D 保护 */
export function sinkWindowToBottom(
  win: BrowserWindow,
  topOverlayWin?: BrowserWindow | null
): void {
  syncDesktopBottomZOrder(win, topOverlayWin)
}

/** 检测物理键盘 Alt 键当前是否处于按住状态 */
export function isAltKeyPressed(): boolean {
  const w32 = getApi()
  if (!w32) return false
  try {
    const state = w32.GetAsyncKeyState(VK_MENU)
    return (state & 0x8000) !== 0
  } catch {
    return false
  }
}

/** 校验窗口是否存在非客户区（原生标题栏/边框高度差），正常无边框窗口应严格返回 0 */
export function getWindowNonClientHeightDelta(win: BrowserWindow): number {
  const w32 = getApi()
  const hwnd = getHwndBigInt(win)
  if (!w32 || !hwnd) return -1
  try {
    const winRect: RectStruct = { left: 0, top: 0, right: 0, bottom: 0 }
    const clientRect: RectStruct = { left: 0, top: 0, right: 0, bottom: 0 }
    const okWin = w32.GetWindowRect(hwnd, winRect)
    const okCli = w32.GetClientRect(hwnd, clientRect)
    if (!okWin || !okCli) return -1
    return winRect.bottom - winRect.top - (clientRect.bottom - clientRect.top)
  } catch {
    return -1
  }
}

export interface KernelProtectionReport {
  cleanPopup: boolean
  ncDelta: number
  titleLen: number
  rgnType: number
  rgnTopPx: number
  exTransparent: boolean
  exToolWindow: boolean
}

/** 校验 Win32 内核窗口区域裁剪、标题清空、非客户区差与穿透/工具窗标志 */
export function inspectWindowKernelProtection(win: BrowserWindow): KernelProtectionReport {
  const w32 = getApi()
  const hwnd = getHwndBigInt(win)
  if (!w32 || !hwnd) {
    return {
      cleanPopup: false,
      ncDelta: -1,
      titleLen: -1,
      rgnType: 0,
      rgnTopPx: 0,
      exTransparent: false,
      exToolWindow: false
    }
  }
  try {
    const style = BigInt(w32.GetWindowLongPtrW(hwnd, GWL_STYLE))
    const exStyle = BigInt(w32.GetWindowLongPtrW(hwnd, GWL_EXSTYLE))
    const cleanPopup = (style & STRIP_FRAME_MASK) === 0n
    const ncDelta = getWindowNonClientHeightDelta(win)
    const titleLen = w32.GetWindowTextLengthW(hwnd)
    const rgnRect: RectStruct = { left: 0, top: 0, right: 0, bottom: 0 }
    const rgnType = w32.GetWindowRgnBox(hwnd, rgnRect)
    return {
      cleanPopup,
      ncDelta,
      titleLen,
      rgnType,
      rgnTopPx: rgnRect.top,
      exTransparent: (exStyle & WS_EX_TRANSPARENT) !== 0n,
      exToolWindow: (exStyle & WS_EX_TOOLWINDOW) !== 0n && (exStyle & WS_EX_APPWINDOW) === 0n
    }
  } catch {
    return {
      cleanPopup: false,
      ncDelta: -1,
      titleLen: -1,
      rgnType: 0,
      rgnTopPx: 0,
      exTransparent: false,
      exToolWindow: false
    }
  }
}

/** 零弹窗读取 Windows 电源与电池状态 */
export function getNativePowerStatus(): {
  hasBattery: boolean
  batteryPercent: number | null
  isCharging: boolean
} {
  const w32 = getApi()
  if (!w32 || !w32.GetSystemPowerStatus) {
    return { hasBattery: false, batteryPercent: null, isCharging: true }
  }
  try {
    const s: SystemPowerStatusStruct = {
      ACLineStatus: 1,
      BatteryFlag: 128,
      BatteryLifePercent: 255,
      SystemStatusFlag: 0,
      BatteryLifeTime: 0xffffffff,
      BatteryFullLifeTime: 0xffffffff
    }
    const ok = w32.GetSystemPowerStatus(s)
    if (!ok) {
      return { hasBattery: false, batteryPercent: null, isCharging: true }
    }
    const hasBattery = (s.BatteryFlag & 128) === 0 && s.BatteryLifePercent <= 100
    const isCharging = s.ACLineStatus === 1 || (s.BatteryFlag & 8) !== 0
    return {
      hasBattery,
      batteryPercent: hasBattery ? s.BatteryLifePercent : null,
      isCharging
    }
  } catch {
    return { hasBattery: false, batteryPercent: null, isCharging: true }
  }
}

/** 将闲置工作集页主动交还 Windows，显著降低后台常驻内存占用 */
export function trimProcessesMemory(pids: number[]): number {
  const w32 = getApi()
  if (!w32?.OpenProcess || !w32.SetProcessWorkingSetSize || !w32.CloseHandle) return 0
  let trimmed = 0
  const uniquePids = Array.from(new Set(pids.filter((pid) => Number.isInteger(pid) && pid > 0)))
  for (const pid of uniquePids) {
    const h = BigInt(w32.OpenProcess(0x1100, false, pid) || 0)
    if (h === 0n) continue
    try {
      if (w32.SetProcessWorkingSetSize(h, -1, -1)) {
        trimmed++
      }
    } catch {
      // ignore per-process access errors
    } finally {
      try {
        w32.CloseHandle(h)
      } catch {
        // ignore handle close error
      }
    }
  }
  return trimmed
}

// ==================== 原生桌面图标显隐与双击空白桌面检测 ====================

function findDesktopShellParts(w32: Win32Api): {
  host: bigint
  defView: bigint
  listView: bigint
} {
  try {
    const progman = BigInt(w32.FindWindowW('Progman', null) || 0)
    if (progman !== 0n) {
      const dv = BigInt(w32.FindWindowExW(progman, 0n, 'SHELLDLL_DefView', null) || 0)
      if (dv !== 0n) {
        const host = BigInt(w32.GetAncestor(dv, GA_ROOT) || 0) || progman
        const lv = BigInt(w32.FindWindowExW(dv, 0n, 'SysListView32', null) || 0)
        return { host, defView: dv, listView: lv }
      }
    }
    let workerW = 0n
    for (let i = 0; i < 48; i++) {
      workerW = BigInt(w32.FindWindowExW(0n, workerW, 'WorkerW', null) || 0)
      if (workerW === 0n) break
      const dv = BigInt(w32.FindWindowExW(workerW, 0n, 'SHELLDLL_DefView', null) || 0)
      if (dv !== 0n) {
        const host = BigInt(w32.GetAncestor(dv, GA_ROOT) || 0) || workerW
        const lv = BigInt(w32.FindWindowExW(dv, 0n, 'SysListView32', null) || 0)
        return { host, defView: dv, listView: lv }
      }
    }
    return { host: progman, defView: 0n, listView: 0n }
  } catch {
    return { host: 0n, defView: 0n, listView: 0n }
  }
}

function getWindowClassName(w32: Win32Api, hwnd: bigint): string {
  if (hwnd === 0n) return ''
  try {
    const buf = new Uint16Array(64)
    const len = w32.GetClassNameW(hwnd, buf, 64)
    return len > 0 ? String.fromCharCode(...buf.slice(0, len)) : ''
  } catch {
    return ''
  }
}

/** 隐藏或显示 Windows 系统原生桌面图标（FolderView / SysListView32） */
export function setNativeDesktopIconsVisible(visible: boolean): boolean {
  const w32 = getApi()
  if (!w32) return false
  try {
    const { listView } = findDesktopShellParts(w32)
    if (listView === 0n) return false
    const currentlyVisible = w32.IsWindowVisible(listView)
    if (currentlyVisible !== visible) {
      w32.ShowWindow(listView, visible ? SW_SHOWNOACTIVATE : SW_HIDE)
    }
    return true
  } catch {
    return false
  }
}

export function areNativeDesktopIconsVisible(): boolean {
  const w32 = getApi()
  if (!w32) return true
  try {
    const { listView } = findDesktopShellParts(w32)
    if (listView === 0n) return true
    return w32.IsWindowVisible(listView)
  } catch {
    return true
  }
}

/**
 * 仿 Coodesker 无全局钩子、零卡顿「双击桌面空白处」识别器：
 * - 仅在开启开关且屏幕未锁定时以 28ms 轻量采样鼠标左键按下边沿
 * - 精准区分「双击桌面图标（SysListView32 有选中项）」与「双击空白桌面」，绝不误触图标双击打开
 */
export class DesktopDoubleClickDetector {
  private timer: NodeJS.Timeout | null = null
  private verifyTimer: NodeJS.Timeout | null = null
  private wasDown = false
  private lastClickAt = 0
  private lastX = 0
  private lastY = 0
  private readonly onTrigger: () => void

  constructor(onTrigger: () => void) {
    this.onTrigger = onTrigger
  }

  public start(): void {
    if (this.timer) return
    this.wasDown = false
    this.lastClickAt = 0
    this.timer = setInterval(() => this.sample(), 28)
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
    if (this.verifyTimer) {
      clearTimeout(this.verifyTimer)
      this.verifyTimer = null
    }
    this.wasDown = false
    this.lastClickAt = 0
  }

  private sample(): void {
    const w32 = getApi()
    if (!w32) return
    const down = (w32.GetAsyncKeyState(VK_LBUTTON) & 0x8000) !== 0
    const rising = down && !this.wasDown
    this.wasDown = down
    if (!rising) return

    const pt: PointStruct = { x: 0, y: 0 }
    if (!w32.GetCursorPos(pt)) return

    const hwndAtPt = BigInt(w32.WindowFromPoint(pt) || 0)
    if (hwndAtPt === 0n) {
      this.lastClickAt = 0
      return
    }

    const cls = getWindowClassName(w32, hwndAtPt)
    const isDesktopCandidate =
      cls === 'SysListView32' ||
      cls === 'SHELLDLL_DefView' ||
      cls === 'Progman' ||
      cls === 'WorkerW'

    if (!isDesktopCandidate) {
      this.lastClickAt = 0
      return
    }

    const { host, listView } = findDesktopShellParts(w32)
    const rootHwnd = BigInt(w32.GetAncestor(hwndAtPt, GA_ROOT) || 0) || hwndAtPt
    if (host !== 0n && rootHwnd !== host && cls !== 'WorkerW') {
      this.lastClickAt = 0
      return
    }

    const now = Date.now()
    const maxDt = Math.min(700, Math.max(250, w32.GetDoubleClickTime() || 500))
    const maxDx = Math.max(8, w32.GetSystemMetrics(SM_CXDOUBLECLK) || 8)
    const maxDy = Math.max(8, w32.GetSystemMetrics(SM_CYDOUBLECLK) || 8)

    if (
      this.lastClickAt > 0 &&
      now - this.lastClickAt <= maxDt &&
      Math.abs(pt.x - this.lastX) <= maxDx &&
      Math.abs(pt.y - this.lastY) <= maxDy
    ) {
      this.lastClickAt = 0
      if (this.verifyTimer) clearTimeout(this.verifyTimer)
      // 延迟 24ms 等待 Explorer 完成图标选中状态判定，避免双击“回收站”或文件时误触发桌面隐藏
      this.verifyTimer = setTimeout(() => {
        this.verifyTimer = null
        if (listView !== 0n && w32.IsWindowVisible(listView)) {
          const out = new BigUint64Array(1)
          const sent = BigInt(
            w32.SendMessageTimeoutW(
              listView,
              LVM_GETSELECTEDCOUNT,
              0n,
              0,
              SMTO_ABORTIFHUNG,
              60,
              out
            ) || 0
          )
          if (sent !== 0n && out[0] > 0n) {
            return
          }
        }
        this.onTrigger()
      }, 24)
    } else {
      this.lastClickAt = now
      this.lastX = pt.x
      this.lastY = pt.y
    }
  }
}

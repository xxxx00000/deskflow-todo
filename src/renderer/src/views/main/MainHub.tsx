import React, { useEffect, useState } from 'react'
import {
  Check,
  CheckSquare,
  FileBarChart2,
  LayoutGrid,
  Maximize2,
  Minus,
  MonitorOff,
  Palette,
  Settings,
  Sparkles,
  X
} from 'lucide-react'
import { CONSOLE_STYLE_OPTIONS, resolveConsoleStyle } from '@shared/types'
import { useAppState } from '@renderer/hooks/useAppState'
import { ActionIconButton } from '@renderer/components/ActionIconButton'
import { TasksHubPage } from './TasksHubPage'
import { WidgetsCenterPage } from './WidgetsCenterPage'
import { ThemeStudioPage } from './ThemeStudioPage'
import { ArchiveWeeklyPage } from './ArchiveWeeklyPage'
import { SettingsPage } from './SettingsPage'

type HubTab = 'tasks' | 'widgets' | 'themes' | 'archive' | 'settings'

function isBrightHex(hex: string): boolean {
  const c = hex.replace('#', '')
  if (c.length !== 6) return false
  const r = parseInt(c.slice(0, 2), 16)
  const g = parseInt(c.slice(2, 4), 16)
  const b = parseInt(c.slice(4, 6), 16)
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62
}

export const MainHub: React.FC<{
  initialTab?: string
  initialEditTaskId?: string
  initialCreateTaskTitle?: string
}> = ({ initialTab, initialEditTaskId, initialCreateTaskTitle }) => {
  const { state, theme } = useAppState()
  const [tab, setTab] = useState<HubTab>((initialTab as HubTab) || 'tasks')
  const [pendingEditTaskId, setPendingEditTaskId] = useState<string | null>(
    initialEditTaskId || null
  )
  const [pendingCreateTitle, setPendingCreateTitle] = useState<string | null>(
    initialCreateTaskTitle !== undefined ? initialCreateTaskTitle : null
  )
  const [showStyleMenu, setShowStyleMenu] = useState(false)

  useEffect(() => {
    const unsub = window.deskflow.onMainNavigate((payload) => {
      if (typeof payload === 'string') {
        if (['tasks', 'widgets', 'themes', 'archive', 'settings'].includes(payload)) {
          setTab(payload as HubTab)
        }
        return
      }
      if (payload.tab && ['tasks', 'widgets', 'themes', 'archive', 'settings'].includes(payload.tab)) {
        setTab(payload.tab as HubTab)
      }
      if (payload.editTaskId) {
        setPendingEditTaskId(payload.editTaskId)
      }
      if (payload.createTaskTitle !== undefined) {
        setPendingCreateTitle(payload.createTaskTitle)
        if (!payload.tab) setTab('tasks')
      }
    })
    return unsub
  }, [])

  if (!state) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
        正在加载 DeskFlow...
      </div>
    )
  }

  const consoleStyle = resolveConsoleStyle(state.settings.consoleStyle, theme)
  const isLightConsole = consoleStyle.tone === 'light'
  const accentTextColor = isBrightHex(consoleStyle.accentHex) ? '#090d16' : '#ffffff'
  const activeStyleOption =
    CONSOLE_STYLE_OPTIONS.find((opt) => opt.id === consoleStyle.id) || CONSOLE_STYLE_OPTIONS[0]

  const tabs: Array<{ key: HubTab; label: string; icon: React.ReactNode }> = [
    { key: 'tasks', label: '任务', icon: <CheckSquare className="h-3.5 w-3.5 shrink-0" /> },
    { key: 'widgets', label: '组件', icon: <LayoutGrid className="h-3.5 w-3.5 shrink-0" /> },
    { key: 'themes', label: '主题', icon: <Palette className="h-3.5 w-3.5 shrink-0" /> },
    { key: 'archive', label: '复盘', icon: <FileBarChart2 className="h-3.5 w-3.5 shrink-0" /> },
    { key: 'settings', label: '设置', icon: <Settings className="h-3.5 w-3.5 shrink-0" /> }
  ]
  const activeTabIndex = Math.max(
    0,
    tabs.findIndex((item) => item.key === tab)
  )

  return (
    <div
      data-console-tone={consoleStyle.tone}
      data-console-variant={consoleStyle.variant}
      style={
        {
          '--c-bg': consoleStyle.bgHex,
          '--c-header': consoleStyle.headerHex,
          '--c-accent': consoleStyle.accentHex,
          '--c-accent-rgb': consoleStyle.accentRgb,
          '--c-accent-2': consoleStyle.secondaryAccentHex,
          '--df-accent-rgb': consoleStyle.accentRgb
        } as React.CSSProperties
      }
      className="df-console relative flex h-screen w-screen flex-col overflow-hidden transition-colors duration-200"
    >
      {/* 风格化环境底纹层（不挡点击） */}
      {consoleStyle.variant === 'cyber' && (
        <div className="cyber-grid-bg pointer-events-none absolute inset-0 opacity-55" />
      )}
      {consoleStyle.variant === 'paper' && (
        <div className="paper-grain-bg pointer-events-none absolute inset-0 opacity-85" />
      )}

      {/* 顶部 iOS 26 液态玻璃单行无边框标题栏 */}
      <header className="app-drag df-console-header relative z-20 flex h-13 shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
            <div
              data-keep-white={accentTextColor === '#ffffff' ? 'true' : undefined}
              style={{
                backgroundImage: `linear-gradient(135deg, ${consoleStyle.accentHex}, ${consoleStyle.secondaryAccentHex})`,
                color: accentTextColor,
                boxShadow:
                  'inset 0 1px 0 rgba(255, 255, 255, 0.3), 0 4px 10px rgba(0, 0, 0, 0.18)'
              }}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[10px] text-xs font-black"
            >
              DF
            </div>
            <span className="text-sm font-bold tracking-tight text-white">DeskFlow</span>
          </div>

          <nav
            className={`app-no-drag relative grid shrink-0 grid-cols-5 items-center rounded-full border p-1 ${
              isLightConsole
                ? 'border-slate-900/10 bg-slate-900/[0.06]'
                : 'border-white/10 bg-black/30'
            }`}
          >
            <div
              style={{
                width: 'calc((100% - 8px) / 5)',
                transform: `translateX(${activeTabIndex * 100}%)`,
                backgroundColor: consoleStyle.accentHex,
                boxShadow:
                  'inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 4px 12px rgba(0, 0, 0, 0.2)'
              }}
              className="pointer-events-none absolute top-1 bottom-1 left-1 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
            />
            {tabs.map((item) => {
              const active = tab === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  data-keep-white={active && accentTextColor === '#ffffff' ? 'true' : undefined}
                  style={active ? { color: accentTextColor } : undefined}
                  className={`ios-press relative z-10 flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1 text-xs transition-colors duration-200 ${
                    active
                      ? 'font-semibold'
                      : isLightConsole
                        ? 'font-medium text-slate-600 hover:text-slate-900'
                        : 'font-medium text-slate-300 hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>
        </div>

        {/* 右侧风格切换、全局快捷状态与窗口按钮 */}
        <div className="app-no-drag flex shrink-0 items-center gap-1.5 whitespace-nowrap">
          {/* 控制台视觉风格秒切菜单 */}
          <div className="relative">
            <ActionIconButton
              tip="切换控制台视觉风格（支持跟随主题 / 纯净白 / 赛博 / 手账纸等 6 种）"
              onClick={() => setShowStyleMenu((v) => !v)}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                isLightConsole
                  ? 'border-slate-900/12 bg-white/85 text-slate-800 shadow-xs hover:bg-white'
                  : 'border-white/12 bg-white/6 text-slate-200 hover:bg-white/12'
              }`}
            >
              <Palette className="h-3.5 w-3.5 shrink-0" style={{ color: consoleStyle.accentHex }} />
              <span>{activeStyleOption.name}</span>
            </ActionIconButton>

            {showStyleMenu && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setShowStyleMenu(false)} />
                <div
                  className={`ios-pop-in ios-specular absolute top-9 right-0 z-40 w-64 rounded-2xl border p-2 ${
                    isLightConsole
                      ? 'border-slate-200 bg-white text-slate-800'
                      : 'border-white/15 bg-slate-900 text-slate-100'
                  }`}
                >
                  <div className="mb-1.5 px-2 py-1 text-[11px] font-bold opacity-70">
                    选择主控制台视觉风格
                  </div>
                  <div className="space-y-1">
                    {CONSOLE_STYLE_OPTIONS.map((opt) => {
                      const selected = consoleStyle.id === opt.id
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            window.deskflow.updateSettings({ consoleStyle: opt.id })
                            setShowStyleMenu(false)
                          }}
                          className={`ios-press flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                            selected
                              ? isLightConsole
                                ? 'bg-sky-50 font-semibold text-sky-700'
                                : 'bg-white/12 font-semibold text-white'
                              : isLightConsole
                                ? 'text-slate-700 hover:bg-slate-100'
                                : 'text-slate-200 hover:bg-white/6'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              style={{ background: opt.previewBg }}
                              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-lg border border-slate-500/30"
                            >
                              <span
                                style={{ backgroundColor: opt.previewAccent }}
                                className="h-2 w-2 rounded-full"
                              />
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-semibold">{opt.name}</div>
                              <div className="truncate text-[10px] opacity-65">{opt.desc}</div>
                            </div>
                          </div>
                          {selected && (
                            <Check className="h-3.5 w-3.5 shrink-0" style={{ color: consoleStyle.accentHex }} />
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          <ActionIconButton
            tip={`极速新建任务 (${state.settings.quickAddShortcut})`}
            onClick={() => window.deskflow.openQuickAdd()}
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition ${
              isLightConsole
                ? 'border-sky-500/25 bg-sky-500/10 text-sky-700 hover:bg-sky-500/18'
                : 'border-sky-400/30 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>新建</span>
          </ActionIconButton>

          <ActionIconButton
            tip={`投屏演示防社死模式 (${state.settings.presentationShortcut})`}
            onClick={() =>
              window.deskflow.updateSettings({
                presentationMode: !state.settings.presentationMode
              })
            }
            data-keep-white={state.settings.presentationMode ? 'true' : undefined}
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium transition ${
              state.settings.presentationMode
                ? 'bg-amber-500 font-bold text-slate-950'
                : isLightConsole
                  ? 'border border-slate-900/12 bg-white/85 text-slate-800 shadow-xs hover:bg-white'
                  : 'border border-white/12 bg-white/6 text-slate-200 hover:bg-white/12'
            }`}
          >
            <MonitorOff className="h-3.5 w-3.5 shrink-0" />
            <span>{state.settings.presentationMode ? '演示中' : '演示'}</span>
          </ActionIconButton>

          <div className="ml-1 flex shrink-0 items-center gap-0.5 border-l border-white/10 pl-2">
            <ActionIconButton
              tip="最小化"
              onClick={() => window.deskflow.minimizeMainWindow()}
              className="rounded-full p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <Minus className="h-4 w-4" />
            </ActionIconButton>
            <ActionIconButton
              tip="最大化 / 还原"
              onClick={() => window.deskflow.toggleMaximizeMainWindow()}
              className="rounded-full p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </ActionIconButton>
            <ActionIconButton
              tip="关闭主面板并彻底释放内存（桌面组件持续后台运行）"
              onClick={() => window.deskflow.hideMainWindow()}
              className="rounded-full p-1.5 text-slate-400 hover:bg-rose-500/25 hover:text-rose-300"
            >
              <X className="h-4 w-4" />
            </ActionIconButton>
          </div>
        </div>
      </header>

      {/* 主内容视口 */}
      <main className="relative z-10 min-h-0 flex-1 p-5">
        {tab === 'tasks' && (
          <TasksHubPage
            pendingEditTaskId={pendingEditTaskId}
            onClearPendingEditTask={() => setPendingEditTaskId(null)}
            pendingCreateTitle={pendingCreateTitle}
            onClearPendingCreate={() => setPendingCreateTitle(null)}
          />
        )}
        {tab === 'widgets' && <WidgetsCenterPage />}
        {tab === 'themes' && <ThemeStudioPage />}
        {tab === 'archive' && <ArchiveWeeklyPage />}
        {tab === 'settings' && <SettingsPage />}
      </main>
    </div>
  )
}

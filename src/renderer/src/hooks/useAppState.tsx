import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import {
  BUILTIN_THEMES,
  resolveActiveTheme,
  type AppState,
  type HabitTickPayload,
  type RuntimeStatus,
  type VisualTheme
} from '@shared/types'

interface AppContextValue {
  state: AppState | null
  runtime: RuntimeStatus
  isLight: boolean
  theme: VisualTheme
}

const AppStateContext = createContext<AppContextValue>({
  state: null,
  runtime: { altTempUnlockActive: false },
  isLight: false,
  theme: BUILTIN_THEMES[0]
})

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState | null>(null)
  const [runtime, setRuntime] = useState<RuntimeStatus>({ altTempUnlockActive: false })

  useEffect(() => {
    let mounted = true
    window.deskflow.getState().then((s) => {
      if (mounted) setState(s)
    })
    window.deskflow.getRuntimeStatus().then((r) => {
      if (mounted) setRuntime(r)
    })

    const unsubState = window.deskflow.onStateUpdated((next) => {
      setState(next)
    })
    const unsubRuntime = window.deskflow.onRuntimeUpdated((next) => {
      setRuntime(next)
    })

    return () => {
      mounted = false
      unsubState()
      unsubRuntime()
    }
  }, [])

  const theme = useMemo(() => resolveActiveTheme(state), [state?.activeThemeId, state?.customThemes])
  const ctxValue = useMemo(
    () => ({ state, runtime, isLight: theme.isLight, theme }),
    [state, runtime, theme]
  )

  return <AppStateContext.Provider value={ctxValue}>{children}</AppStateContext.Provider>
}

export function useAppState(): AppContextValue {
  return useContext(AppStateContext)
}

/** 仅限习惯组件局部订阅每秒倒计时推送，避免触发主控制台与其它桌面组件重渲染 */
export function useHabitTicks(): HabitTickPayload {
  const [ticks, setTicks] = useState<HabitTickPayload>({})
  useEffect(() => {
    return window.deskflow.onHabitTick((payload) => setTicks(payload))
  }, [])
  return ticks
}

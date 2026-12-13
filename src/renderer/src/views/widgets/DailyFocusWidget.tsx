import React, { useEffect, useState } from 'react'
import { CheckCircle2, Circle, RefreshCw, Sparkles } from 'lucide-react'
import type { MoodType } from '@shared/types'
import { WidgetShell } from '@renderer/components/WidgetShell'
import { ActionIconButton } from '@renderer/components/ActionIconButton'
import { useAppState } from '@renderer/hooks/useAppState'

const MOODS: Array<{ key: MoodType; label: string; badge: string }> = [
  { key: 'energetic', label: '元气', badge: '⚡' },
  { key: 'focused', label: '专注', badge: '🎯' },
  { key: 'calm', label: '平静', badge: '🌿' },
  { key: 'happy', label: '愉悦', badge: '✨' },
  { key: 'tired', label: '微倦', badge: '☕' }
]

interface Props {
  widgetId: string
  onStartMove?: (e: React.PointerEvent) => void
  onStartResize?: (e: React.PointerEvent) => void
}

export const DailyFocusWidget: React.FC<Props> = ({
  widgetId,
  onStartMove,
  onStartResize
}) => {
  const { state, isLight, theme } = useAppState()
  const focus = state?.dailyFocus
  const [draftMit, setDraftMit] = useState(focus?.mitTitle || '')

  useEffect(() => {
    if (focus) {
      setDraftMit(focus.mitTitle)
    }
  }, [focus?.mitTitle])

  if (!state || !focus) return null

  const quotes = focus.quotes.length > 0 ? focus.quotes : ['保持热爱，奔赴下一场山海。']
  const currentQuote = quotes[focus.quoteIdx % quotes.length]

  return (
    <WidgetShell
      widgetId={widgetId}
      heading="今日核心目标与心情"
      icon={<Sparkles className="h-3.5 w-3.5" style={{ color: theme.accentHex }} />}
      onStartMove={onStartMove}
      onStartResize={onStartResize}
    >
      <div className="flex h-full flex-col justify-between gap-2">
        {/* 今日核心 1 件事 (MIT) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className="h-3.5 w-1 rounded-full"
                style={{ backgroundColor: theme.accentHex }}
              />
              <span className="text-[12px] font-bold">今日最重要的一件事</span>
            </div>
          </div>

          <div
            className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 ${
              isLight
                ? 'border-slate-900/10 bg-slate-900/[0.03]'
                : 'border-white/10 bg-white/[0.04]'
            }`}
          >
            <button
              type="button"
              onClick={() => window.deskflow.updateDailyFocus({ mitDone: !focus.mitDone })}
              style={{ color: theme.secondaryAccentHex }}
              className="shrink-0 transition hover:scale-110"
            >
              {focus.mitDone ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <Circle className="h-4 w-4 opacity-75" />
              )}
            </button>
            <input
              value={draftMit}
              onChange={(e) => setDraftMit(e.target.value)}
              onBlur={() => {
                if (draftMit.trim() !== focus.mitTitle) {
                  window.deskflow.updateDailyFocus({ mitTitle: draftMit.trim() })
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  window.deskflow.updateDailyFocus({ mitTitle: draftMit.trim() })
                  ;(e.target as HTMLInputElement).blur()
                }
              }}
              placeholder="写下今天最想推进的一件事..."
              className={`min-w-0 flex-1 bg-transparent text-xs font-medium outline-none ${
                focus.mitDone ? 'line-through opacity-50' : ''
              }`}
            />
          </div>
        </div>

        {/* 心情状态选择 */}
        <div className="flex items-center justify-between gap-1">
          {MOODS.map((m) => {
            const active = focus.mood === m.key
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => window.deskflow.updateDailyFocus({ mood: m.key })}
                style={
                  active
                    ? {
                        backgroundColor: 'rgba(var(--df-accent-rgb), 0.2)',
                        borderColor: theme.accentHex,
                        color: theme.accentHex
                      }
                    : undefined
                }
                className={`flex flex-1 items-center justify-center gap-1 rounded-lg border py-1 text-[10px] font-medium transition ${
                  active
                    ? 'font-bold'
                    : isLight
                      ? 'border-slate-900/10 opacity-65 hover:opacity-100'
                      : 'border-white/10 opacity-65 hover:opacity-100'
                }`}
              >
                <span>{m.badge}</span>
                <span>{m.label}</span>
              </button>
            )
          })}
        </div>

        {/* 每日格言轮播 */}
        <div
          className={`flex items-center justify-between gap-2 border-t pt-2 text-[11px] ${
            isLight ? 'border-slate-900/10' : 'border-white/10'
          }`}
        >
          <span style={{ color: theme.textSecondaryHex }} className="line-clamp-2 italic">
            “{currentQuote}”
          </span>
          <ActionIconButton
            tip="切换下一条桌面格言"
            tipPosition="top"
            onClick={() =>
              window.deskflow.updateDailyFocus({ quoteIdx: (focus.quoteIdx + 1) % quotes.length })
            }
            className="shrink-0 rounded-md p-1 opacity-65 hover:bg-slate-500/15 hover:opacity-100"
          >
            <RefreshCw className="h-3 w-3" />
          </ActionIconButton>
        </div>
      </div>
    </WidgetShell>
  )
}

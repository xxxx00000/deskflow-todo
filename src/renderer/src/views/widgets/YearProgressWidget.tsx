import React, { useEffect, useState } from 'react'
import { endOfMonth, endOfWeek, endOfYear, startOfMonth, startOfWeek, startOfYear } from 'date-fns'
import { Hourglass } from 'lucide-react'
import { WidgetShell } from '@renderer/components/WidgetShell'
import { useAppState } from '@renderer/hooks/useAppState'

interface Props {
  widgetId: string
  onStartMove?: (e: React.PointerEvent) => void
  onStartResize?: (e: React.PointerEvent) => void
}

export const YearProgressWidget: React.FC<Props> = ({
  widgetId,
  onStartMove,
  onStartResize
}) => {
  const { theme } = useAppState()
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(t)
  }, [])

  const ms = now.getTime()

  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const dayPct = ((ms - dayStart) / 86400000) * 100

  const weekStart = startOfWeek(now, { weekStartsOn: 1 }).getTime()
  const weekEnd = endOfWeek(now, { weekStartsOn: 1 }).getTime()
  const weekPct = ((ms - weekStart) / (weekEnd - weekStart)) * 100

  const monthStart = startOfMonth(now).getTime()
  const monthEnd = endOfMonth(now).getTime()
  const monthPct = ((ms - monthStart) / (monthEnd - monthStart)) * 100

  const yearStart = startOfYear(now).getTime()
  const yearEnd = endOfYear(now).getTime()
  const yearPct = ((ms - yearStart) / (yearEnd - yearStart)) * 100

  const bars = [
    { label: '今日已过', pct: dayPct },
    { label: '本周已过', pct: weekPct },
    { label: '本月已过', pct: monthPct },
    { label: `${now.getFullYear()}年已过`, pct: yearPct }
  ]

  return (
    <WidgetShell
      widgetId={widgetId}
      heading="四维光阴进度"
      icon={<Hourglass className="h-3.5 w-3.5" style={{ color: theme.accentHex }} />}
      onStartMove={onStartMove}
      onStartResize={onStartResize}
    >
      <div className="flex h-full flex-col justify-between select-none">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className="h-3.5 w-1 rounded-full"
              style={{ backgroundColor: theme.accentHex }}
            />
            <span className="text-[13px] font-bold">四维光阴进度</span>
          </div>
          <span style={{ color: theme.textSecondaryHex }} className="text-[10px]">
            珍惜此刻
          </span>
        </div>

        <div className="space-y-2.5 py-1">
          {bars.map((item) => {
            const clamped = Math.min(100, Math.max(0, item.pct))
            return (
              <div key={item.label}>
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-medium opacity-85">{item.label}</span>
                  <span
                    style={{ color: theme.accentHex }}
                    className="font-mono font-bold tabular-nums"
                  >
                    {clamped.toFixed(1)}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-500/20">
                  <div
                    style={{
                      width: `${clamped}%`,
                      backgroundImage: `linear-gradient(90deg, ${theme.accentHex}, ${theme.secondaryAccentHex})`
                    }}
                    className="h-full rounded-full transition-all duration-700"
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </WidgetShell>
  )
}

import React, { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { Check, CheckCircle2, Clock, SlidersHorizontal, Type } from 'lucide-react'
import { toDateStr } from '@shared/calendarUtils'
import type { ClockConfig, ClockStyle, ClockSubtitleMode } from '@shared/types'
import { WidgetShell } from '@renderer/components/WidgetShell'
import { ActionIconButton } from '@renderer/components/ActionIconButton'
import { useAppState } from '@renderer/hooks/useAppState'

const WEEKDAY_CN = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

const CLOCK_STYLES: Array<{ key: ClockStyle; label: string }> = [
  { key: 'classic', label: '经典看板' },
  { key: 'flip', label: '复古翻页' },
  { key: 'minimal', label: '极简大字' },
  { key: 'dial', label: '石英表盘' },
  { key: 'cyber', label: '科技矩阵' }
]

const SUBTITLE_MODES: Array<{ key: ClockSubtitleMode; label: string }> = [
  { key: 'auto', label: '智能问候' },
  { key: 'custom', label: '自定义' },
  { key: 'hidden', label: '隐藏文字' }
]

function getGreeting(hour: number): string {
  if (hour < 6) return '夜深了，注意休息'
  if (hour < 11) return '早安，开启高效一天'
  if (hour < 14) return '午安，记得适当小憩'
  if (hour < 18) return '下午好，保持专注节奏'
  return '晚上好，享受属于自己的时光'
}

interface Props {
  widgetId: string
  onStartMove?: (e: React.PointerEvent) => void
  onStartResize?: (e: React.PointerEvent) => void
}

export const ClockWidget: React.FC<Props> = ({ widgetId, onStartMove, onStartResize }) => {
  const { state, isLight, theme } = useAppState()
  const [now, setNow] = useState(() => new Date())
  const [showConfig, setShowConfig] = useState(false)

  const clockCfg: ClockConfig = state?.clockConfig ?? {
    style: 'classic',
    subtitleMode: 'auto',
    customText: '保持热爱，专注当下',
    showSeconds: true,
    use24Hour: true,
    showDate: true,
    showTaskBadge: true
  }

  useEffect(() => {
    setNow(new Date())
    if (clockCfg.showSeconds) {
      const t = setInterval(() => setNow(new Date()), 1000)
      return () => clearInterval(t)
    }
    // 关闭秒数时降低刷新频次（每 10 秒检查分钟变更），节省后台 CPU
    const t = setInterval(() => {
      setNow((prev) => {
        const cur = new Date()
        return cur.getMinutes() !== prev.getMinutes() ||
          cur.getHours() !== prev.getHours() ||
          cur.getDate() !== prev.getDate()
          ? cur
          : prev
      })
    }, 10000)
    return () => clearInterval(t)
  }, [clockCfg.showSeconds])

  if (!state) return null

  const updateCfg = (patch: Partial<ClockConfig>) => window.deskflow.updateClockConfig(patch)

  const todayStr = toDateStr(now)
  const todayTasks = state.tasks.filter(
    (t) =>
      t.startDate === todayStr ||
      Boolean(t.startDate && t.endDate && t.startDate <= todayStr && t.endDate >= todayStr) ||
      Boolean(t.deadline?.startsWith(todayStr))
  )
  const doneToday = todayTasks.filter((t) => t.completed).length

  const hours24 = now.getHours()
  const ampmLabel = hours24 >= 12 ? 'PM' : 'AM'
  const hourStr = clockCfg.use24Hour
    ? String(hours24).padStart(2, '0')
    : String(hours24 % 12 || 12).padStart(2, '0')
  const minStr = String(now.getMinutes()).padStart(2, '0')
  const secStr = String(now.getSeconds()).padStart(2, '0')

  const subtitleText =
    clockCfg.subtitleMode === 'hidden'
      ? ''
      : clockCfg.subtitleMode === 'custom'
        ? clockCfg.customText.trim()
        : getGreeting(hours24)

  const dividerClass = isLight ? 'border-slate-900/10' : 'border-white/10'
  const cardSurface = isLight ? 'bg-slate-900/[0.06] border-slate-900/12' : 'bg-black/30 border-white/12'

  const settingsTrigger = (
    <ActionIconButton
      tip={showConfig ? '返回时钟显示' : '自定义时钟样式与文字'}
      onClick={() => setShowConfig((v) => !v)}
      className={`rounded-md p-1 transition ${
        showConfig ? 'bg-sky-500/20 text-sky-400' : 'opacity-50 hover:bg-slate-500/15 hover:opacity-100'
      }`}
    >
      <SlidersHorizontal className="h-3 w-3" />
    </ActionIconButton>
  )

  const taskBadgeEl = clockCfg.showTaskBadge ? (
    <span
      style={{
        backgroundColor: 'rgba(var(--df-accent-rgb), 0.16)',
        color: theme.accentHex
      }}
      className="flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
    >
      <CheckCircle2 className="h-2.5 w-2.5" />
      待办 {doneToday}/{todayTasks.length}
    </span>
  ) : null

  const renderAnalogDial = () => {
    const secDeg = now.getSeconds() * 6
    const minDeg = now.getMinutes() * 6 + now.getSeconds() * 0.1
    const hourDeg = ((hours24 % 12) + now.getMinutes() / 60) * 30
    return (
      <svg viewBox="0 0 100 100" className="h-24 w-24 shrink-0">
        <circle
          cx="50"
          cy="50"
          r="46"
          fill={isLight ? 'rgba(15,23,42,0.04)' : 'rgba(255,255,255,0.04)'}
          stroke={theme.accentHex}
          strokeOpacity="0.35"
          strokeWidth="2"
        />
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((idx) => {
          const angle = (idx * 30 * Math.PI) / 180
          const major = idx % 3 === 0
          const r1 = major ? 37 : 40
          const r2 = 43.5
          return (
            <line
              key={idx}
              x1={50 + r1 * Math.sin(angle)}
              y1={50 - r1 * Math.cos(angle)}
              x2={50 + r2 * Math.sin(angle)}
              y2={50 - r2 * Math.cos(angle)}
              stroke={major ? theme.accentHex : theme.textSecondaryHex}
              strokeOpacity={major ? 0.9 : 0.45}
              strokeWidth={major ? '2.2' : '1.2'}
              strokeLinecap="round"
            />
          )
        })}
        {/* 时针 */}
        <line
          x1="50"
          y1="50"
          x2={50 + 23 * Math.sin((hourDeg * Math.PI) / 180)}
          y2={50 - 23 * Math.cos((hourDeg * Math.PI) / 180)}
          stroke={theme.textPrimaryHex}
          strokeWidth="3.4"
          strokeLinecap="round"
        />
        {/* 分针 */}
        <line
          x1="50"
          y1="50"
          x2={50 + 34 * Math.sin((minDeg * Math.PI) / 180)}
          y2={50 - 34 * Math.cos((minDeg * Math.PI) / 180)}
          stroke={theme.textPrimaryHex}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* 秒针 */}
        {clockCfg.showSeconds && (
          <line
            x1={50 - 7 * Math.sin((secDeg * Math.PI) / 180)}
            y1={50 + 7 * Math.cos((secDeg * Math.PI) / 180)}
            x2={50 + 38 * Math.sin((secDeg * Math.PI) / 180)}
            y2={50 - 38 * Math.cos((secDeg * Math.PI) / 180)}
            stroke={theme.accentHex}
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        )}
        <circle cx="50" cy="50" r="3" fill={theme.accentHex} />
      </svg>
    )
  }

  return (
    <WidgetShell
      widgetId={widgetId}
      heading="多功能时钟"
      icon={<Clock className="h-3.5 w-3.5" style={{ color: theme.accentHex }} />}
      onStartMove={onStartMove}
      onStartResize={onStartResize}
    >
      {showConfig ? (
        <div
          data-no-drag="true"
          className="flex h-full flex-col justify-between gap-2 overflow-auto pr-0.5 text-[11px] select-none"
        >
          <div className="flex items-center justify-between">
            <span className="font-bold">时钟样式与文案定制</span>
            <button
              type="button"
              onClick={() => setShowConfig(false)}
              style={{ backgroundColor: theme.accentHex, color: isLight ? '#fff' : '#090d16' }}
              className="flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold"
            >
              <Check className="h-3 w-3" /> 完成
            </button>
          </div>

          {/* 5 种时钟样式 */}
          <div>
            <div style={{ color: theme.textSecondaryHex }} className="mb-1 text-[10px]">
              显示形式
            </div>
            <div className="flex flex-wrap gap-1">
              {CLOCK_STYLES.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => updateCfg({ style: item.key })}
                  style={
                    clockCfg.style === item.key
                      ? { backgroundColor: theme.accentHex, color: isLight ? '#fff' : '#090d16' }
                      : undefined
                  }
                  className={`rounded-lg px-2 py-1 text-[10px] font-semibold transition ${
                    clockCfg.style === item.key
                      ? ''
                      : 'border border-slate-500/25 opacity-75 hover:opacity-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* 文本自定义 / 去除 */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span style={{ color: theme.textSecondaryHex }} className="flex items-center gap-1 text-[10px]">
                <Type className="h-3 w-3" /> 顶部文字内容
              </span>
              <div className="flex gap-1">
                {SUBTITLE_MODES.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => updateCfg({ subtitleMode: m.key })}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition ${
                      clockCfg.subtitleMode === m.key
                        ? 'bg-sky-500/25 font-bold text-sky-400'
                        : 'opacity-65 hover:opacity-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {clockCfg.subtitleMode === 'custom' && (
              <input
                value={clockCfg.customText}
                onChange={(e) => updateCfg({ customText: e.target.value })}
                placeholder="输入自定义签名/提醒语（留空即隐藏）..."
                className="w-full rounded-lg border border-slate-500/30 bg-black/20 px-2 py-1 text-[11px] outline-none focus:border-sky-400"
              />
            )}
          </div>

          {/* 细节显示开关 */}
          <div className="flex flex-wrap gap-1.5 border-t border-slate-500/20 pt-1.5">
            {(
              [
                ['showSeconds', '显示秒数'],
                ['use24Hour', '24小时制'],
                ['showDate', '日期星期'],
                ['showTaskBadge', '待办角标']
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => updateCfg({ [k]: !clockCfg[k] })}
                className={`rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
                  clockCfg[k]
                    ? 'border-sky-400/45 bg-sky-500/20 text-sky-300'
                    : 'border-slate-500/25 opacity-65'
                }`}
              >
                {label}：{clockCfg[k] ? '开' : '关'}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex h-full flex-col justify-between py-0.5 select-none">
          {/* 顶部栏（当文案去除且关闭角标时，仅保留角落微弱定制按钮） */}
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span
              style={{ color: theme.textSecondaryHex }}
              className="min-w-0 truncate font-medium"
            >
              {subtitleText}
            </span>
            <div className="flex shrink-0 items-center gap-1" data-no-drag="true">
              {taskBadgeEl}
              {settingsTrigger}
            </div>
          </div>

          {/* 1. 经典看板 */}
          {clockCfg.style === 'classic' && (
            <div className="my-auto flex items-baseline gap-1.5">
              <span
                style={{ color: theme.textPrimaryHex }}
                className="font-mono text-4xl font-black tracking-tight tabular-nums leading-none"
              >
                {hourStr}:{minStr}
              </span>
              {clockCfg.showSeconds && (
                <span
                  style={{ color: theme.accentHex }}
                  className="font-mono text-lg font-bold tabular-nums leading-none"
                >
                  {secStr}
                </span>
              )}
              {!clockCfg.use24Hour && (
                <span
                  style={{ color: theme.textSecondaryHex }}
                  className="ml-0.5 text-[11px] font-bold tracking-wider"
                >
                  {ampmLabel}
                </span>
              )}
            </div>
          )}

          {/* 2. 复古翻页钟 */}
          {clockCfg.style === 'flip' && (
            <div className="my-auto flex items-center justify-center gap-2">
              {[hourStr, minStr].map((digits, idx) => (
                <React.Fragment key={idx}>
                  <div
                    className={`relative flex h-14 w-16 items-center justify-center rounded-xl border font-mono text-3xl font-black tabular-nums ${cardSurface}`}
                  >
                    <span style={{ color: theme.textPrimaryHex }}>{digits}</span>
                    <span
                      className={`pointer-events-none absolute right-1 left-1 top-1/2 h-px ${
                        isLight ? 'bg-slate-900/15' : 'bg-black/45'
                      }`}
                    />
                  </div>
                  {idx === 0 && (
                    <span
                      style={{ color: theme.accentHex }}
                      className="font-mono text-2xl font-black"
                    >
                      :
                    </span>
                  )}
                </React.Fragment>
              ))}
              {clockCfg.showSeconds && (
                <div
                  className={`relative flex h-10 w-10 items-center justify-center self-end rounded-lg border font-mono text-base font-bold tabular-nums ${cardSurface}`}
                >
                  <span style={{ color: theme.accentHex }}>{secStr}</span>
                  <span
                    className={`pointer-events-none absolute right-0.5 left-0.5 top-1/2 h-px ${
                      isLight ? 'bg-slate-900/15' : 'bg-black/45'
                    }`}
                  />
                </div>
              )}
              {!clockCfg.use24Hour && (
                <span
                  style={{ color: theme.textSecondaryHex }}
                  className="self-start text-[10px] font-bold"
                >
                  {ampmLabel}
                </span>
              )}
            </div>
          )}

          {/* 3. 极简大字 */}
          {clockCfg.style === 'minimal' && (
            <div className="my-auto flex flex-col items-center justify-center text-center">
              <div className="flex items-baseline gap-1">
                <span
                  style={{ color: theme.textPrimaryHex }}
                  className="text-5xl font-extralight tracking-tight tabular-nums leading-none"
                >
                  {hourStr}:{minStr}
                </span>
                {clockCfg.showSeconds && (
                  <span
                    style={{ color: theme.textSecondaryHex }}
                    className="text-xl font-light tabular-nums"
                  >
                    {secStr}
                  </span>
                )}
              </div>
              {!clockCfg.use24Hour && (
                <span
                  style={{ color: theme.accentHex }}
                  className="mt-1 text-[10px] font-semibold tracking-widest"
                >
                  {ampmLabel}
                </span>
              )}
            </div>
          )}

          {/* 4. 现代石英表盘 */}
          {clockCfg.style === 'dial' && (
            <div className="my-auto flex items-center justify-center gap-3.5">
              {renderAnalogDial()}
              <div className="flex flex-col">
                <div className="flex items-baseline gap-1">
                  <span
                    style={{ color: theme.textPrimaryHex }}
                    className="font-mono text-2xl font-black tabular-nums leading-none"
                  >
                    {hourStr}:{minStr}
                  </span>
                  {clockCfg.showSeconds && (
                    <span
                      style={{ color: theme.accentHex }}
                      className="font-mono text-xs font-bold tabular-nums"
                    >
                      :{secStr}
                    </span>
                  )}
                </div>
                {!clockCfg.use24Hour && (
                  <span style={{ color: theme.textSecondaryHex }} className="mt-0.5 text-[10px] font-semibold">
                    {ampmLabel}
                  </span>
                )}
                {clockCfg.showDate && (
                  <span style={{ color: theme.textSecondaryHex }} className="mt-1 text-[11px] font-medium">
                    {format(now, 'MM/dd')} · {WEEKDAY_CN[now.getDay()]}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* 5. 科技霓虹矩阵 */}
          {clockCfg.style === 'cyber' && (
            <div className="my-auto space-y-1.5">
              <div className="flex items-baseline justify-between">
                <div className="flex items-baseline gap-1">
                  <span
                    style={{ color: theme.accentHex }}
                    className="font-mono text-3xl font-black tracking-wider tabular-nums leading-none"
                  >
                    {hourStr}:{minStr}
                  </span>
                  {clockCfg.showSeconds && (
                    <span
                      style={{ color: theme.secondaryAccentHex }}
                      className="font-mono text-lg font-bold tabular-nums leading-none"
                    >
                      :{secStr}
                    </span>
                  )}
                </div>
                <span
                  style={{ color: theme.textSecondaryHex }}
                  className="font-mono text-[10px] tracking-widest uppercase"
                >
                  {clockCfg.use24Hour ? '24H SYNC' : ampmLabel}
                </span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-slate-500/20">
                <div
                  style={{
                    width: `${clockCfg.showSeconds ? (now.getSeconds() / 59) * 100 : ((hours24 * 60 + now.getMinutes()) / 1440) * 100}%`,
                    backgroundImage: `linear-gradient(90deg, ${theme.accentHex}, ${theme.secondaryAccentHex})`
                  }}
                  className="h-full rounded-full transition-all duration-300"
                />
              </div>
            </div>
          )}

          {/* 底部日期星期（表盘风格已右侧自带，其余风格在 showDate 开启时显示） */}
          {clockCfg.showDate && clockCfg.style !== 'dial' ? (
            <div
              className={`flex items-center justify-between border-t pt-1.5 text-xs ${dividerClass}`}
            >
              <span className="font-semibold">{format(now, 'yyyy年MM月dd日')}</span>
              <span style={{ color: theme.secondaryAccentHex }} className="font-semibold">
                {WEEKDAY_CN[now.getDay()]}
              </span>
            </div>
          ) : (
            <div className="h-0.5" />
          )}
        </div>
      )}
    </WidgetShell>
  )
}

import React, { useEffect, useState } from 'react'
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Battery,
  BatteryCharging,
  Check,
  Clock,
  Cpu,
  Gauge,
  HardDrive,
  LayoutGrid,
  List,
  Monitor,
  SlidersHorizontal,
  Thermometer,
  Wifi
} from 'lucide-react'
import type { SysmonMetricKey, SystemStatsSnapshot } from '@shared/types'
import { WidgetShell } from '@renderer/components/WidgetShell'
import { ActionIconButton } from '@renderer/components/ActionIconButton'
import { useAppState } from '@renderer/hooks/useAppState'

const METRIC_META: Array<{ key: SysmonMetricKey; label: string }> = [
  { key: 'cpu_usage', label: 'CPU 使用率' },
  { key: 'cpu_freq', label: 'CPU 实时频率' },
  { key: 'gpu_usage', label: 'GPU 核心占用' },
  { key: 'gpu_vram', label: 'GPU 显存占用' },
  { key: 'gpu_temp', label: 'GPU 温度功耗' },
  { key: 'ram_usage', label: '内存占用' },
  { key: 'disk_usage', label: 'C 盘空间' },
  { key: 'net_speed', label: '实时网速' },
  { key: 'battery', label: '电源与电池' },
  { key: 'uptime', label: '运行时长' }
]

function shortGpuName(raw: string): string {
  return raw
    .replace(/^NVIDIA GeForce\s+/i, '')
    .replace(/^AMD Radeon\(TM\)\s+/i, 'AMD ')
    .replace(/^Intel\(R\)\s+/i, 'Intel ')
    .trim()
}

function formatNetRate(bps: number): string {
  if (bps < 1024) return `${bps} B/s`
  const kb = bps / 1024
  if (kb < 1024) return `${kb.toFixed(1)} KB/s`
  return `${(kb / 1024).toFixed(2)} MB/s`
}

function formatUptime(sec: number): string {
  const days = Math.floor(sec / 86400)
  const hours = Math.floor((sec % 86400) / 3600)
  const mins = Math.floor((sec % 3600) / 60)
  if (days > 0) return `${days}天 ${hours}小时`
  return `${hours}时 ${mins}分`
}

interface Props {
  widgetId: string
  onStartMove?: (e: React.PointerEvent) => void
  onStartResize?: (e: React.PointerEvent) => void
}

export const SystemMonitorWidget: React.FC<Props> = ({
  widgetId,
  onStartMove,
  onStartResize
}) => {
  const { state, isLight, theme } = useAppState()
  const [customizing, setCustomizing] = useState(false)
  const [stats, setStats] = useState<SystemStatsSnapshot>({
    cpuPercent: 0,
    cpuModel: 'CPU',
    cpuSpeedGhz: 0,
    cpuCores: 0,
    gpuName: 'GPU',
    gpuPercent: null,
    gpuMemUsedGb: null,
    gpuMemTotalGb: null,
    gpuMemPercent: null,
    gpuTempC: null,
    gpuPowerW: null,
    memUsedGb: 0,
    memTotalGb: 16,
    memPercent: 0,
    diskDrive: 'C:',
    diskUsedGb: 0,
    diskTotalGb: 0,
    diskPercent: 0,
    netUpBps: 0,
    netDownBps: 0,
    hasBattery: false,
    batteryPercent: null,
    isCharging: true,
    uptimeSeconds: 0
  })

  const metricsKey = state?.sysmonConfig.enabledMetrics.join(',') ?? ''

  useEffect(() => {
    let alive = true
    const fetchStats = () => {
      window.deskflow.getSystemStats().then((res) => {
        if (alive) setStats(res)
      })
    }
    fetchStats()
    const timer = setInterval(fetchStats, 3000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [metricsKey])

  if (!state) return null

  const cfg = state.sysmonConfig
  const enabledMetrics = cfg.enabledMetrics
  const layoutMode = cfg.layoutMode

  const toggleMetric = (key: SysmonMetricKey) => {
    const exists = enabledMetrics.includes(key)
    const next = exists
      ? enabledMetrics.filter((k) => k !== key)
      : [...enabledMetrics, key]
    window.deskflow.updateSysmonConfig({ enabledMetrics: next })
  }

  const cardBg = isLight
    ? 'border-slate-900/10 bg-slate-900/[0.03]'
    : 'border-white/10 bg-white/[0.04]'

  const renderMetricItem = (key: SysmonMetricKey) => {
    switch (key) {
      case 'cpu_usage':
        return {
          label: 'CPU 占用',
          icon: <Cpu className="h-3.5 w-3.5" style={{ color: theme.accentHex }} />,
          valueText: `${stats.cpuPercent.toFixed(1)}%`,
          percent: stats.cpuPercent,
          barColor: theme.accentHex
        }
      case 'cpu_freq':
        return {
          label: 'CPU 频率',
          icon: <Gauge className="h-3.5 w-3.5" style={{ color: theme.accentHex }} />,
          valueText: `${stats.cpuSpeedGhz.toFixed(2)} GHz · ${stats.cpuCores}核`,
          percent: null,
          barColor: theme.accentHex
        }
      case 'gpu_usage':
        return {
          label: `GPU (${shortGpuName(stats.gpuName)})`,
          icon: <Monitor className="h-3.5 w-3.5" style={{ color: theme.secondaryAccentHex }} />,
          valueText: stats.gpuPercent !== null ? `${stats.gpuPercent}%` : '暂不可用',
          percent: stats.gpuPercent,
          barColor: theme.secondaryAccentHex
        }
      case 'gpu_vram':
        return {
          label: 'GPU 显存',
          icon: <Monitor className="h-3.5 w-3.5" style={{ color: theme.secondaryAccentHex }} />,
          valueText:
            stats.gpuMemUsedGb !== null && stats.gpuMemTotalGb !== null
              ? `${stats.gpuMemUsedGb}/${stats.gpuMemTotalGb} GB (${stats.gpuMemPercent ?? 0}%)`
              : '共享/N/A',
          percent: stats.gpuMemPercent,
          barColor: theme.secondaryAccentHex
        }
      case 'gpu_temp':
        return {
          label: 'GPU 温功耗',
          icon: <Thermometer className="h-3.5 w-3.5 text-amber-400" />,
          valueText:
            stats.gpuTempC !== null
              ? `${stats.gpuTempC}°C${stats.gpuPowerW !== null ? ` · ${stats.gpuPowerW}W` : ''}`
              : 'N/A',
          percent: null,
          barColor: '#f59e0b'
        }
      case 'ram_usage':
        return {
          label: '内存占用',
          icon: <HardDrive className="h-3.5 w-3.5" style={{ color: theme.accentHex }} />,
          valueText: `${stats.memUsedGb}/${stats.memTotalGb} GB (${stats.memPercent}%)`,
          percent: stats.memPercent,
          barColor: theme.accentHex
        }
      case 'disk_usage':
        return {
          label: `${stats.diskDrive} 磁盘`,
          icon: <HardDrive className="h-3.5 w-3.5" style={{ color: theme.secondaryAccentHex }} />,
          valueText:
            stats.diskTotalGb > 0
              ? `${stats.diskUsedGb}/${stats.diskTotalGb} GB (${stats.diskPercent}%)`
              : 'N/A',
          percent: stats.diskTotalGb > 0 ? stats.diskPercent : null,
          barColor: theme.secondaryAccentHex
        }
      case 'net_speed':
        return {
          label: '实时网速',
          icon: <Wifi className="h-3.5 w-3.5" style={{ color: theme.accentHex }} />,
          valueText: `↓${formatNetRate(stats.netDownBps)} ↑${formatNetRate(stats.netUpBps)}`,
          customNet: true,
          percent: null,
          barColor: theme.accentHex
        }
      case 'battery':
        return {
          label: '电源状态',
          icon: stats.isCharging ? (
            <BatteryCharging className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Battery className="h-3.5 w-3.5 text-amber-400" />
          ),
          valueText: stats.hasBattery
            ? `${stats.batteryPercent ?? '--'}%${stats.isCharging ? ' 充电中' : ''}`
            : '交流供电 (台式)',
          percent: stats.hasBattery ? stats.batteryPercent : null,
          barColor: '#10b981'
        }
      case 'uptime':
        return {
          label: '开机时长',
          icon: <Clock className="h-3.5 w-3.5" style={{ color: theme.textSecondaryHex }} />,
          valueText: formatUptime(stats.uptimeSeconds),
          percent: null,
          barColor: theme.accentHex
        }
    }
  }

  return (
    <WidgetShell
      widgetId={widgetId}
      heading="全能硬件监控"
      icon={<Activity className="h-3.5 w-3.5" style={{ color: theme.accentHex }} />}
      onStartMove={onStartMove}
      onStartResize={onStartResize}
    >
      <div className="flex h-full flex-col gap-2 select-none">
        {/* 顶栏 */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-3.5 w-1 shrink-0 rounded-full"
              style={{ backgroundColor: theme.accentHex }}
            />
            <span className="truncate text-[13px] font-bold">硬件性能监控</span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <ActionIconButton
              tip={layoutMode === 'bars' ? '切换双列紧凑网格' : '切换进度条列表'}
              onClick={() =>
                window.deskflow.updateSysmonConfig({
                  layoutMode: layoutMode === 'bars' ? 'grid' : 'bars'
                })
              }
              className="rounded-md p-1 opacity-70 hover:bg-slate-500/15 hover:opacity-100"
            >
              {layoutMode === 'bars' ? (
                <LayoutGrid className="h-3.5 w-3.5" />
              ) : (
                <List className="h-3.5 w-3.5" />
              )}
            </ActionIconButton>

            <ActionIconButton
              tip="自定义显示的监控指标"
              onClick={() => setCustomizing((v) => !v)}
              className={`rounded-md p-1 transition ${
                customizing
                  ? 'bg-sky-500/25 text-sky-400'
                  : 'opacity-70 hover:bg-slate-500/15 hover:opacity-100'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </ActionIconButton>
          </div>
        </div>

        {customizing ? (
          <div className="min-h-0 flex-1 space-y-2 overflow-auto pr-0.5">
            <div style={{ color: theme.textSecondaryHex }} className="text-[11px]">
              自由勾选需要在桌面展示的硬件指标：
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {METRIC_META.map((m) => {
                const checked = enabledMetrics.includes(m.key)
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => toggleMetric(m.key)}
                    style={
                      checked
                        ? {
                            borderColor: theme.accentHex,
                            backgroundColor: 'rgba(var(--df-accent-rgb), 0.14)'
                          }
                        : undefined
                    }
                    className={`flex items-center justify-between rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                      checked ? '' : cardBg
                    }`}
                  >
                    <span className="truncate">{m.label}</span>
                    {checked && <Check className="h-3 w-3 shrink-0" style={{ color: theme.accentHex }} />}
                  </button>
                )
              })}
            </div>
          </div>
        ) : enabledMetrics.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-xs opacity-65">
            <span>未勾选任何监控项</span>
            <button
              type="button"
              onClick={() => setCustomizing(true)}
              style={{ color: theme.accentHex }}
              className="rounded-lg bg-slate-500/15 px-2.5 py-1 font-semibold"
            >
              选择监控指标
            </button>
          </div>
        ) : layoutMode === 'grid' ? (
          <div className="grid min-h-0 flex-1 grid-cols-2 content-start gap-1.5 overflow-auto pr-0.5">
            {enabledMetrics.map((key) => {
              const item = renderMetricItem(key)
              return (
                <div key={key} className={`flex flex-col justify-between rounded-xl border p-2 ${cardBg}`}>
                  <div className="flex items-center gap-1 text-[10px] opacity-80">
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.customNet ? (
                    <div className="mt-1 flex items-center justify-between font-mono text-[10px] font-bold tabular-nums">
                      <span className="flex items-center gap-0.5 text-emerald-400">
                        <ArrowDown className="h-2.5 w-2.5" />
                        {formatNetRate(stats.netDownBps)}
                      </span>
                      <span className="flex items-center gap-0.5 text-sky-400">
                        <ArrowUp className="h-2.5 w-2.5" />
                        {formatNetRate(stats.netUpBps)}
                      </span>
                    </div>
                  ) : (
                    <div
                      style={{ color: item.barColor }}
                      className="mt-1 truncate font-mono text-[11px] font-bold tabular-nums"
                    >
                      {item.valueText}
                    </div>
                  )}
                  {item.percent !== null && (
                    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-500/20">
                      <div
                        style={{
                          width: `${Math.min(100, Math.max(0, item.percent))}%`,
                          backgroundColor: item.barColor
                        }}
                        className="h-full rounded-full transition-all duration-500"
                      />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <div className="min-h-0 flex-1 space-y-1.5 overflow-auto pr-0.5">
            {enabledMetrics.map((key) => {
              const item = renderMetricItem(key)
              return (
                <div key={key} className={`rounded-xl border px-2.5 py-1.5 ${cardBg}`}>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="flex min-w-0 items-center gap-1.5 font-medium">
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.customNet ? (
                      <div className="flex shrink-0 items-center gap-2 font-mono text-[10px] font-bold tabular-nums">
                        <span className="flex items-center gap-0.5 text-emerald-400">
                          <ArrowDown className="h-2.5 w-2.5" />
                          {formatNetRate(stats.netDownBps)}
                        </span>
                        <span className="flex items-center gap-0.5 text-sky-400">
                          <ArrowUp className="h-2.5 w-2.5" />
                          {formatNetRate(stats.netUpBps)}
                        </span>
                      </div>
                    ) : (
                      <span
                        style={{ color: item.barColor }}
                        className="shrink-0 font-mono text-[11px] font-bold tabular-nums"
                      >
                        {item.valueText}
                      </span>
                    )}
                  </div>
                  {item.percent !== null && (
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-500/20">
                      <div
                        style={{
                          width: `${Math.min(100, Math.max(0, item.percent))}%`,
                          backgroundColor: item.barColor
                        }}
                        className="h-full rounded-full transition-all duration-500"
                      />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </WidgetShell>
  )
}

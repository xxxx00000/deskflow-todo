import { execFile } from 'child_process'
import { existsSync, statfsSync } from 'fs'
import os from 'os'
import type { SysmonMetricKey, SystemStatsSnapshot } from '@shared/types'
import { getNativePowerStatus } from './win32'

const NVIDIA_SMI_PATH = 'C:\\Windows\\System32\\nvidia-smi.exe'

let prevCpuTotals: { idle: number; total: number } | null = null
let prevNetSample: { rx: number; tx: number; atMs: number } | null = null
let cachedFallbackGpuName: string | null = null
let lastFallbackGpuCheckMs = 0
let lastFallbackGpuPercent: number | null = null
let inFlightPromise: Promise<SystemStatsSnapshot> | null = null

function runHiddenExec(file: string, args: string[], timeoutMs: number): Promise<string> {
  return new Promise((resolve) => {
    execFile(file, args, { windowsHide: true, timeout: timeoutMs }, (err, stdout) => {
      if (err || !stdout) {
        resolve('')
        return
      }
      resolve(stdout.trim())
    })
  })
}

function sampleCpuAndMem() {
  const cpus = os.cpus()
  let idle = 0
  let total = 0
  let mhzSum = 0

  for (const cpu of cpus) {
    idle += cpu.times.idle
    total += cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.idle + cpu.times.irq
    mhzSum += cpu.speed || 0
  }

  let cpuPercent = 0
  if (prevCpuTotals) {
    const dIdle = idle - prevCpuTotals.idle
    const dTotal = total - prevCpuTotals.total
    cpuPercent = dTotal > 0 ? Math.max(0, Math.min(100, ((dTotal - dIdle) / dTotal) * 100)) : 0
  } else if (total > 0) {
    cpuPercent = Math.max(0, Math.min(100, ((total - idle) / total) * 100))
  }
  prevCpuTotals = { idle, total }

  const totalMem = os.totalmem()
  const freeMem = os.freemem()
  const usedMem = Math.max(0, totalMem - freeMem)
  const gb = 1024 * 1024 * 1024

  return {
    cpuPercent: Number(cpuPercent.toFixed(1)),
    cpuModel: (cpus[0]?.model || 'CPU').replace(/\s+/g, ' ').trim(),
    cpuSpeedGhz: cpus.length > 0 ? Number((mhzSum / cpus.length / 1000).toFixed(2)) : 0,
    cpuCores: cpus.length,
    memUsedGb: Number((usedMem / gb).toFixed(1)),
    memTotalGb: Number((totalMem / gb).toFixed(1)),
    memPercent: totalMem > 0 ? Math.round((usedMem / totalMem) * 100) : 0
  }
}

function sampleDiskSpace() {
  try {
    const stat = statfsSync('C:\\')
    const bsize = Number(stat.bsize)
    const total = Number(stat.blocks) * bsize
    const free = Number(stat.bfree) * bsize
    const used = Math.max(0, total - free)
    const gb = 1024 * 1024 * 1024
    return {
      diskDrive: 'C:',
      diskUsedGb: Number((used / gb).toFixed(0)),
      diskTotalGb: Number((total / gb).toFixed(0)),
      diskPercent: total > 0 ? Math.round((used / total) * 100) : 0
    }
  } catch {
    return {
      diskDrive: 'C:',
      diskUsedGb: 0,
      diskTotalGb: 0,
      diskPercent: 0
    }
  }
}

async function sampleNetworkSpeed(): Promise<{ netUpBps: number; netDownBps: number }> {
  const out = await runHiddenExec('netstat', ['-e'], 1500)
  if (!out) return { netUpBps: 0, netDownBps: 0 }

  // 匹配 “Bytes / 字节   <接收字节>   <发送字节>”
  const match = out.match(/^[^\d\r\n]+?\s+(\d+)\s+(\d+)\s*$/m)
  if (!match) return { netUpBps: 0, netDownBps: 0 }

  const rx = Number(match[1])
  const tx = Number(match[2])
  const nowMs = Date.now()
  if (!Number.isFinite(rx) || !Number.isFinite(tx)) {
    return { netUpBps: 0, netDownBps: 0 }
  }

  let netDownBps = 0
  let netUpBps = 0
  if (prevNetSample) {
    const dt = (nowMs - prevNetSample.atMs) / 1000
    if (dt >= 0.25) {
      netDownBps = Math.max(0, Math.round((rx - prevNetSample.rx) / dt))
      netUpBps = Math.max(0, Math.round((tx - prevNetSample.tx) / dt))
    }
  }
  prevNetSample = { rx, tx, atMs: nowMs }
  return { netUpBps, netDownBps }
}

function parseFiniteOrNull(raw: string | undefined): number | null {
  if (!raw) return null
  const num = Number(raw.trim())
  return Number.isFinite(num) ? num : null
}

async function sampleGpuStats(): Promise<{
  gpuName: string
  gpuPercent: number | null
  gpuMemUsedGb: number | null
  gpuMemTotalGb: number | null
  gpuMemPercent: number | null
  gpuTempC: number | null
  gpuPowerW: number | null
}> {
  if (existsSync(NVIDIA_SMI_PATH)) {
    const out = await runHiddenExec(
      NVIDIA_SMI_PATH,
      [
        '--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu,power.draw',
        '--format=csv,noheader,nounits'
      ],
      2000
    )
    if (out) {
      const firstLine = out.split(/\r?\n/)[0]
      const parts = firstLine.split(',').map((s) => s.trim())
      if (parts.length >= 5) {
        const name = parts[0] || 'NVIDIA GPU'
        const util = parseFiniteOrNull(parts[1])
        const memUsedMb = parseFiniteOrNull(parts[2])
        const memTotalMb = parseFiniteOrNull(parts[3])
        const tempC = parseFiniteOrNull(parts[4])
        const powerW = parseFiniteOrNull(parts[5])

        const gpuMemUsedGb = memUsedMb !== null ? Number((memUsedMb / 1024).toFixed(1)) : null
        const gpuMemTotalGb = memTotalMb !== null ? Number((memTotalMb / 1024).toFixed(1)) : null
        const gpuMemPercent =
          memUsedMb !== null && memTotalMb !== null && memTotalMb > 0
            ? Math.round((memUsedMb / memTotalMb) * 100)
            : null

        return {
          gpuName: name,
          gpuPercent: util !== null ? Math.round(util) : null,
          gpuMemUsedGb,
          gpuMemTotalGb,
          gpuMemPercent,
          gpuTempC: tempC !== null ? Math.round(tempC) : null,
          gpuPowerW: powerW !== null ? Math.round(powerW) : null
        }
      }
    }
  }

  // 非 N 卡回退方案（节流至每 4 秒最多执行一次隐藏 PowerShell 查询，绝不弹黑框）
  const nowMs = Date.now()
  if (cachedFallbackGpuName === null) {
    const nameOut = await runHiddenExec(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "(Get-CimInstance Win32_VideoController | Where-Object { $_.Name -notmatch 'Virtual' } | Select-Object -First 1 -ExpandProperty Name)"
      ],
      2500
    )
    cachedFallbackGpuName = nameOut || '集成/独立显卡'
  }

  if (nowMs - lastFallbackGpuCheckMs >= 4000) {
    lastFallbackGpuCheckMs = nowMs
    const pctOut = await runHiddenExec(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "$s = (Get-Counter '\\GPU Engine(*engtype_3D)\\Utilization Percentage' -ErrorAction SilentlyContinue).CounterSamples | Measure-Object CookedValue -Sum; if ($s) { [math]::Round([math]::Min(100, $s.Sum), 0) }"
      ],
      2500
    )
    const parsed = parseFiniteOrNull(pctOut)
    if (parsed !== null) {
      lastFallbackGpuPercent = Math.max(0, Math.min(100, Math.round(parsed)))
    }
  }

  return {
    gpuName: cachedFallbackGpuName,
    gpuPercent: lastFallbackGpuPercent,
    gpuMemUsedGb: null,
    gpuMemTotalGb: null,
    gpuMemPercent: null,
    gpuTempC: null,
    gpuPowerW: null
  }
}

export function sampleFullSystemStats(enabledMetrics?: SysmonMetricKey[]): Promise<SystemStatsSnapshot> {
  if (inFlightPromise) return inFlightPromise

  const need = (k: SysmonMetricKey) => !enabledMetrics || enabledMetrics.includes(k)

  inFlightPromise = (async () => {
    const cpuMem = sampleCpuAndMem()
    const disk = need('disk_usage')
      ? sampleDiskSpace()
      : { diskDrive: 'C:', diskUsedGb: 0, diskTotalGb: 0, diskPercent: 0 }
    const power = need('battery')
      ? getNativePowerStatus()
      : { hasBattery: false, batteryPercent: null, isCharging: true }

    const netPromise = need('net_speed')
      ? sampleNetworkSpeed()
      : Promise.resolve({ netUpBps: 0, netDownBps: 0 })

    const needGpu = need('gpu_usage') || need('gpu_vram') || need('gpu_temp')
    const gpuPromise = needGpu
      ? sampleGpuStats()
      : Promise.resolve({
          gpuName: 'GPU',
          gpuPercent: null,
          gpuMemUsedGb: null,
          gpuMemTotalGb: null,
          gpuMemPercent: null,
          gpuTempC: null,
          gpuPowerW: null
        })

    const [net, gpu] = await Promise.all([netPromise, gpuPromise])

    return {
      ...cpuMem,
      ...gpu,
      ...disk,
      ...net,
      ...power,
      uptimeSeconds: Math.floor(os.uptime())
    }
  })().finally(() => {
    inFlightPromise = null
  })

  return inFlightPromise
}

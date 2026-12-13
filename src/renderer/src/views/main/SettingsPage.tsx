import React, { useState } from 'react'
import { Download, RotateCcw, ShieldCheck, Upload } from 'lucide-react'
import { CONSOLE_STYLE_OPTIONS } from '@shared/types'
import { IosSwitch } from '@renderer/components/IosControls'
import { useAppState } from '@renderer/hooks/useAppState'

const WEEK_OPTIONS = [
  { day: 1, label: '周一' },
  { day: 2, label: '周二' },
  { day: 3, label: '周三' },
  { day: 4, label: '周四' },
  { day: 5, label: '周五' },
  { day: 6, label: '周六' },
  { day: 0, label: '周日' }
]

export const SettingsPage: React.FC = () => {
  const { state } = useAppState()
  const [backupHint, setBackupHint] = useState('')

  if (!state) return null

  const { settings, workday } = state

  const toggleWorkDay = (day: number) => {
    const exists = workday.workDays.includes(day)
    const next = exists
      ? workday.workDays.filter((d) => d !== day)
      : [...workday.workDays, day]
    window.deskflow.updateWorkday({ workDays: next })
  }

  return (
    <div className="max-w-3xl space-y-5 overflow-auto pr-2 text-xs">
      {/* 1. 任务与弹窗交互策略 */}
      <section className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <h3 className="text-sm font-bold text-white">任务联动与强提醒设置</h3>

        <div className="flex items-center justify-between gap-3 py-1">
          <div>
            <div className="font-medium text-slate-200">
              子事项全部打勾后，自动将父任务标记为已完成
            </div>
            <div className="text-[11px] text-slate-400">
              直接勾选父任务完成时，未勾的子事项始终保留原本状态供归档复盘
            </div>
          </div>
          <IosSwitch
            checked={settings.autoCompleteParentWhenAllSubtasksDone}
            onChange={(val) =>
              window.deskflow.updateSettings({
                autoCompleteParentWhenAllSubtasksDone: val
              })
            }
          />
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3">
          <div>
            <div className="font-medium text-slate-200">置顶强提醒弹窗伴随轻柔提示音</div>
            <div className="text-[11px] text-slate-400">任务到期与喝水运动周期到达时播放双音提醒</div>
          </div>
          <IosSwitch
            checked={settings.soundEnabled}
            onChange={(val) => window.deskflow.updateSettings({ soundEnabled: val })}
          />
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3">
          <div>
            <div className="font-medium text-slate-200">
              双击桌面空白处隐藏/恢复桌面组件与系统图标（仿 Coodesker）
            </div>
            <div className="text-[11px] text-slate-400">
              不会误触桌面上文件/回收站的双击打开；再次双击空白桌面即刻原样恢复
            </div>
          </div>
          <IosSwitch
            checked={Boolean(settings.doubleClickDesktopHide ?? true)}
            onChange={(val) => window.deskflow.updateSettings({ doubleClickDesktopHide: val })}
          />
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3">
          <div>
            <div className="font-medium text-slate-200">常驻隐藏系统原生桌面图标</div>
            <div className="text-[11px] text-slate-400">
              配合「桌面图标收纳盒」使用更清爽；退出 DeskFlow 时自动还原系统桌面图标
            </div>
          </div>
          <IosSwitch
            checked={Boolean(settings.hideNativeDesktopIcons)}
            onChange={(val) => window.deskflow.updateSettings({ hideNativeDesktopIcons: val })}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
          <div>
            <div className="font-medium text-slate-200">主控制台界面风格</div>
            <div className="text-[11px] text-slate-400">
              桌面组件视觉主题请在「外观与主题工坊」独立调色，此处可秒切主控制台风格
            </div>
          </div>
          <div className="flex flex-wrap rounded-xl bg-white/10 p-1 gap-1">
            {CONSOLE_STYLE_OPTIONS.map((opt) => {
              const active = (settings.consoleStyle || 'follow-theme') === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-keep-white={active ? 'true' : undefined}
                  onClick={() => window.deskflow.updateSettings({ consoleStyle: opt.id })}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                    active ? 'bg-sky-500 text-white' : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  {opt.name}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* 2. 上下班考勤与习惯时段配置 */}
      <section className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <h3 className="text-sm font-bold text-white">上班时间组件与工作日规则</h3>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">上班时间</span>
            <input
              type="time"
              value={workday.startTime}
              onChange={(e) => window.deskflow.updateWorkday({ startTime: e.target.value })}
              className="rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">下班时间</span>
            <input
              type="time"
              value={workday.endTime}
              onChange={(e) => window.deskflow.updateWorkday({ endTime: e.target.value })}
              className="rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">午休开始</span>
            <input
              type="time"
              value={workday.lunchStart}
              onChange={(e) => window.deskflow.updateWorkday({ lunchStart: e.target.value })}
              className="rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">午休结束</span>
            <input
              type="time"
              value={workday.lunchEnd}
              onChange={(e) => window.deskflow.updateWorkday({ lunchEnd: e.target.value })}
              className="rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-slate-300">默认工作日：</span>
          <div className="flex flex-wrap gap-1.5">
            {WEEK_OPTIONS.map((w) => {
              const active = workday.workDays.includes(w.day)
              return (
                <button
                  key={w.day}
                  onClick={() => toggleWorkDay(w.day)}
                  className={`rounded-lg px-2.5 py-1 font-medium transition ${
                    active ? 'bg-cyan-500 text-slate-950' : 'bg-white/8 text-slate-400'
                  }`}
                >
                  {w.label}
                </button>
              )
            })}
          </div>
        </div>

        <label className="flex flex-col gap-1 pt-1">
          <span className="text-slate-400">下班进度条鼓励标语</span>
          <input
            value={workday.motto}
            onChange={(e) => window.deskflow.updateWorkday({ motto: e.target.value })}
            className="rounded-lg border border-white/15 bg-slate-950 px-3 py-1.5 outline-none"
          />
        </label>
      </section>

      {/* 3. 全局热键与本地数据安全备份 */}
      <section className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <h3 className="text-sm font-bold text-white">全局热键与本地数据备份</h3>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">极速新建任务热键</span>
            <input
              value={settings.quickAddShortcut}
              onChange={(e) =>
                window.deskflow.updateSettings({ quickAddShortcut: e.target.value })
              }
              className="rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 font-mono"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">极速新建桌面便签热键</span>
            <input
              value={settings.newStickyShortcut}
              onChange={(e) =>
                window.deskflow.updateSettings({ newStickyShortcut: e.target.value })
              }
              className="rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 font-mono"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">投屏防社死模式热键</span>
            <input
              value={settings.presentationShortcut}
              onChange={(e) =>
                window.deskflow.updateSettings({ presentationShortcut: e.target.value })
              }
              className="rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 font-mono"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">全局鼠标穿透切换热键</span>
            <input
              value={settings.toggleClickThroughShortcut}
              onChange={(e) =>
                window.deskflow.updateSettings({ toggleClickThroughShortcut: e.target.value })
              }
              className="rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 font-mono"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 border-t border-white/10 pt-3">
          <button
            onClick={async () => {
              const res = await window.deskflow.exportBackup()
              if (res.ok) setBackupHint(`已导出至：${res.filePath}`)
            }}
            className="flex items-center gap-1.5 rounded-xl bg-sky-500/20 px-3.5 py-2 font-semibold text-sky-300 hover:bg-sky-500/35"
          >
            <Download className="h-3.5 w-3.5" />
            导出 JSON 数据备份
          </button>

          <button
            onClick={async () => {
              const res = await window.deskflow.importBackup()
              if (res.ok) setBackupHint('数据导入成功！所有桌面组件已实时同步')
              else if (res.error) setBackupHint(`导入失败：${res.error}`)
            }}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-3.5 py-2 font-semibold text-emerald-300 hover:bg-emerald-500/35"
          >
            <Upload className="h-3.5 w-3.5" />
            从备份文件恢复
          </button>

          <button
            onClick={async () => {
              await window.deskflow.resetDemoState()
              setBackupHint('已重置为初始演示数据与默认组件布局')
            }}
            className="flex items-center gap-1.5 rounded-xl bg-white/8 px-3.5 py-2 text-slate-300 hover:bg-white/15"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            重置演示数据与布局
          </button>
        </div>

        {backupHint && <div className="text-[11px] text-emerald-400">{backupHint}</div>}
      </section>
    </div>
  )
}

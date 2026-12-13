import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  BellRing,
  Eye,
  EyeOff,
  FolderSync,
  Ghost,
  LayoutGrid,
  LayoutTemplate,
  Lock,
  MonitorOff,
  MousePointerClick,
  Plus,
  Sparkles,
  Trash2,
  Unlock,
  Wand2
} from 'lucide-react'
import type { DesktopLayoutPreset, WidgetKind } from '@shared/types'
import { IosSwitch } from '@renderer/components/IosControls'
import { useAppState } from '@renderer/hooks/useAppState'

const KIND_INFO: Record<WidgetKind, { title: string; desc: string }> = {
  clock: {
    title: '极简数字大时钟组件',
    desc: '超大号时间、日期星期、早中晚问候语与今日待办达成进度速览'
  },
  calendar: {
    title: '日历组件（周历 / 月历）',
    desc: '支持周历与月历切换；多天任务自动横跨多天连续着色，单日与截止任务精准落格'
  },
  quadrant: {
    title: '四象限紧急重要矩阵组件',
    desc: '按四个紧急重要等级展示任务，支持直接在桌面拖拽任务跨象限修改等级'
  },
  tasks: {
    title: '任务与待做事项总览组件',
    desc: '树形展开任务与内部多个子事项清单，支持桌面直接勾选完成'
  },
  sticky: {
    title: '桌面多彩便签组件（支持多开）',
    desc: '桌面随手记草稿与灵感，支持选中文字一键转为正式待办任务'
  },
  iconbox: {
    title: '桌面图标收纳盒（仿 Coodesker）',
    desc: '分类收纳桌面图标与文件夹，支持拖入整理、盒内搜索、目录映射与双击卷帘折叠'
  },
  countdown: {
    title: '目标倒计时组件',
    desc: '展示里程碑或关联任务的剩余天/时/分/秒，到期支持正数计时'
  },
  worktime: {
    title: '上班时间与下班进度条组件',
    desc: '实时显示已上班时长、距下班时长、下班进度条，支持午休扣除与周末态'
  },
  habit: {
    title: '喝水与起身运动习惯组件',
    desc: '周期性健康打卡与进度条，支持生效时段与午休免打扰，到期弹置顶窗'
  },
  pomodoro: {
    title: '专注番茄钟组件',
    desc: '25分钟专注 / 5分钟休息计时器，支持关联待办任务，到期弹出强提醒'
  },
  sysmon: {
    title: '硬件性能监控仪组件',
    desc: '按需监控 CPU、GPU 核心/显存/温度、内存、磁盘、实时网速与电池状态'
  },
  launchpad: {
    title: '桌面快捷启动坞组件',
    desc: '收纳常用网站、本地文件夹或软件快捷入口，替代杂乱桌面图标一键秒开'
  },
  yearprogress: {
    title: '四维光阴进度条组件',
    desc: '直观呈现今日、本周、本月与今年已流逝的时间百分比进度条'
  },
  dailyfocus: {
    title: '今日核心目标与心情卡',
    desc: '设定每日最重要的一件事（MIT）、心情状态打卡与每日桌面格言轮播'
  }
}

export const WidgetsCenterPage: React.FC = () => {
  const { state } = useAppState()
  const [layoutTip, setLayoutTip] = useState('')
  const [localOpacity, setLocalOpacity] = useState<Record<string, number>>({})
  const opacityRafMapRef = useRef<Record<string, number>>({})

  useEffect(() => {
    return () => {
      for (const id of Object.values(opacityRafMapRef.current)) {
        cancelAnimationFrame(id)
      }
    }
  }, [])

  if (!state) return null

  const widgets = Object.values(state.widgets)
  const allPinned = widgets.every((w) => w.pinToBottom)
  const allLocked = widgets.every((w) => w.lockPosition)
  const allPassthrough = widgets.every((w) => w.clickThrough)
  const safeLeft = state.settings.iconSafeLeftPx ?? 190

  const handleLayout = async (preset: DesktopLayoutPreset, label: string) => {
    await window.deskflow.applyLayoutPreset(
      preset,
      window.screen.availWidth || 1920,
      window.screen.availHeight || 1040
    )
    setLayoutTip(`已应用「${label}」，已避让左侧 ${safeLeft}px 桌面图标区`)
    setTimeout(() => setLayoutTip(''), 2800)
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-auto pr-1">
      {/* 顶部全局一键总控面板 */}
      <div className="rounded-2xl border border-sky-500/25 bg-gradient-to-r from-sky-500/10 via-slate-900/40 to-violet-500/10 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white">桌面组件全局底层控制</h3>
            <p className="mt-0.5 text-xs text-slate-300">
              提示：组件鼠标移开时顶部控制栏自动隐藏；锁定位置后仍可悬停顶部微胶囊调整透明度、置顶/置底或解锁（穿透状态下按住{' '}
              <strong>Alt 键</strong>可临时呼出）。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => window.deskflow.batchUpdateWidgets({ pinToBottom: !allPinned })}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                allPinned
                  ? 'border-sky-400/50 bg-sky-500/20 text-sky-300'
                  : 'border-white/15 bg-white/5 text-slate-300'
              }`}
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              {allPinned ? '已全部置底' : '一键全部置底'}
            </button>

            <button
              onClick={() => window.deskflow.batchUpdateWidgets({ lockPosition: !allLocked })}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                allLocked
                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                  : 'border-white/15 bg-white/5 text-slate-300'
              }`}
            >
              {allLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              {allLocked ? '已全部锁定位置' : '一键锁定位置'}
            </button>

            <button
              onClick={() =>
                window.deskflow.batchUpdateWidgets({ clickThrough: !allPassthrough })
              }
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                allPassthrough
                  ? 'border-violet-400/50 bg-violet-500/25 text-violet-200'
                  : 'border-white/15 bg-white/5 text-slate-300'
              }`}
            >
              <Ghost className="h-3.5 w-3.5" />
              {allPassthrough ? '关闭全局鼠标穿透' : '开启全局鼠标穿透'}
            </button>

            <button
              onClick={() =>
                window.deskflow.updateSettings({
                  presentationMode: !state.settings.presentationMode
                })
              }
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                state.settings.presentationMode
                  ? 'border-amber-400 bg-amber-500 text-slate-950 font-bold'
                  : 'border-white/15 bg-white/5 text-slate-300'
              }`}
            >
              <MonitorOff className="h-3.5 w-3.5" />
              {state.settings.presentationMode ? '演示防社死已开启' : '开启投屏演示模式'}
            </button>

            <button
              onClick={() => window.deskflow.triggerTestAlert()}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/35 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/35"
            >
              <BellRing className="h-3.5 w-3.5" />
              测试置顶强提醒弹窗
            </button>
          </div>
        </div>
      </div>

      {/* 防遮挡桌面图标与一键智能排版卡片 */}
      <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
              <LayoutTemplate className="h-4 w-4 text-emerald-400" />
              <span>防遮挡桌面图标与一键智能排版</span>
            </h3>
            <p className="mt-0.5 text-xs text-slate-300">
              自动预留左侧桌面图标安全区，或将「时钟/倒计时/下班进度/光阴/性能监控」等纯观看组件设为鼠标穿透（穿透后可直接双击打开底下的桌面图标）
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-300">左侧图标避让宽度</span>
            <input
              type="range"
              min={0}
              max={360}
              step={10}
              value={safeLeft}
              onChange={(e) =>
                window.deskflow.updateSettings({ iconSafeLeftPx: Number(e.target.value) })
              }
              className="w-28 accent-emerald-400"
            />
            <span className="w-12 text-right font-mono font-bold text-emerald-300">
              {safeLeft}px
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => handleLayout('surround-wallpaper', '环绕壁纸中心')}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
          >
            <Sparkles className="h-3.5 w-3.5" />
            环绕壁纸中心（推荐·不挡图标与人物）
          </button>

          <button
            onClick={() => handleLayout('right-dock', '右侧效率看板')}
            className="rounded-xl border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/15"
          >
            右侧效率看板（左侧全留空）
          </button>

          <button
            onClick={() => handleLayout('minimal-four', '极简四件套')}
            className="rounded-xl border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/15"
          >
            极简四件套（超清爽）
          </button>

          <button
            onClick={async () => {
              await window.deskflow.setDisplayWidgetsClickThrough(true)
              setLayoutTip('已将时钟、下班进度、倒计时等纯观看组件开启穿透（按住 Alt 可随时操作）')
              setTimeout(() => setLayoutTip(''), 3000)
            }}
            className="flex items-center gap-1 rounded-xl border border-violet-400/35 bg-violet-500/18 px-3 py-1.5 text-xs font-medium text-violet-200 transition hover:bg-violet-500/30"
          >
            <MousePointerClick className="h-3.5 w-3.5" />
            纯观看组件一键穿透（不挡点图标）
          </button>
        </div>

        {layoutTip && <div className="text-xs font-medium text-emerald-300">{layoutTip}</div>}
      </div>

      {/* 靠边自动隐藏·置顶快捷小胶囊控制卡片 */}
      <div className="rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.06] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-white">靠边自动隐藏 · 置顶快捷小胶囊</h3>
          <p className="mt-0.5 text-xs text-slate-300">
            平时贴边收起不遮挡屏幕，鼠标移入自动滑出，支持置顶快速新建待办任务与桌面便签（也可按{' '}
            <span className="font-mono font-semibold text-cyan-300">
              {state.settings.newStickyShortcut}
            </span>{' '}
            一键新建便签；按住小胶囊可自由拖到屏幕任意位置悬浮，拖近左右边缘则自动吸附隐藏）
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            onClick={() =>
              window.deskflow.updateCapsule({ enabled: !state.capsule.enabled })
            }
            className={`rounded-xl px-3 py-1.5 font-bold transition ${
              state.capsule.enabled
                ? 'bg-cyan-500 text-slate-950'
                : 'bg-white/10 text-slate-300 hover:bg-white/20'
            }`}
          >
            {state.capsule.enabled ? '小胶囊：已开启' : '小胶囊：已关闭'}
          </button>

          <button
            onClick={() =>
              window.deskflow.updateCapsule({ alwaysOnTop: !state.capsule.alwaysOnTop })
            }
            className={`rounded-xl border px-3 py-1.5 font-medium transition ${
              state.capsule.alwaysOnTop
                ? 'border-sky-400/50 bg-sky-500/20 text-sky-300'
                : 'border-white/15 bg-white/5 text-slate-300'
            }`}
          >
            {state.capsule.alwaysOnTop ? '常驻置顶：开' : '常驻置顶：关'}
          </button>

          <button
            onClick={() => {
              const order: Array<'right' | 'left' | 'float'> = ['right', 'left', 'float']
              const nextMode = order[(order.indexOf(state.capsule.dockMode) + 1) % order.length]
              window.deskflow.updateCapsule({ dockMode: nextMode })
            }}
            className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 font-medium text-slate-200 hover:bg-white/15"
          >
            模式：
            {state.capsule.dockMode === 'right'
              ? '右侧贴边隐藏'
              : state.capsule.dockMode === 'left'
                ? '左侧贴边隐藏'
                : '桌面自由悬浮'}
          </button>
        </div>
      </div>

      {/* 仿 Coodesker 酷呆风桌面图标收纳与双击隐藏控制面板 */}
      <div className="rounded-2xl border border-indigo-500/30 bg-indigo-500/[0.06] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-white">
              <LayoutGrid className="h-4 w-4 text-indigo-400" />
              <span>酷呆风 · 桌面图标收纳盒与双击隐身</span>
            </h3>
            <p className="mt-0.5 text-xs text-slate-300">
              非破坏式一键整理系统桌面图标为分类收纳盒，支持文件夹实时映射、拖入整理、双击标题栏卷帘折叠，以及双击桌面空白处秒隐藏全部图标与组件。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={async () => {
                const res = await window.deskflow.autoOrganizeDesktopIcons(true)
                setLayoutTip(
                  res.count > 0
                    ? `已自动生成 ${res.count} 个分类收纳盒，并隐藏系统散乱原生图标（零改动原桌面文件）`
                    : '未扫描到桌面项目，已为您保持当前桌面设置'
                )
                setTimeout(() => setLayoutTip(''), 3600)
              }}
              className="ios-press flex items-center gap-1.5 rounded-xl bg-indigo-500 px-3 py-1.5 font-bold text-white hover:bg-indigo-400"
            >
              <Wand2 className="h-3.5 w-3.5" />
              一键智能整理桌面图标
            </button>

            <button
              type="button"
              onClick={() => window.deskflow.createIconBox({ mode: 'custom', title: '我的收纳盒' })}
              className="ios-press flex items-center gap-1 rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-3 py-1.5 font-semibold text-indigo-200 hover:bg-indigo-500/25"
            >
              <Plus className="h-3.5 w-3.5" />
              新建空白收纳盒
            </button>

            <button
              type="button"
              onClick={async () => {
                const picked = await window.deskflow.pickLaunchpadPath('folder')
                if (picked.ok && picked.target) {
                  await window.deskflow.createIconBox({
                    mode: 'folder-portal',
                    portalFolderPath: picked.target,
                    title: picked.name || '文件夹映射',
                    accentColor: 'emerald'
                  })
                }
              }}
              className="ios-press flex items-center gap-1 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 font-semibold text-emerald-200 hover:bg-emerald-500/25"
            >
              <FolderSync className="h-3.5 w-3.5" />
              新建文件夹映射盒
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-2.5 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="text-slate-200">双击桌面空白处同步隐藏/恢复组件与桌面图标</span>
            <IosSwitch
              checked={Boolean(state.settings.doubleClickDesktopHide ?? true)}
              onChange={(val) =>
                window.deskflow.updateSettings({ doubleClickDesktopHide: val })
              }
            />
          </div>

          <div className="flex items-center gap-2.5">
            <span className="text-slate-200">隐藏系统原生桌面图标（仅用收纳盒管理，退出时自动恢复）</span>
            <IosSwitch
              checked={Boolean(state.settings.hideNativeDesktopIcons)}
              onChange={(val) =>
                window.deskflow.updateSettings({ hideNativeDesktopIcons: val })
              }
            />
          </div>

          {state.settings.desktopQuickHidden && (
            <button
              type="button"
              onClick={() => window.deskflow.toggleDesktopQuickHide()}
              className="rounded-xl bg-amber-500 px-3 py-1 font-bold text-slate-950 hover:bg-amber-400"
            >
              当前已双击隐身 · 点击立即恢复显示
            </button>
          )}
        </div>
      </div>

      {/* 桌面便签快捷新建入口（置顶/置底统一在便签顶栏切换） */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-400">
          当前共配置 {widgets.length} 个组件实例（{widgets.filter((w) => w.enabled).length} 个显示中，
          {widgets.filter((w) => w.enabled && w.alwaysOnTop).length} 个已置顶）
        </span>
        <button
          type="button"
          onClick={() => window.deskflow.createStickyNote({ title: '桌面便签' })}
          className="ios-press flex items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/20 px-3.5 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/30"
        >
          <Plus className="h-3.5 w-3.5" />
          新建便签（顶栏可设或切换置顶/置底）
        </button>
      </div>

      {/* 七大组件独立调校卡片网格 */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {widgets.map((w) => {
          const info = KIND_INFO[w.kind]
          const stickyNote =
            w.kind === 'sticky' && w.noteId
              ? state.stickyNotes.find((n) => n.id === w.noteId)
              : null
          const iconBox =
            w.kind === 'iconbox' && w.boxId
              ? (state.iconBoxes || []).find((b) => b.id === w.boxId)
              : null
          const displayTitle = stickyNote
            ? `便签：${stickyNote.title}`
            : iconBox
              ? `收纳盒：${iconBox.title}`
              : info.title
          const opacityPct =
            w.opacityMode === 'background'
              ? Math.round(w.bgOpacity * 100)
              : Math.round(w.windowOpacity * 100)

          return (
            <div
              key={w.id}
              className={`rounded-2xl border p-4 transition ${
                w.enabled
                  ? 'border-white/15 bg-white/[0.04]'
                  : 'border-white/5 bg-white/[0.015] opacity-60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-white">{displayTitle}</h4>
                  <p className="mt-0.5 text-[11px] text-slate-400">{info.desc}</p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {(w.kind === 'sticky' || w.kind === 'iconbox') && (
                    <button
                      type="button"
                      onClick={() =>
                        w.kind === 'sticky'
                          ? window.deskflow.deleteStickyNote(
                              w.noteId || w.id.replace(/^sticky:/, '')
                            )
                          : window.deskflow.deleteIconBox(
                              w.boxId || w.id.replace(/^iconbox:/, '')
                            )
                      }
                      className="ios-press flex shrink-0 items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/12 px-2.5 py-1.5 text-xs font-semibold text-rose-400 transition hover:bg-rose-500/25"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      删除
                    </button>
                  )}

                  <button
                    onClick={() => window.deskflow.updateWidget(w.id, { enabled: !w.enabled })}
                    data-keep-white={w.enabled ? 'true' : undefined}
                    className={`ios-press flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      w.enabled
                        ? 'bg-sky-500 text-white'
                        : 'bg-white/10 text-slate-300 hover:bg-white/20'
                    }`}
                  >
                    {w.enabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    {w.enabled ? '桌面显示中' : '已隐藏'}
                  </button>
                </div>
              </div>

              {/* 五大属性开关 */}
              <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                <button
                  onClick={() =>
                    window.deskflow.updateWidget(w.id, { alwaysOnTop: !w.alwaysOnTop })
                  }
                  className={`rounded-lg border px-2.5 py-1 transition ${
                    w.alwaysOnTop
                      ? 'border-cyan-400/40 bg-cyan-500/20 text-cyan-300'
                      : 'border-white/10 text-slate-400'
                  }`}
                >
                  窗口置顶：{w.alwaysOnTop ? '开' : '关'}
                </button>

                <button
                  onClick={() =>
                    window.deskflow.updateWidget(w.id, { pinToBottom: !w.pinToBottom })
                  }
                  className={`rounded-lg border px-2.5 py-1 transition ${
                    w.pinToBottom
                      ? 'border-sky-400/40 bg-sky-500/20 text-sky-300'
                      : 'border-white/10 text-slate-400'
                  }`}
                >
                  桌面置底：{w.pinToBottom ? '开' : '关'}
                </button>

                <button
                  onClick={() =>
                    window.deskflow.updateWidget(w.id, { lockPosition: !w.lockPosition })
                  }
                  className={`rounded-lg border px-2.5 py-1 transition ${
                    w.lockPosition
                      ? 'border-amber-400/40 bg-amber-500/20 text-amber-300'
                      : 'border-white/10 text-slate-400'
                  }`}
                >
                  锁定位置：{w.lockPosition ? '开' : '关'}
                </button>

                <button
                  onClick={() =>
                    window.deskflow.updateWidget(w.id, { clickThrough: !w.clickThrough })
                  }
                  className={`rounded-lg border px-2.5 py-1 transition ${
                    w.clickThrough
                      ? 'border-violet-400/40 bg-violet-500/25 text-violet-200'
                      : 'border-white/10 text-slate-400'
                  }`}
                >
                  鼠标穿透：{w.clickThrough ? '开' : '关'}
                </button>

                <button
                  onClick={() =>
                    window.deskflow.updateWidget(w.id, {
                      hideInPresentation: !w.hideInPresentation
                    })
                  }
                  className={`rounded-lg border px-2.5 py-1 transition ${
                    w.hideInPresentation
                      ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-300'
                      : 'border-white/10 text-slate-400'
                  }`}
                >
                  投屏时隐藏：{w.hideInPresentation ? '是' : '否'}
                </button>
              </div>

              {/* 透明度调节栏 */}
              <div className="mt-3 flex items-center gap-3 border-t border-white/10 pt-2.5 text-xs">
                <select
                  value={w.opacityMode}
                  onChange={(e) =>
                    window.deskflow.updateWidget(w.id, {
                      opacityMode: e.target.value as 'background' | 'window'
                    })
                  }
                  className="rounded-lg border border-white/15 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 outline-none"
                >
                  <option value="background">仅背景透明（文字清晰）</option>
                  <option value="window">整体透明</option>
                </select>

                <input
                  type="range"
                  min={w.opacityMode === 'background' ? 5 : 18}
                  max={100}
                  value={localOpacity[w.id] ?? opacityPct}
                  onChange={(e) => {
                    const pct = Number(e.target.value)
                    setLocalOpacity((prev) => ({ ...prev, [w.id]: pct }))
                    if (opacityRafMapRef.current[w.id] !== undefined) {
                      cancelAnimationFrame(opacityRafMapRef.current[w.id])
                    }
                    opacityRafMapRef.current[w.id] = requestAnimationFrame(() => {
                      delete opacityRafMapRef.current[w.id]
                      const ratio = pct / 100
                      if (w.opacityMode === 'background') {
                        window.deskflow.updateWidget(w.id, { bgOpacity: ratio })
                      } else {
                        window.deskflow.updateWidget(w.id, { windowOpacity: ratio })
                      }
                      setLocalOpacity((prev) => {
                        const next = { ...prev }
                        delete next[w.id]
                        return next
                      })
                    })
                  }}
                  className="ios-slider flex-1"
                />

                <span className="w-10 text-right font-mono text-[11px] text-sky-400">
                  {localOpacity[w.id] ?? opacityPct}%
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

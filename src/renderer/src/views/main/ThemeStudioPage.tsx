import React, { useEffect, useRef, useState } from 'react'
import {
  Check,
  CheckCircle2,
  Cpu,
  Droplets,
  FileText,
  Layers,
  Monitor,
  Palette,
  Save,
  Sparkles,
  Trash2
} from 'lucide-react'
import {
  BUILTIN_THEMES,
  CONSOLE_STYLE_OPTIONS,
  hexToRgbTuple,
  type ThemeStyleVariant,
  type VisualTheme
} from '@shared/types'
import { useAppState } from '@renderer/hooks/useAppState'

const VARIANT_OPTIONS: Array<{
  value: ThemeStyleVariant
  label: string
  hint: string
  icon: React.ReactNode
}> = [
  {
    value: 'minimal',
    label: '极简风',
    hint: '克制留白、纯净排版',
    icon: <Layers className="h-3.5 w-3.5" />
  },
  {
    value: 'cyber',
    label: '赛博科技 HUD',
    hint: '霓虹切角、微距网格',
    icon: <Cpu className="h-3.5 w-3.5" />
  },
  {
    value: 'glass',
    label: '极光毛玻璃',
    hint: '高糊磨砂、柔和光晕',
    icon: <Droplets className="h-3.5 w-3.5" />
  },
  {
    value: 'paper',
    label: '温润手账纸',
    hint: '护眼暖调、横纹纸感',
    icon: <FileText className="h-3.5 w-3.5" />
  }
]

export const ThemeStudioPage: React.FC = () => {
  const { state, theme: activeTheme } = useAppState()
  const [draft, setDraft] = useState<VisualTheme>(activeTheme)
  const [saveName, setSaveName] = useState('')
  const [savedNotice, setSavedNotice] = useState('')
  const [localGlobalOpacity, setLocalGlobalOpacity] = useState<number | null>(null)
  const opacityRafRef = useRef<number | null>(null)

  useEffect(() => {
    setDraft(activeTheme)
    setSaveName(activeTheme.isBuiltin ? `${activeTheme.name} · 定制版` : activeTheme.name)
  }, [activeTheme.id])

  useEffect(() => {
    return () => {
      if (opacityRafRef.current !== null) cancelAnimationFrame(opacityRafRef.current)
    }
  }, [])

  if (!state) return null

  const allThemes = [...BUILTIN_THEMES, ...(state.customThemes || [])]
  const widgets = Object.values(state.widgets)
  const avgBgOpacity =
    widgets.length > 0
      ? Math.round(
          (widgets.reduce((sum, w) => sum + w.bgOpacity, 0) / widgets.length) * 100
        )
      : 82

  const handleSaveAsNew = async () => {
    const saved = await window.deskflow.saveCustomTheme({
      ...draft,
      id: '',
      isBuiltin: false,
      name: saveName.trim() || '我的专属主题',
      description: `自定义${VARIANT_OPTIONS.find((v) => v.value === draft.variant)?.label || ''}配色方案`
    })
    setSaveName(saved.name)
    setSavedNotice(`已保存并应用方案「${saved.name}」`)
    setTimeout(() => setSavedNotice(''), 2400)
  }

  const handleUpdateCurrentCustom = async () => {
    if (draft.isBuiltin) return
    const saved = await window.deskflow.saveCustomTheme({
      ...draft,
      name: saveName.trim() || draft.name
    })
    setSavedNotice(`已更新方案「${saved.name}」并同步桌面`)
    setTimeout(() => setSavedNotice(''), 2400)
  }

  const draftSurfaceRgb = hexToRgbTuple(draft.surfaceHex)
  const draftAccentRgb = hexToRgbTuple(draft.accentHex)
  const draftBorderRgb =
    draft.variant === 'cyber'
      ? draftAccentRgb
      : draft.isLight
        ? '15, 23, 42'
        : '255, 255, 255'

  return (
    <div className="flex h-full flex-col gap-5 overflow-auto pr-1">
      {/* 零、主控制台专属视觉风格（支持深浅色 / 赛博 / 极光 / 手账纸独立或跟随切换） */}
      <section className="space-y-2.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Monitor className="h-4 w-4 text-sky-400" />
            <div>
              <h3 className="text-sm font-bold text-white">主控制台界面风格</h3>
              <p className="text-[11px] text-slate-400">
                可独立为控制台挑选极简暗黑、晨雾纯净白、赛博 HUD、极光深海蓝或温润宣纸质感，或自动跟随桌面主题
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {CONSOLE_STYLE_OPTIONS.map((opt) => {
            const active = (state.settings.consoleStyle || 'follow-theme') === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => window.deskflow.updateSettings({ consoleStyle: opt.id })}
                className={`flex flex-col justify-between rounded-xl border p-2.5 text-left transition ${
                  active
                    ? 'border-sky-400 bg-sky-500/12 ring-1 ring-sky-400/50'
                    : 'border-white/10 bg-black/20 hover:border-white/25'
                }`}
              >
                <div
                  style={{ background: opt.previewBg }}
                  className="mb-2 flex h-7 w-full items-center justify-between rounded-lg border border-white/15 px-2"
                >
                  <span
                    style={{ backgroundColor: opt.previewAccent }}
                    className="h-2.5 w-2.5 rounded-full shadow-sm"
                  />
                  {active && <Check className="h-3 w-3 text-sky-400" />}
                </div>
                <div className="truncate text-xs font-bold text-white">{opt.name}</div>
                <div className="mt-0.5 line-clamp-1 text-[10px] text-slate-400">{opt.desc}</div>
              </button>
            )
          })}
        </div>
      </section>

      {/* 一、预设风格与已保存方案库 */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">风格方案库（一键切换全局桌面风格）</h3>
            <p className="text-xs text-slate-400">
              内置极简、赛博科技 HUD、极光毛玻璃、温润手账纸五大风格，支持下方自由改色并保存为新方案
            </p>
          </div>
          <span className="rounded-lg bg-white/8 px-2.5 py-1 text-[11px] text-slate-300">
            共 {allThemes.length} 套方案（含 {(state.customThemes || []).length} 套自定义）
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {allThemes.map((item) => {
            const isSelected = state.activeThemeId === item.id
            const variantLabel =
              VARIANT_OPTIONS.find((v) => v.value === item.variant)?.label || item.variant

            return (
              <div
                key={item.id}
                onClick={() => window.deskflow.selectTheme(item.id)}
                className={`group relative flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 transition ${
                  isSelected
                    ? 'border-sky-400 bg-sky-500/10 ring-1 ring-sky-400/50'
                    : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]'
                }`}
              >
                {/* 视觉色卡缩略图 */}
                <div
                  style={{
                    backgroundColor: item.surfaceHex,
                    borderRadius: `${Math.min(12, item.borderRadius)}px`,
                    borderColor:
                      item.variant === 'cyber'
                        ? item.accentHex
                        : item.isLight
                          ? 'rgba(15,23,42,0.12)'
                          : 'rgba(255,255,255,0.16)',
                    boxShadow:
                      item.glowIntensity > 0
                        ? `0 0 14px rgba(${hexToRgbTuple(item.accentHex)}, 0.35)`
                        : undefined
                  }}
                  className="mb-3 flex h-16 flex-col justify-between border p-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span
                      style={{ color: item.textPrimaryHex }}
                      className="text-[11px] font-bold"
                    >
                      DeskFlow
                    </span>
                    <div className="flex items-center gap-1">
                      <span
                        style={{ backgroundColor: item.accentHex }}
                        className="h-2.5 w-2.5 rounded-full"
                      />
                      <span
                        style={{ backgroundColor: item.secondaryAccentHex }}
                        className="h-2.5 w-2.5 rounded-full"
                      />
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-500/25">
                    <div
                      style={{
                        width: '68%',
                        backgroundImage: `linear-gradient(90deg, ${item.accentHex}, ${item.secondaryAccentHex})`
                      }}
                      className="h-full rounded-full"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-xs font-bold text-white">{item.name}</span>
                    {isSelected ? (
                      <span
                        data-keep-white="true"
                        className="flex shrink-0 items-center gap-0.5 rounded-full bg-sky-500 px-1.5 py-0.5 text-[10px] font-bold text-white"
                      >
                        <Check className="h-2.5 w-2.5" />
                        使用中
                      </span>
                    ) : (
                      <span className="shrink-0 rounded bg-white/8 px-1.5 py-0.5 text-[10px] text-slate-400">
                        {variantLabel}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">
                    {item.description}
                  </p>
                </div>

                {!item.isBuiltin && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      window.deskflow.deleteCustomTheme(item.id)
                    }}
                    className="mt-2 flex items-center justify-center gap-1 rounded-lg bg-rose-500/12 py-1 text-[10px] font-medium text-rose-300 opacity-75 hover:bg-rose-500/25 hover:opacity-100"
                  >
                    <Trash2 className="h-3 w-3" />
                    删除自定义方案
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* 二、自主调色与参数设计工坊 + 实时预览卡片 */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 左侧设计器参数面板 */}
        <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Palette className="h-4 w-4 text-sky-400" />
              <span>自定义 UI 设计工坊</span>
            </div>
            <div className="flex rounded-lg bg-black/30 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, isLight: false }))}
                data-keep-white={!draft.isLight ? 'true' : undefined}
                className={`rounded-md px-2.5 py-1 transition ${
                  !draft.isLight ? 'bg-sky-500 font-semibold text-white' : 'text-slate-400'
                }`}
              >
                深色基底
              </button>
              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, isLight: true }))}
                data-keep-white={draft.isLight ? 'true' : undefined}
                className={`rounded-md px-2.5 py-1 transition ${
                  draft.isLight ? 'bg-sky-500 font-semibold text-white' : 'text-slate-400'
                }`}
              >
                浅色基底
              </button>
            </div>
          </div>

          {/* 风格材质选择 */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold text-slate-400">风格质感类型</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {VARIANT_OPTIONS.map((v) => (
                <button
                  key={v.value}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, variant: v.value }))}
                  className={`flex flex-col gap-1 rounded-xl border p-2.5 text-left transition ${
                    draft.variant === v.value
                      ? 'border-sky-400 bg-sky-500/15 text-white'
                      : 'border-white/10 bg-white/[0.02] text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    {v.icon}
                    <span>{v.label}</span>
                  </div>
                  <span className="text-[10px] text-slate-400">{v.hint}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 自由颜色选择器 */}
          <div>
            <div className="mb-1.5 text-[11px] font-semibold text-slate-400">自由调色板</div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {(
                [
                  ['surfaceHex', '组件底色'],
                  ['accentHex', '主强调色'],
                  ['secondaryAccentHex', '副强调色'],
                  ['textPrimaryHex', '主文字色'],
                  ['textSecondaryHex', '次文字色']
                ] as const
              ).map(([field, label]) => (
                <label
                  key={field}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-2.5 py-2 text-xs"
                >
                  <span className="text-[11px] text-slate-300">{label}</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={draft[field]}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, [field]: e.target.value }))
                      }
                      className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                    <span className="font-mono text-[10px] text-slate-400 uppercase">
                      {draft[field]}
                    </span>
                  </div>
                </label>
              ))}

              <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-2.5 py-2 text-xs">
                <span className="text-[11px] text-slate-300">科技等宽数字</span>
                <input
                  type="checkbox"
                  checked={draft.monoNumbers}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, monoNumbers: e.target.checked }))
                  }
                  className="accent-sky-500"
                />
              </label>
            </div>
          </div>

          {/* 几何与光影滑块 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300">圆角弧度</span>
                <span className="font-mono text-sky-400">{draft.borderRadius}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={28}
                value={draft.borderRadius}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, borderRadius: Number(e.target.value) }))
                }
                className="ios-slider w-full"
              />
            </label>

            <label className="space-y-1 text-xs">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300">边框清晰度</span>
                <span className="font-mono text-sky-400">
                  {Math.round(draft.borderAlpha * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={70}
                value={Math.round(draft.borderAlpha * 100)}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, borderAlpha: Number(e.target.value) / 100 }))
                }
                className="ios-slider w-full"
              />
            </label>

            <label className="space-y-1 text-xs">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300">霓虹外发光强度</span>
                <span className="font-mono text-sky-400">
                  {Math.round(draft.glowIntensity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(draft.glowIntensity * 100)}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, glowIntensity: Number(e.target.value) / 100 }))
                }
                className="ios-slider w-full"
              />
            </label>

            <label className="space-y-1 text-xs">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300">全局组件底色不透明度</span>
                <span className="font-mono text-sky-400">
                  {localGlobalOpacity ?? avgBgOpacity}%
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                value={localGlobalOpacity ?? avgBgOpacity}
                onChange={(e) => {
                  const pct = Number(e.target.value)
                  setLocalGlobalOpacity(pct)
                  if (opacityRafRef.current !== null) cancelAnimationFrame(opacityRafRef.current)
                  opacityRafRef.current = requestAnimationFrame(() => {
                    opacityRafRef.current = null
                    window.deskflow.batchUpdateWidgets({
                      bgOpacity: pct / 100
                    })
                    setLocalGlobalOpacity(null)
                  })
                }}
                className="ios-slider w-full"
              />
            </label>
          </div>

          {/* 命名与保存按钮 */}
          <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
            <input
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="输入你的方案名称（如：赛博冰蓝 / 深夜极简）"
              className="min-w-[180px] flex-1 rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-xs text-white outline-none focus:border-sky-400"
            />
            {!draft.isBuiltin && (
              <button
                type="button"
                onClick={handleUpdateCurrentCustom}
                className="flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/35"
              >
                <Save className="h-3.5 w-3.5" />
                覆盖更新当前方案
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveAsNew}
              data-keep-white="true"
              className="flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-sky-400"
            >
              <Sparkles className="h-3.5 w-3.5" />
              保存为新方案并应用
            </button>
          </div>
          {savedNotice && <div className="text-xs font-medium text-emerald-400">{savedNotice}</div>}
        </div>

        {/* 右侧实时效果预览台 */}
        <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[radial-gradient(circle_at_top_right,#1e293b,#090d16)] p-5 lg:col-span-5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span style={{ color: '#e2e8f0' }}>实时桌面渲染预览</span>
            <span style={{ color: '#94a3b8' }} className="text-[11px]">
              所见即所得
            </span>
          </div>

          <div
            style={
              {
                backgroundColor: `rgba(${draftSurfaceRgb}, 0.88)`,
                borderRadius: `${draft.borderRadius}px`,
                borderColor: `rgba(${draftBorderRgb}, ${draft.borderAlpha})`,
                color: draft.textPrimaryHex,
                boxShadow:
                  draft.glowIntensity > 0
                    ? `0 0 ${Math.round(draft.glowIntensity * 26)}px rgba(${draftAccentRgb}, ${(
                        draft.glowIntensity * 0.35
                      ).toFixed(2)})`
                    : '0 14px 35px rgba(0,0,0,0.32)',
                '--df-accent-rgb': draftAccentRgb
              } as React.CSSProperties
            }
            className={`relative flex flex-1 flex-col justify-between overflow-hidden border p-4 ${
              draft.monoNumbers ? 'tabular-nums' : ''
            }`}
          >
            {draft.variant === 'cyber' && (
              <>
                <div className="cyber-grid-bg pointer-events-none absolute inset-0 opacity-80" />
                <span
                  style={{ borderColor: draft.accentHex }}
                  className="pointer-events-none absolute top-0 left-0 h-3.5 w-3.5 border-t-2 border-l-2"
                />
                <span
                  style={{ borderColor: draft.accentHex }}
                  className="pointer-events-none absolute top-0 right-0 h-3.5 w-3.5 border-t-2 border-r-2"
                />
                <span
                  style={{ borderColor: draft.accentHex }}
                  className="pointer-events-none absolute bottom-0 left-0 h-3.5 w-3.5 border-b-2 border-l-2"
                />
                <span
                  style={{ borderColor: draft.accentHex }}
                  className="pointer-events-none absolute right-0 bottom-0 h-3.5 w-3.5 border-r-2 border-b-2"
                />
              </>
            )}
            {draft.variant === 'paper' && (
              <div className="paper-grain-bg pointer-events-none absolute inset-0 opacity-85" />
            )}

            <div className="relative z-10 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className="h-3.5 w-1 rounded-full"
                    style={{ backgroundColor: draft.accentHex }}
                  />
                  <span className="text-sm font-bold">今日聚焦任务示例</span>
                </div>
                <span
                  style={{
                    backgroundColor: `rgba(${draftAccentRgb}, 0.18)`,
                    color: draft.accentHex
                  }}
                  className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                >
                  重要且紧急
                </span>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: draft.secondaryAccentHex }} />
                  <span className="line-through opacity-55">完成产品需求文档初稿</span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    style={{ borderColor: draft.accentHex }}
                    className="h-4 w-4 shrink-0 rounded-full border-2"
                  />
                  <span>桌面组件与四象限联动测试</span>
                </div>
                <div style={{ color: draft.textSecondaryHex }} className="pl-6 text-[11px]">
                  子事项 1/2 · 截止 18:00
                </div>
              </div>
            </div>

            <div className="relative z-10 mt-5 space-y-1.5 border-t border-current/10 pt-3">
              <div className="flex items-center justify-between text-xs">
                <span style={{ color: draft.textSecondaryHex }}>距离下班还有 01:42:18</span>
                <span style={{ color: draft.accentHex }} className="font-mono font-bold">
                  78.6%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-500/25 p-0.5">
                <div
                  style={{
                    width: '78.6%',
                    backgroundImage: `linear-gradient(90deg, ${draft.accentHex}, ${draft.secondaryAccentHex})`
                  }}
                  className="h-full rounded-full"
                />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

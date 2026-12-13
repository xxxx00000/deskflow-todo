import React, { useState } from 'react'
import { FolderOpen, Globe, Plus, Rocket, Trash2 } from 'lucide-react'
import { PRESET_TASK_COLORS, TASK_COLOR_META, type TaskColor } from '@shared/types'
import { WidgetShell } from '@renderer/components/WidgetShell'
import { ActionIconButton } from '@renderer/components/ActionIconButton'
import { useAppState } from '@renderer/hooks/useAppState'

interface Props {
  widgetId: string
  onStartMove?: (e: React.PointerEvent) => void
  onStartResize?: (e: React.PointerEvent) => void
}

export const LaunchpadWidget: React.FC<Props> = ({ widgetId, onStartMove, onStartResize }) => {
  const { state, isLight, theme } = useAppState()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [kind, setKind] = useState<'url' | 'path'>('url')
  const [color, setColor] = useState<TaskColor>('blue')

  if (!state) return null

  const items = state.launchpad || []

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !target.trim()) return
    await window.deskflow.upsertLaunchpadItem({
      name: name.trim(),
      target: target.trim(),
      kind,
      color
    })
    setName('')
    setTarget('')
    setAdding(false)
  }

  const handlePickLocal = async (pickMode: 'file' | 'folder') => {
    const res = await window.deskflow.pickLaunchpadPath(pickMode)
    if (res.ok && res.target) {
      setKind('path')
      setTarget(res.target)
      if (!name.trim() && res.name) {
        setName(res.name)
      }
    }
  }

  return (
    <WidgetShell
      widgetId={widgetId}
      heading="快捷启动坞"
      icon={<Rocket className="h-3.5 w-3.5" style={{ color: theme.accentHex }} />}
      onStartMove={onStartMove}
      onStartResize={onStartResize}
    >
      <div className="flex h-full flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="h-3.5 w-1 rounded-full"
              style={{ backgroundColor: theme.accentHex }}
            />
            <span className="text-[13px] font-bold">快捷启动坞</span>
          </div>

          <ActionIconButton
            tip="添加常用网址、软件或本地文件夹"
            onClick={() => setAdding((v) => !v)}
            className="rounded-md p-1 opacity-75 hover:bg-slate-500/15 hover:opacity-100"
          >
            <Plus className="h-3.5 w-3.5" />
          </ActionIconButton>
        </div>

        {adding ? (
          <form onSubmit={handleSave} className="space-y-2 text-xs">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => handlePickLocal('file')}
                className="flex-1 rounded-lg bg-slate-500/15 px-2 py-1 text-[11px] font-medium hover:bg-slate-500/25"
              >
                选择本地软件/文件
              </button>
              <button
                type="button"
                onClick={() => handlePickLocal('folder')}
                className="flex-1 rounded-lg bg-slate-500/15 px-2 py-1 text-[11px] font-medium hover:bg-slate-500/25"
              >
                选择文件夹
              </button>
            </div>

            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="快捷名称（如：工作文档 / 微信）"
              className="w-full rounded-lg border border-slate-500/25 bg-slate-950/20 px-2.5 py-1 text-xs outline-none"
            />

            <input
              required
              value={target}
              onChange={(e) => {
                const v = e.target.value
                setTarget(v)
                setKind(/^https?:\/\//i.test(v) ? 'url' : 'path')
              }}
              placeholder="输入网址 https://... 或本地路径"
              className="w-full rounded-lg border border-slate-500/25 bg-slate-950/20 px-2.5 py-1 text-xs outline-none"
            />

            <div className="flex items-center justify-between pt-0.5">
              <div className="flex gap-1.5">
                {PRESET_TASK_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`h-3.5 w-3.5 rounded-full ${TASK_COLOR_META[c].dotBg} ${
                      color === c ? 'ring-2 ring-sky-400' : 'opacity-65'
                    }`}
                  />
                ))}
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setAdding(false)}
                  className="rounded-lg px-2 py-1 text-[11px] opacity-70 hover:bg-slate-500/15"
                >
                  取消
                </button>
                <button
                  type="submit"
                  style={{
                    backgroundColor: theme.accentHex,
                    color: isLight ? '#fff' : '#090d16'
                  }}
                  className="rounded-lg px-2.5 py-1 text-[11px] font-bold"
                >
                  保存
                </button>
              </div>
            </div>
          </form>
        ) : items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-xs opacity-60">
            <span>收纳常用软件与网址，减少桌面图标堆叠</span>
            <button
              type="button"
              onClick={() => setAdding(true)}
              style={{ color: theme.accentHex }}
              className="rounded-lg bg-slate-500/15 px-2.5 py-1 font-semibold"
            >
              + 添加第一个快捷入口
            </button>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-2 content-start gap-1.5 overflow-auto pr-0.5">
            {items.map((item) => (
              <div
                key={item.id}
                className={`group/lp flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 transition ${
                  isLight
                    ? 'border-slate-900/10 bg-slate-900/[0.03] hover:bg-slate-900/[0.07]'
                    : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.09]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => window.deskflow.openLaunchpadTarget(item.kind, item.target)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span className={`h-2 w-2 shrink-0 rounded-full ${TASK_COLOR_META[item.color].dotBg}`} />
                  {item.kind === 'url' ? (
                    <Globe className="h-3.5 w-3.5 shrink-0 opacity-75" />
                  ) : (
                    <FolderOpen className="h-3.5 w-3.5 shrink-0 opacity-75" />
                  )}
                  <span className="truncate text-xs font-medium">{item.name}</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.deskflow.deleteLaunchpadItem(item.id)}
                  className="rounded p-0.5 opacity-0 transition group-hover/lp:opacity-60 hover:bg-rose-500/20 hover:text-rose-400 hover:!opacity-100"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </WidgetShell>
  )
}

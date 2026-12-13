import React, { useEffect, useRef, useState } from 'react'
import {
  CheckSquare,
  Minimize2,
  Palette,
  Plus,
  StickyNote as StickyIcon,
  Trash2
} from 'lucide-react'
import type { StickyTheme } from '@shared/types'
import { WidgetShell } from '@renderer/components/WidgetShell'
import { ActionIconButton } from '@renderer/components/ActionIconButton'
import { useAppState } from '@renderer/hooks/useAppState'

const STICKY_THEME_META: Record<
  StickyTheme,
  { label: string; rgb: string; swatch: string; forceDarkText: boolean }
> = {
  yellow: {
    label: '暖阳黄',
    rgb: '254, 243, 199',
    swatch: 'bg-amber-200',
    forceDarkText: true
  },
  mint: {
    label: '薄荷绿',
    rgb: '209, 250, 229',
    swatch: 'bg-emerald-200',
    forceDarkText: true
  },
  sky: {
    label: '晴空蓝',
    rgb: '224, 242, 254',
    swatch: 'bg-sky-200',
    forceDarkText: true
  },
  pink: {
    label: '樱花粉',
    rgb: '252, 231, 243',
    swatch: 'bg-pink-200',
    forceDarkText: true
  },
  slate: {
    label: '跟随主题',
    rgb: '',
    swatch: 'bg-slate-700',
    forceDarkText: false
  }
}

interface Props {
  widgetId: string
  noteId?: string
  onStartMove?: (e: React.PointerEvent) => void
  onStartResize?: (e: React.PointerEvent) => void
}

export const StickyNoteWidget: React.FC<Props> = ({
  widgetId,
  noteId,
  onStartMove,
  onStartResize
}) => {
  const { state, theme } = useAppState()
  const note = noteId
    ? state?.stickyNotes.find((n) => n.id === noteId) || null
    : state?.stickyNotes[0] || null

  const [localContent, setLocalContent] = useState(note?.content || '')
  const [localTitle, setLocalTitle] = useState(note?.title || '桌面便签')
  const [showColors, setShowColors] = useState(false)
  const [toastMsg, setToastMsg] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (note) {
      setLocalContent(note.content)
      setLocalTitle(note.title)
    }
  }, [note?.id, note?.content, note?.title])

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    }
  }, [])

  if (!state || !note) return null

  const widgetCfg = state.widgets[widgetId]
  const isCapsuleSticky = Boolean(
    note.fromCapsule ||
      note.minimizedToCapsule ||
      note.title === '胶囊速记' ||
      note.title === '胶囊置顶速记' ||
      note.title === '置顶便利贴'
  )

  const noteThemeMeta = STICKY_THEME_META[note.theme] || STICKY_THEME_META.yellow
  const useSurfaceOverride = Boolean(noteThemeMeta.rgb)

  const debouncedSave = (nextPatch: { title?: string; content?: string }) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => {
      window.deskflow.updateStickyNote(note.id, nextPatch)
    }, 250)
  }

  const handleMinimizeToCapsule = () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current)
      saveTimerRef.current = null
    }
    window.deskflow.updateStickyNote(note.id, {
      title: localTitle,
      content: localContent,
      fromCapsule: true,
      minimizedToCapsule: true
    })
  }

  const handleConvertSelectionToTask = async () => {
    const el = textareaRef.current
    let textToConvert = ''

    if (el && el.selectionStart !== el.selectionEnd) {
      textToConvert = localContent.slice(el.selectionStart, el.selectionEnd).trim()
    } else if (el) {
      const pos = el.selectionStart
      const before = localContent.slice(0, pos)
      const lineStart = before.lastIndexOf('\n') + 1
      const lineEndIdx = localContent.indexOf('\n', pos)
      const lineEnd = lineEndIdx === -1 ? localContent.length : lineEndIdx
      textToConvert = localContent.slice(lineStart, lineEnd).replace(/^[•\-*\s]+/, '').trim()
    }

    if (!textToConvert) {
      setToastMsg('请先选中或将光标放在有文字的一行')
      setTimeout(() => setToastMsg(''), 2000)
      return
    }

    const lines = textToConvert
      .split('\n')
      .map((l) => l.replace(/^[•\-*\s]+/, '').trim())
      .filter(Boolean)

    if (lines.length === 1) {
      await window.deskflow.upsertTask({ title: lines[0], quadrant: 'q2', color: 'amber' })
    } else {
      await window.deskflow.upsertTask({
        title: lines[0],
        quadrant: 'q2',
        color: 'amber',
        subtasks: lines.slice(1).map((t, i) => ({
          id: `sub-from-note-${Date.now()}-${i}`,
          title: t,
          completed: false
        }))
      })
    }

    setToastMsg('已成功转为待办任务 ✓')
    setTimeout(() => setToastMsg(''), 2000)
  }

  return (
    <WidgetShell
      widgetId={widgetId}
      heading={localTitle}
      icon={<StickyIcon className="h-3.5 w-3.5 text-amber-500" />}
      surfaceRgb={useSurfaceOverride ? noteThemeMeta.rgb : undefined}
      forceDarkText={useSurfaceOverride ? noteThemeMeta.forceDarkText : false}
      onStartMove={onStartMove}
      onStartResize={onStartResize}
    >
      <div className="flex h-full flex-col gap-1.5">
        {/* 便签内部精简头部 */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <StickyIcon
              className="h-3.5 w-3.5 shrink-0"
              style={!useSurfaceOverride ? { color: theme.accentHex } : undefined}
            />
            <input
              value={localTitle}
              onChange={(e) => {
                setLocalTitle(e.target.value)
                debouncedSave({ title: e.target.value, content: localContent })
              }}
              className="min-w-0 flex-1 truncate bg-transparent text-xs font-bold outline-none"
            />
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            {isCapsuleSticky && (
              <ActionIconButton
                tip="最小化收入小胶囊"
                onClick={handleMinimizeToCapsule}
                className="rounded p-1 opacity-80 hover:bg-black/10 hover:opacity-100"
              >
                <Minimize2 className="h-3.5 w-3.5" />
              </ActionIconButton>
            )}
            <ActionIconButton
              tip="切换便签纸底色"
              onClick={() => setShowColors((v) => !v)}
              className="rounded p-1 opacity-70 hover:bg-black/10 hover:opacity-100"
            >
              <Palette className="h-3.5 w-3.5" />
            </ActionIconButton>
            <ActionIconButton
              tip="新建便签"
              onClick={() =>
                window.deskflow.createStickyNote({
                  title: '桌面便签',
                  alwaysOnTop: Boolean(widgetCfg?.alwaysOnTop),
                  fromCapsule: isCapsuleSticky
                })
              }
              className="rounded p-1 opacity-70 hover:bg-black/10 hover:opacity-100"
            >
              <Plus className="h-3.5 w-3.5" />
            </ActionIconButton>
            <ActionIconButton
              tip="永久删除此张便签"
              onClick={() => window.deskflow.deleteStickyNote(note.id)}
              className="rounded p-1 opacity-60 hover:bg-rose-500/20 hover:text-rose-500 hover:opacity-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </ActionIconButton>
          </div>
        </div>

        {showColors && (
          <div className="flex items-center justify-between rounded-lg bg-black/10 px-2.5 py-1.5">
            <span className="text-[10px] font-medium opacity-75">选择便签底色</span>
            <div className="flex items-center gap-1.5">
              {(Object.keys(STICKY_THEME_META) as StickyTheme[]).map((themeKey) => (
                <ActionIconButton
                  key={themeKey}
                  tip={STICKY_THEME_META[themeKey].label}
                  onClick={() => {
                    window.deskflow.updateStickyNote(note.id, { theme: themeKey })
                    setShowColors(false)
                  }}
                  className={`h-4 w-4 rounded-full border border-black/25 ${
                    STICKY_THEME_META[themeKey].swatch
                  } ${note.theme === themeKey ? 'ring-2 ring-sky-500' : ''}`}
                >
                  <span className="sr-only">{STICKY_THEME_META[themeKey].label}</span>
                </ActionIconButton>
              ))}
            </div>
          </div>
        )}

        <textarea
          ref={textareaRef}
          value={localContent}
          onChange={(e) => {
            setLocalContent(e.target.value)
            debouncedSave({ title: localTitle, content: e.target.value })
          }}
          placeholder="随手记录灵感、口令或临时草稿..."
          className="min-h-0 w-full flex-1 resize-none bg-transparent text-xs leading-relaxed outline-none select-text"
        />

        <div className="flex items-center justify-between border-t border-current/10 pt-1.5 text-[10px]">
          <button
            type="button"
            onClick={handleConvertSelectionToTask}
            className="flex items-center gap-1 rounded-md bg-black/10 px-2 py-0.5 font-medium transition hover:bg-black/20"
          >
            <CheckSquare className="h-3 w-3" />
            选中文字/当前行转任务
          </button>
          {toastMsg && <span className="font-semibold text-emerald-600">{toastMsg}</span>}
        </div>
      </div>
    </WidgetShell>
  )
}

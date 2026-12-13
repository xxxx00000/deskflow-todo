import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AppWindow,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Edit3,
  ExternalLink,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  FolderSync,
  Globe,
  HardDrive,
  LayoutGrid,
  List,
  Monitor,
  PinOff,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Trash2,
  X
} from 'lucide-react'
import {
  TASK_COLOR_META,
  hexToRgbTuple,
  type DesktopScannedEntry,
  type IconBoxEdgeDock,
  type IconBoxEntry,
  type IconBoxSortBy,
  type ShellSpecialKind
} from '@shared/types'
import { WidgetShell } from '@renderer/components/WidgetShell'
import { ActionIconButton } from '@renderer/components/ActionIconButton'
import { useAppState } from '@renderer/hooks/useAppState'

const SORT_LABELS: Record<IconBoxSortBy, string> = {
  type: '按类型',
  name: '按名称',
  mtime: '按时间'
}

const SORT_ORDER: IconBoxSortBy[] = ['type', 'name', 'mtime']

interface Props {
  widgetId: string
  boxId?: string
  isEdgePeeking?: boolean
  dragEdgeHint?: IconBoxEdgeDock | null
  onStartMove?: (e: React.PointerEvent) => void
  onStartResize?: (e: React.PointerEvent) => void
  onEdgePeekChange?: (peeking: boolean) => void
  onUndockEdge?: () => void
}

function renderFallbackEntryIcon(
  entry: IconBoxEntry,
  accentHex: string,
  sizeClass = 'h-7 w-7'
): React.ReactNode {
  if (entry.kind === 'url') {
    return <Globe className={`${sizeClass} text-sky-400`} />
  }
  if (entry.kind === 'shell') {
    const k = entry.target as ShellSpecialKind
    if (k === 'recycle-bin') return <Trash2 className={`${sizeClass} text-slate-300`} />
    if (k === 'downloads') return <FolderInput className={`${sizeClass} text-emerald-400`} />
    if (k === 'documents') return <FileText className={`${sizeClass} text-amber-400`} />
    if (k === 'control-panel') return <Settings2 className={`${sizeClass} text-violet-400`} />
    return <Monitor className={`${sizeClass} text-sky-400`} />
  }
  if (entry.itemType === 'folder') {
    return <Folder className={`${sizeClass} fill-amber-400/25 text-amber-400`} />
  }
  if (entry.itemType === 'app') {
    return <AppWindow style={{ color: accentHex }} className={sizeClass} />
  }
  return <FileText className={`${sizeClass} text-slate-300`} />
}

export const IconBoxWidget: React.FC<Props> = ({
  widgetId,
  boxId,
  isEdgePeeking = false,
  dragEdgeHint = null,
  onStartMove,
  onStartResize,
  onEdgePeekChange,
  onUndockEdge
}) => {
  const { state, isLight, theme } = useAppState()
  const box = useMemo(() => {
    if (!state?.iconBoxes) return null
    return boxId
      ? state.iconBoxes.find((b) => b.id === boxId) || null
      : state.iconBoxes[0] || null
  }, [state?.iconBoxes, boxId])

  const [portalEntries, setPortalEntries] = useState<DesktopScannedEntry[]>([])
  const [iconMap, setIconMap] = useState<Record<string, string>>({})
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [editingTitle, setEditingTitle] = useState(false)
  const [draftTitle, setDraftTitle] = useState(box?.title || '')
  const [dragOver, setDragOver] = useState(false)
  const [ctxMenu, setCtxMenu] = useState<{
    entry: IconBoxEntry
    x: number
    y: number
  } | null>(null)

  const lastOpenRef = useRef<{ key: string; at: number }>({ key: '', at: 0 })
  const rootBodyRef = useRef<HTMLDivElement | null>(null)
  const edgeOpenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const edgeCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearEdgeTimers = useCallback(() => {
    if (edgeOpenTimerRef.current) {
      clearTimeout(edgeOpenTimerRef.current)
      edgeOpenTimerRef.current = null
    }
    if (edgeCloseTimerRef.current) {
      clearTimeout(edgeCloseTimerRef.current)
      edgeCloseTimerRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => clearEdgeTimers()
  }, [clearEdgeTimers])

  useEffect(() => {
    if (!box?.edgeDock) clearEdgeTimers()
  }, [box?.edgeDock, clearEdgeTimers])

  const handleEdgeEnter = useCallback(() => {
    if (!box?.edgeDock) return
    if (edgeCloseTimerRef.current) {
      clearTimeout(edgeCloseTimerRef.current)
      edgeCloseTimerRef.current = null
    }
    if (!isEdgePeeking && !edgeOpenTimerRef.current) {
      edgeOpenTimerRef.current = setTimeout(() => {
        edgeOpenTimerRef.current = null
        onEdgePeekChange?.(true)
      }, 65)
    }
  }, [box?.edgeDock, isEdgePeeking, onEdgePeekChange])

  const handleEdgeLeave = useCallback(() => {
    if (edgeOpenTimerRef.current) {
      clearTimeout(edgeOpenTimerRef.current)
      edgeOpenTimerRef.current = null
    }
    if (!box?.edgeDock || !isEdgePeeking) return
    if (searchOpen || editingTitle || addMenuOpen || Boolean(ctxMenu) || dragOver) return
    if (edgeCloseTimerRef.current) clearTimeout(edgeCloseTimerRef.current)
    edgeCloseTimerRef.current = setTimeout(() => {
      edgeCloseTimerRef.current = null
      onEdgePeekChange?.(false)
    }, 280)
  }, [
    box?.edgeDock,
    isEdgePeeking,
    searchOpen,
    editingTitle,
    addMenuOpen,
    ctxMenu,
    dragOver,
    onEdgePeekChange
  ])

  useEffect(() => {
    if (box) setDraftTitle(box.title)
  }, [box?.id, box?.title])

  const isBodyFolded = Boolean(box && ((box.edgeDock && !isEdgePeeking) || (!box.edgeDock && box.collapsed)))

  const refreshPortal = useCallback(async () => {
    if (!box || box.mode !== 'folder-portal' || !box.portalFolderPath || isBodyFolded) return
    const scanned = await window.deskflow.scanFolderEntries(box.portalFolderPath)
    setPortalEntries(scanned)
    const icons: Record<string, string> = {}
    for (const s of scanned) {
      if (s.iconDataUrl) icons[s.target] = s.iconDataUrl
    }
    setIconMap((prev) => ({ ...prev, ...icons }))
  }, [box?.id, box?.mode, box?.portalFolderPath, isBodyFolded])

  useEffect(() => {
    refreshPortal()
    const onFocus = () => refreshPortal()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refreshPortal])

  // 为自定义收纳盒异步解析本地原生高清图标
  useEffect(() => {
    if (!box || box.mode !== 'custom' || isBodyFolded) return
    const missingTargets = box.entries
      .filter((e) => e.kind === 'path' && e.itemType !== 'folder' && !iconMap[e.target])
      .map((e) => e.target)
    if (missingTargets.length === 0) return

    let cancelled = false
    window.deskflow.resolveIconsForTargets(missingTargets).then((resolved) => {
      if (!cancelled && Object.keys(resolved).length > 0) {
        setIconMap((prev) => ({ ...prev, ...resolved }))
      }
    })
    return () => {
      cancelled = true
    }
  }, [box?.id, box?.mode, box?.entries, isBodyFolded, iconMap])

  useEffect(() => {
    if (!ctxMenu) return
    const closeMenu = () => setCtxMenu(null)
    window.addEventListener('pointerdown', closeMenu)
    return () => window.removeEventListener('pointerdown', closeMenu)
  }, [ctxMenu])

  const rawList: IconBoxEntry[] = useMemo(() => {
    if (!box) return []
    return box.mode === 'folder-portal'
      ? portalEntries.map((s) => ({
          id: `portal:${s.target}`,
          name: s.name,
          target: s.target,
          kind: s.kind,
          itemType: s.itemType,
          mtimeMs: s.mtimeMs
        }))
      : box.entries
  }, [box, portalEntries])

  const sortBy = box?.sortBy ?? 'type'
  const filteredSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const filtered = q
      ? rawList.filter((e) => e.name.toLowerCase().includes(q))
      : [...rawList]

    const typeRank = (item: IconBoxEntry): number => {
      if (item.itemType === 'shell') return 0
      if (item.itemType === 'app') return 1
      if (item.itemType === 'folder') return 2
      if (item.itemType === 'url') return 3
      return 4
    }

    return filtered.sort((a, b) => {
      if (sortBy === 'mtime') {
        return (b.mtimeMs || 0) - (a.mtimeMs || 0)
      }
      if (sortBy === 'type') {
        const ra = typeRank(a)
        const rb = typeRank(b)
        if (ra !== rb) return ra - rb
      }
      return a.name.localeCompare(b.name, 'zh-CN')
    })
  }, [rawList, searchQuery, sortBy])

  if (!state || !box) return null

  const boxColorHex = TASK_COLOR_META[box.accentColor]?.hex || theme.accentHex
  const boxRgb = hexToRgbTuple(boxColorHex)

  const launchEntry = (entry: IconBoxEntry) => {
    const key = `${entry.kind}:${entry.target}`
    const now = Date.now()
    // 420ms 防抖保护：兼容单击用户与习惯双击打开桌面图标的用户，均只打开一次
    if (lastOpenRef.current.key === key && now - lastOpenRef.current.at < 420) {
      return
    }
    lastOpenRef.current = { key, at: now }
    window.deskflow.openIconBoxEntry(entry.kind, entry.target)
  }

  const appendPathsToCustomBox = async (paths: string[]) => {
    if (box.mode !== 'custom' || paths.length === 0) return
    const inspected = await window.deskflow.inspectIconBoxPaths(paths)
    const icons: Record<string, string> = {}
    const existingKeys = new Set(box.entries.map((e) => `${e.kind}:${e.target.toLowerCase()}`))
    const additions: IconBoxEntry[] = []

    for (const s of inspected) {
      if (s.iconDataUrl) icons[s.target] = s.iconDataUrl
      const k = `${s.kind}:${s.target.toLowerCase()}`
      if (!existingKeys.has(k)) {
        existingKeys.add(k)
        additions.push({
          id: `ico-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          name: s.name,
          target: s.target,
          kind: s.kind,
          itemType: s.itemType,
          mtimeMs: s.mtimeMs
        })
      }
    }

    if (Object.keys(icons).length > 0) {
      setIconMap((prev) => ({ ...prev, ...icons }))
    }
    if (additions.length > 0) {
      await window.deskflow.updateIconBox(box.id, {
        entries: [...box.entries, ...additions]
      })
    }
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragOver(false)
    if (box.mode !== 'custom') return

    const files = Array.from(e.dataTransfer.files || [])
    const paths = files.map((f) => window.deskflow.getPathForFile(f)).filter(Boolean)
    if (paths.length > 0) {
      await appendPathsToCustomBox(paths)
    }
  }

  const handlePickAdd = async (pickMode: 'file' | 'folder') => {
    setAddMenuOpen(false)
    const res = await window.deskflow.pickLaunchpadPath(pickMode)
    if (res.ok && res.target) {
      if (box.mode === 'folder-portal' && pickMode === 'folder') {
        await window.deskflow.updateIconBox(box.id, {
          portalFolderPath: res.target,
          title: res.name || box.title
        })
      } else {
        await appendPathsToCustomBox([res.target])
      }
    }
  }

  const addShellShortcut = async (name: string, target: ShellSpecialKind) => {
    setAddMenuOpen(false)
    if (box.mode !== 'custom') return
    const exists = box.entries.some((e) => e.kind === 'shell' && e.target === target)
    if (exists) return
    await window.deskflow.updateIconBox(box.id, {
      entries: [
        ...box.entries,
        {
          id: `ico-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          name,
          target,
          kind: 'shell',
          itemType: 'shell'
        }
      ]
    })
  }

  const removeCustomEntry = async (entryId: string) => {
    setCtxMenu(null)
    if (box.mode !== 'custom') return
    await window.deskflow.updateIconBox(box.id, {
      entries: box.entries.filter((e) => e.id !== entryId)
    })
  }

  const commitTitle = () => {
    setEditingTitle(false)
    const clean = draftTitle.trim()
    if (clean && clean !== box.title) {
      window.deskflow.updateIconBox(box.id, { title: clean })
    } else {
      setDraftTitle(box.title)
    }
  }

  const cycleSort = () => {
    const next = SORT_ORDER[(SORT_ORDER.indexOf(box.sortBy) + 1) % SORT_ORDER.length]
    window.deskflow.updateIconBox(box.id, { sortBy: next })
  }

  // ==================== 1. 左/右边缘贴边折叠竖向标签态（32×128 窄条，悬停即展） ====================
  if ((box.edgeDock === 'left' || box.edgeDock === 'right') && !isEdgePeeking) {
    const isLeftDock = box.edgeDock === 'left'
    return (
      <WidgetShell
        widgetId={widgetId}
        heading={box.title}
        compactBody
        hideOverlayControls
        flushEdge={box.edgeDock}
        icon={<Folder className="h-3.5 w-3.5" style={{ color: boxColorHex }} />}
        onStartMove={onStartMove}
        onStartResize={onStartResize}
      >
        <div
          onPointerEnter={handleEdgeEnter}
          onPointerLeave={handleEdgeLeave}
          onDragOver={(e) => {
            e.preventDefault()
            clearEdgeTimers()
            onEdgePeekChange?.(true)
          }}
          onClick={() => {
            clearEdgeTimers()
            onEdgePeekChange?.(true)
          }}
          className="flex h-full cursor-grab flex-col items-center justify-between py-0.5 select-none active:cursor-grabbing"
        >
          <span
            className="h-3.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: boxColorHex }}
          />
          <span className="iconbox-vertical-label max-h-[56px] overflow-hidden text-[11px] leading-none font-bold tracking-wider">
            {box.title}
          </span>
          <div className="flex flex-col items-center gap-0.5">
            <span
              style={{
                backgroundColor: `rgba(${boxRgb}, 0.18)`,
                color: boxColorHex
              }}
              className="rounded-full px-1 py-0.2 font-mono text-[9px] font-bold leading-tight"
            >
              {rawList.length}
            </span>
            {isLeftDock ? (
              <ChevronRight className="h-3 w-3 opacity-70" style={{ color: boxColorHex }} />
            ) : (
              <ChevronLeft className="h-3 w-3 opacity-70" style={{ color: boxColorHex }} />
            )}
          </div>
        </div>
      </WidgetShell>
    )
  }

  // ==================== 2. 顶部吸顶贴边折叠态（42px 横条，悬停向下展） ====================
  if (box.edgeDock === 'top' && !isEdgePeeking) {
    return (
      <WidgetShell
        widgetId={widgetId}
        heading={box.title}
        compactBody
        hideOverlayControls
        flushEdge="top"
        icon={<Folder className="h-3.5 w-3.5" style={{ color: boxColorHex }} />}
        onStartMove={onStartMove}
        onStartResize={onStartResize}
      >
        <div
          onPointerEnter={handleEdgeEnter}
          onPointerLeave={handleEdgeLeave}
          onDragOver={(e) => {
            e.preventDefault()
            clearEdgeTimers()
            onEdgePeekChange?.(true)
          }}
          onClick={() => {
            clearEdgeTimers()
            onEdgePeekChange?.(true)
          }}
          className="flex h-full cursor-grab items-center justify-between gap-2 select-none active:cursor-grabbing"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-3.5 w-1 shrink-0 rounded-full"
              style={{ backgroundColor: boxColorHex }}
            />
            {box.mode === 'folder-portal' ? (
              <FolderSync className="h-3.5 w-3.5 shrink-0" style={{ color: boxColorHex }} />
            ) : (
              <Folder className="h-3.5 w-3.5 shrink-0" style={{ color: boxColorHex }} />
            )}
            <span className="truncate text-xs font-bold">{box.title}</span>
            <span
              style={{
                backgroundColor: `rgba(${boxRgb}, 0.16)`,
                color: boxColorHex
              }}
              className="shrink-0 rounded-full px-1.5 py-0.2 font-mono text-[10px] font-semibold"
            >
              {rawList.length}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1 opacity-75">
            <span className="text-[10px]">贴顶折叠</span>
            <ChevronDown className="h-3.5 w-3.5" style={{ color: boxColorHex }} />
          </div>
        </div>
      </WidgetShell>
    )
  }

  // ==================== 3. 桌面自由双击标题栏卷帘收起态（42px 极简悬浮条） ====================
  if (box.collapsed && !box.edgeDock) {
    return (
      <WidgetShell
        widgetId={widgetId}
        heading={box.title}
        compactBody
        icon={<Folder className="h-3.5 w-3.5" style={{ color: boxColorHex }} />}
        onStartMove={onStartMove}
        onStartResize={onStartResize}
      >
        <div
          onDoubleClick={() => window.deskflow.updateIconBox(box.id, { collapsed: false })}
          className="flex h-full items-center justify-between gap-2 select-none"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="h-3.5 w-1 shrink-0 rounded-full"
              style={{ backgroundColor: boxColorHex }}
            />
            {box.mode === 'folder-portal' ? (
              <FolderSync className="h-3.5 w-3.5 shrink-0" style={{ color: boxColorHex }} />
            ) : (
              <Folder className="h-3.5 w-3.5 shrink-0" style={{ color: boxColorHex }} />
            )}
            <span className="truncate text-xs font-bold">{box.title}</span>
            <span
              style={{
                backgroundColor: `rgba(${boxRgb}, 0.16)`,
                color: boxColorHex
              }}
              className="shrink-0 rounded-full px-1.5 py-0.2 font-mono text-[10px] font-semibold"
            >
              {rawList.length}
            </span>
          </div>

          <ActionIconButton
            tip="展开图标收纳盒（也可双击标题栏）"
            onClick={() => window.deskflow.updateIconBox(box.id, { collapsed: false })}
            className="rounded-md p-1 opacity-80 hover:bg-slate-500/15 hover:opacity-100"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </ActionIconButton>
        </div>
      </WidgetShell>
    )
  }

  // ==================== 4. 展开完整收纳盒态（自由悬浮或贴边悬停临时展开） ====================
  return (
    <WidgetShell
      widgetId={widgetId}
      heading={box.title}
      flushEdge={box.edgeDock ?? null}
      icon={<Folder className="h-3.5 w-3.5" style={{ color: boxColorHex }} />}
      onStartMove={onStartMove}
      onStartResize={onStartResize}
    >
      <div
        ref={rootBodyRef}
        onPointerEnter={handleEdgeEnter}
        onPointerLeave={handleEdgeLeave}
        onDragOver={(e) => {
          if (box.mode !== 'custom') return
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={`relative flex h-full flex-col gap-1.5 select-none rounded-lg transition ${
          dragOver ? 'ring-2 ring-cyan-400/70' : ''
        }`}
      >
        {/* 收纳盒标题栏（自由态双击卷帘收起；贴边态双击立即折回边缘） */}
        <div
          onDoubleClick={(e) => {
            if ((e.target as HTMLElement).closest('button, input')) return
            if (box.edgeDock) {
              clearEdgeTimers()
              onEdgePeekChange?.(false)
            } else {
              window.deskflow.updateIconBox(box.id, { collapsed: true })
            }
          }}
          className="flex items-center justify-between gap-1.5"
        >
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <span
              className="h-3.5 w-1 shrink-0 rounded-full"
              style={{ backgroundColor: boxColorHex }}
            />
            {box.mode === 'folder-portal' && (
              <FolderSync className="h-3.5 w-3.5 shrink-0" style={{ color: boxColorHex }} />
            )}
            {editingTitle ? (
              <input
                autoFocus
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTitle()
                  if (e.key === 'Escape') {
                    setDraftTitle(box.title)
                    setEditingTitle(false)
                  }
                }}
                className={`min-w-0 flex-1 rounded border px-1.5 py-0.5 text-xs font-bold outline-none ${
                  isLight
                    ? 'border-slate-900/20 bg-white text-slate-900'
                    : 'border-white/20 bg-black/30 text-white'
                }`}
              />
            ) : (
              <>
                <span className="truncate text-[13px] font-bold tracking-tight">{box.title}</span>
                <span
                  style={{
                    backgroundColor: `rgba(${boxRgb}, 0.15)`,
                    color: boxColorHex
                  }}
                  className="shrink-0 rounded-full px-1.5 font-mono text-[10px] font-semibold"
                >
                  {filteredSorted.length}
                </span>
              </>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            {!editingTitle && (
              <ActionIconButton
                tip="重命名收纳盒"
                onClick={() => setEditingTitle(true)}
                className="rounded p-1 opacity-55 hover:bg-slate-500/15 hover:opacity-100"
              >
                <Edit3 className="h-3 w-3" />
              </ActionIconButton>
            )}

            <ActionIconButton
              tip="盒内搜索"
              onClick={() => {
                setSearchOpen((v) => !v)
                if (searchOpen) setSearchQuery('')
              }}
              className={`rounded p-1 transition ${
                searchOpen
                  ? 'bg-sky-500/20 text-sky-400'
                  : 'opacity-65 hover:bg-slate-500/15 hover:opacity-100'
              }`}
            >
              <Search className="h-3 w-3" />
            </ActionIconButton>

            <ActionIconButton
              tip={box.viewMode === 'grid' ? '切换为紧凑列表视图' : '切换为大图标网格视图'}
              onClick={() =>
                window.deskflow.updateIconBox(box.id, {
                  viewMode: box.viewMode === 'grid' ? 'list' : 'grid'
                })
              }
              className="rounded p-1 opacity-65 hover:bg-slate-500/15 hover:opacity-100"
            >
              {box.viewMode === 'grid' ? (
                <List className="h-3 w-3" />
              ) : (
                <LayoutGrid className="h-3 w-3" />
              )}
            </ActionIconButton>

            <ActionIconButton
              tip={`切换排序（当前：${SORT_LABELS[box.sortBy]}）`}
              onClick={cycleSort}
              className="rounded p-1 opacity-65 hover:bg-slate-500/15 hover:opacity-100"
            >
              <ArrowUpDown className="h-3 w-3" />
            </ActionIconButton>

            {box.mode === 'folder-portal' && (
              <ActionIconButton
                tip="刷新映射目录内容"
                onClick={refreshPortal}
                className="rounded p-1 opacity-65 hover:bg-slate-500/15 hover:opacity-100"
              >
                <RefreshCw className="h-3 w-3" />
              </ActionIconButton>
            )}

            <ActionIconButton
              tip={box.mode === 'folder-portal' ? '更换映射文件夹' : '添加文件/软件或系统入口'}
              onClick={() => setAddMenuOpen((v) => !v)}
              className={`rounded p-1 transition ${
                addMenuOpen
                  ? 'bg-sky-500/20 text-sky-400'
                  : 'opacity-70 hover:bg-slate-500/15 hover:opacity-100'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
            </ActionIconButton>

            {box.edgeDock && (
              <ActionIconButton
                tip="取消贴边，固定展开到桌面"
                onClick={() => {
                  clearEdgeTimers()
                  onUndockEdge?.()
                }}
                className="rounded p-1 text-sky-400 opacity-85 hover:bg-sky-500/20 hover:opacity-100"
              >
                <PinOff className="h-3.5 w-3.5" />
              </ActionIconButton>
            )}

            <ActionIconButton
              tip={
                box.edgeDock
                  ? '立即折回屏幕边缘（移开鼠标也会自动收起）'
                  : '卷帘收起为标题栏（也可双击标题栏）'
              }
              onClick={() => {
                if (box.edgeDock) {
                  clearEdgeTimers()
                  onEdgePeekChange?.(false)
                } else {
                  window.deskflow.updateIconBox(box.id, { collapsed: true })
                }
              }}
              className="rounded p-1 opacity-70 hover:bg-slate-500/15 hover:opacity-100"
            >
              {box.edgeDock === 'left' ? (
                <ChevronLeft className="h-3.5 w-3.5" />
              ) : box.edgeDock === 'right' ? (
                <ChevronRight className="h-3.5 w-3.5" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" />
              )}
            </ActionIconButton>
          </div>
        </div>

        {/* 盒内实时搜索框 */}
        {searchOpen && (
          <div className="flex items-center gap-1">
            <input
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="输入关键词快速过滤..."
              className={`min-w-0 flex-1 rounded-lg border px-2 py-1 text-[11px] outline-none ${
                isLight
                  ? 'border-slate-900/15 bg-white/80 text-slate-900 placeholder:text-slate-400'
                  : 'border-white/15 bg-black/25 text-slate-100 placeholder:text-slate-400'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="rounded p-1 opacity-65 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        )}

        {/* 添加菜单浮层 */}
        {addMenuOpen && (
          <div
            className={`rounded-xl border p-2 text-[11px] ${
              isLight
                ? 'border-slate-900/12 bg-white/95 text-slate-800'
                : 'border-white/15 bg-slate-900/95 text-slate-100'
            }`}
          >
            <div className="mb-1.5 flex items-center justify-between opacity-75">
              <span>
                {box.mode === 'folder-portal' ? '更换本地映射文件夹' : '向收纳盒添加图标（也可直接拖入文件）'}
              </span>
              <button
                type="button"
                onClick={() => setAddMenuOpen(false)}
                className="rounded p-0.5 hover:bg-slate-500/20"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1">
              {box.mode === 'custom' && (
                <button
                  type="button"
                  onClick={() => handlePickAdd('file')}
                  className="rounded-lg bg-slate-500/15 px-2 py-1 font-medium hover:bg-slate-500/25"
                >
                  + 文件 / 程序
                </button>
              )}
              <button
                type="button"
                onClick={() => handlePickAdd('folder')}
                className="rounded-lg bg-slate-500/15 px-2 py-1 font-medium hover:bg-slate-500/25"
              >
                {box.mode === 'folder-portal' ? '选择映射目录' : '+ 文件夹'}
              </button>
              {box.mode === 'custom' && (
                <>
                  <button
                    type="button"
                    onClick={() => addShellShortcut('此电脑', 'this-pc')}
                    className="rounded-lg bg-slate-500/15 px-2 py-1 font-medium hover:bg-slate-500/25"
                  >
                    + 此电脑
                  </button>
                  <button
                    type="button"
                    onClick={() => addShellShortcut('回收站', 'recycle-bin')}
                    className="rounded-lg bg-slate-500/15 px-2 py-1 font-medium hover:bg-slate-500/25"
                  >
                    + 回收站
                  </button>
                  <button
                    type="button"
                    onClick={() => addShellShortcut('下载目录', 'downloads')}
                    className="rounded-lg bg-slate-500/15 px-2 py-1 font-medium hover:bg-slate-500/25"
                  >
                    + 下载
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* 图标主体内容区 */}
        {filteredSorted.length === 0 ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 text-center text-[11px] opacity-65">
            {box.mode === 'folder-portal' ? (
              <>
                <FolderOpen className="h-6 w-6 opacity-55" />
                <span>{box.portalFolderPath ? '此目录为空或无匹配项' : '尚未选择映射文件夹'}</span>
                {!box.portalFolderPath && (
                  <button
                    type="button"
                    onClick={() => handlePickAdd('folder')}
                    style={{ color: boxColorHex }}
                    className="rounded-lg bg-slate-500/15 px-2.5 py-1 font-semibold"
                  >
                    选择要映射的文件夹
                  </button>
                )}
              </>
            ) : (
              <>
                <HardDrive className="h-6 w-6 opacity-55" />
                <span>{searchQuery ? '没有匹配的图标' : '可直接拖入桌面文件/文件夹到此收纳盒'}</span>
              </>
            )}
          </div>
        ) : box.viewMode === 'grid' ? (
          <div className="grid min-h-0 flex-1 grid-cols-4 content-start gap-1.5 overflow-auto pr-0.5">
            {filteredSorted.map((entry) => {
              const iconSrc = entry.kind === 'path' ? iconMap[entry.target] : ''
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => launchEntry(entry)}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    const rect = rootBodyRef.current?.getBoundingClientRect()
                    const x = rect ? Math.min(rect.width - 140, Math.max(4, e.clientX - rect.left)) : 12
                    const y = rect ? Math.min(rect.height - 96, Math.max(4, e.clientY - rect.top)) : 12
                    setCtxMenu({ entry, x, y })
                  }}
                  className={`ios-press group/ico flex flex-col items-center gap-1 rounded-xl p-1.5 text-center transition ${
                    isLight ? 'hover:bg-slate-900/[0.07]' : 'hover:bg-white/[0.08]'
                  }`}
                >
                  <div className="flex h-8 w-8 items-center justify-center">
                    {iconSrc ? (
                      <img
                        src={iconSrc}
                        alt={entry.name}
                        draggable={false}
                        className="h-7 w-7 object-contain transition-transform group-hover/ico:scale-105"
                      />
                    ) : (
                      renderFallbackEntryIcon(entry, boxColorHex, 'h-7 w-7')
                    )}
                  </div>
                  <span className="line-clamp-2 w-full break-all text-[10px] leading-tight">
                    {entry.name}
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          <div className="min-h-0 flex-1 space-y-1 overflow-auto pr-0.5">
            {filteredSorted.map((entry) => {
              const iconSrc = entry.kind === 'path' ? iconMap[entry.target] : ''
              return (
                <div
                  key={entry.id}
                  onClick={() => launchEntry(entry)}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    const rect = rootBodyRef.current?.getBoundingClientRect()
                    const x = rect ? Math.min(rect.width - 140, Math.max(4, e.clientX - rect.left)) : 12
                    const y = rect ? Math.min(rect.height - 96, Math.max(4, e.clientY - rect.top)) : 12
                    setCtxMenu({ entry, x, y })
                  }}
                  className={`ios-press flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition ${
                    isLight ? 'hover:bg-slate-900/[0.06]' : 'hover:bg-white/[0.08]'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    {iconSrc ? (
                      <img
                        src={iconSrc}
                        alt={entry.name}
                        draggable={false}
                        className="h-4 w-4 shrink-0 object-contain"
                      />
                    ) : (
                      renderFallbackEntryIcon(entry, boxColorHex, 'h-4 w-4 shrink-0')
                    )}
                    <span className="truncate font-medium">{entry.name}</span>
                  </div>
                  {box.mode === 'custom' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        removeCustomEntry(entry.id)
                      }}
                      className="rounded p-0.5 opacity-45 hover:bg-rose-500/20 hover:text-rose-400 hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* 拖近屏幕边缘吸附自动折叠提示浮层 */}
        {dragEdgeHint && (
          <div className="pointer-events-none absolute inset-x-2 bottom-2 z-30 flex items-center justify-center">
            <span
              style={{
                borderColor: `rgba(${boxRgb}, 0.65)`,
                backgroundColor: isLight ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.92)',
                color: boxColorHex
              }}
              className="rounded-full border px-3 py-1 text-[11px] font-bold"
            >
              松手贴靠{dragEdgeHint === 'top' ? '顶' : dragEdgeHint === 'left' ? '左' : '右'}边自动折叠
            </span>
          </div>
        )}

        {/* 拖入提示遮罩 */}
        {dragOver && box.mode === 'custom' && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-lg border-2 border-dashed border-cyan-400 bg-cyan-500/15 text-xs font-bold text-cyan-200 backdrop-blur-[1px]">
            松手即收纳到此盒子
          </div>
        )}

        {/* 右键菜单浮层 */}
        {ctxMenu && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            style={{ left: `${ctxMenu.x}px`, top: `${ctxMenu.y}px` }}
            className={`ios-pop-in absolute z-40 w-36 rounded-xl border p-1 text-[11px] shadow-xl ${
              isLight
                ? 'border-slate-300 bg-white/98 text-slate-800'
                : 'border-white/15 bg-slate-900/98 text-slate-100'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                const targetEntry = ctxMenu.entry
                setCtxMenu(null)
                launchEntry(targetEntry)
              }}
              className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left hover:bg-sky-500/20"
            >
              <ExternalLink className="h-3 w-3" />
              打开
            </button>
            {ctxMenu.entry.kind === 'path' && (
              <button
                type="button"
                onClick={() => {
                  const p = ctxMenu.entry.target
                  setCtxMenu(null)
                  window.deskflow.revealInExplorer(p)
                }}
                className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left hover:bg-sky-500/20"
              >
                <FolderOpen className="h-3 w-3" />
                打开所在位置
              </button>
            )}
            {box.mode === 'custom' && (
              <button
                type="button"
                onClick={() => removeCustomEntry(ctxMenu.entry.id)}
                className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-rose-400 hover:bg-rose-500/20"
              >
                <Trash2 className="h-3 w-3" />
                移出收纳盒
              </button>
            )}
          </div>
        )}
      </div>
    </WidgetShell>
  )
}

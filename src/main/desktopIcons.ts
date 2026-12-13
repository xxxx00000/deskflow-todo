import { app, shell } from 'electron'
import { spawn } from 'child_process'
import { existsSync, readdirSync, statSync } from 'fs'
import { basename, extname, join } from 'path'
import type { DesktopScannedEntry, ShellSpecialKind } from '@shared/types'

const iconCache = new Map<string, string>()

const APP_EXTENSIONS = new Set(['.lnk', '.exe', '.url', '.bat', '.cmd', '.msi', '.appref-ms'])
const SKIP_FILENAMES = new Set(['desktop.ini', 'thumbs.db', '.ds_store'])

/** 提取文件或快捷方式对应的真实 Windows 高清图标（带缓存） */
export async function getFileIconDataUrl(targetPath: string): Promise<string> {
  if (!targetPath) return ''
  const key = targetPath.toLowerCase()
  const cached = iconCache.get(key)
  if (cached !== undefined) return cached

  try {
    if (!existsSync(targetPath)) {
      return ''
    }
    const iconImg = await app.getFileIcon(targetPath, { size: 'normal' })
    const dataUrl = iconImg.isEmpty() ? '' : iconImg.toDataURL()
    if (iconCache.size > 400) {
      iconCache.clear()
    }
    iconCache.set(key, dataUrl)
    return dataUrl
  } catch {
    return ''
  }
}

export async function resolveIconsForTargets(targets: string[]): Promise<Record<string, string>> {
  const result: Record<string, string> = {}
  const unique = [...new Set(targets.filter(Boolean))]
  await Promise.all(
    unique.map(async (targetPath) => {
      const url = await getFileIconDataUrl(targetPath)
      if (url) result[targetPath] = url
    })
  )
  return result
}

function formatDisplayName(rawName: string, isDir: boolean, ext: string): string {
  if (!isDir && (ext === '.lnk' || ext === '.url')) {
    return rawName.slice(0, rawName.length - ext.length)
  }
  return rawName
}

/** 扫描任意本地目录，提取文件/目录并生成图标缓存（Folder Portal 实时视图使用） */
export async function scanFolderEntries(folderPath: string): Promise<DesktopScannedEntry[]> {
  if (!folderPath || !existsSync(folderPath)) return []
  let dirEntries
  try {
    dirEntries = readdirSync(folderPath, { withFileTypes: true })
  } catch {
    return []
  }

  const collected: DesktopScannedEntry[] = []
  for (const dirent of dirEntries) {
    const rawName = dirent.name
    const lower = rawName.toLowerCase()
    if (SKIP_FILENAMES.has(lower) || rawName.startsWith('~$') || rawName.startsWith('.')) {
      continue
    }
    const fullPath = join(folderPath, rawName)
    let isDir = dirent.isDirectory()
    let mtimeMs = 0
    try {
      const st = statSync(fullPath)
      isDir = st.isDirectory()
      mtimeMs = st.mtimeMs
    } catch {
      continue
    }
    const ext = isDir ? '' : extname(rawName).toLowerCase()
    const itemType: DesktopScannedEntry['itemType'] = isDir
      ? 'folder'
      : APP_EXTENSIONS.has(ext)
        ? 'app'
        : 'file'

    collected.push({
      name: formatDisplayName(rawName, isDir, ext),
      target: fullPath,
      itemType,
      kind: 'path',
      ext,
      mtimeMs
    })
  }

  await Promise.all(
    collected.map(async (item) => {
      if (item.itemType !== 'folder') {
        item.iconDataUrl = await getFileIconDataUrl(item.target)
      }
    })
  )

  return collected.sort((a, b) => {
    const order = { shell: 0, app: 1, folder: 2, file: 3 }
    if (order[a.itemType] !== order[b.itemType]) {
      return order[a.itemType] - order[b.itemType]
    }
    return a.name.localeCompare(b.name, 'zh-CN')
  })
}

/** 一键扫描系统「用户桌面 + 公共桌面」，智能分为常用软件与系统/文件夹/文档三大类（零改动原桌面文件） */
export async function scanSystemDesktop(): Promise<{
  apps: DesktopScannedEntry[]
  folders: DesktopScannedEntry[]
  files: DesktopScannedEntry[]
}> {
  const userDesktop = app.getPath('desktop')
  const publicDesktop = process.env.PUBLIC
    ? join(process.env.PUBLIC, 'Desktop')
    : 'C:\\Users\\Public\\Desktop'

  const userEntries = await scanFolderEntries(userDesktop)
  const publicEntries =
    publicDesktop.toLowerCase() !== userDesktop.toLowerCase()
      ? await scanFolderEntries(publicDesktop)
      : []

  const merged: DesktopScannedEntry[] = []
  const seenKey = new Set<string>()
  for (const item of [...userEntries, ...publicEntries]) {
    const dedupKey = `${item.itemType}:${item.name.toLowerCase()}`
    if (seenKey.has(dedupKey)) continue
    seenKey.add(dedupKey)
    merged.push(item)
  }

  const apps: DesktopScannedEntry[] = [
    {
      name: '此电脑',
      target: 'this-pc',
      itemType: 'shell',
      kind: 'shell',
      ext: '',
      mtimeMs: Date.now()
    },
    {
      name: '回收站',
      target: 'recycle-bin',
      itemType: 'shell',
      kind: 'shell',
      ext: '',
      mtimeMs: Date.now()
    },
    ...merged.filter((i) => i.itemType === 'app')
  ]
  const folders = merged.filter((i) => i.itemType === 'folder')
  const files = merged.filter((i) => i.itemType === 'file')

  return { apps, folders, files }
}

/** 打开收纳盒中的文件、软件、网址或系统特殊图标（此电脑 / 回收站等） */
export async function openIconBoxEntry(
  kind: 'path' | 'url' | 'shell',
  target: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    if (kind === 'url') {
      if (!/^https?:\/\//i.test(target)) return { ok: false, error: '无效网址' }
      await shell.openExternal(target)
      return { ok: true }
    }
    if (kind === 'shell') {
      const special = target as ShellSpecialKind
      if (special === 'downloads') {
        const err = await shell.openPath(app.getPath('downloads'))
        return { ok: !err, error: err || undefined }
      }
      if (special === 'documents') {
        const err = await shell.openPath(app.getPath('documents'))
        return { ok: !err, error: err || undefined }
      }
      const shellUri =
        special === 'recycle-bin'
          ? 'shell:RecycleBinFolder'
          : special === 'control-panel'
            ? 'shell:ControlPanelFolder'
            : 'shell:MyComputerFolder'
      spawn('explorer.exe', [shellUri], {
        detached: true,
        stdio: 'ignore',
        windowsHide: false
      }).unref()
      return { ok: true }
    }
    const err = await shell.openPath(target)
    return { ok: !err, error: err || undefined }
  } catch (err) {
    return { ok: false, error: String(err) }
  }
}

export function revealInExplorer(targetPath: string): void {
  if (targetPath && existsSync(targetPath)) {
    shell.showItemInFolder(targetPath)
  }
}

export function classifyPathMetadata(targetPath: string): {
  name: string
  itemType: 'app' | 'folder' | 'file'
  mtimeMs: number
} {
  let isDir = false
  let mtimeMs = Date.now()
  try {
    const st = statSync(targetPath)
    isDir = st.isDirectory()
    mtimeMs = st.mtimeMs
  } catch {
    // ignore stat errors
  }
  const rawName = basename(targetPath) || targetPath
  const ext = isDir ? '' : extname(rawName).toLowerCase()
  const itemType = isDir ? 'folder' : APP_EXTENSIONS.has(ext) ? 'app' : 'file'
  return {
    name: formatDisplayName(rawName, isDir, ext),
    itemType,
    mtimeMs
  }
}

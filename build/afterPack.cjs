const fs = require('fs')
const path = require('path')

function pruneNonWin64Koffi(dir) {
  if (!fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const full = path.join(dir, entry.name)
    if (
      entry.name === 'koffi' &&
      path.basename(path.dirname(dir)) === 'koffi' &&
      path.basename(dir) === 'build'
    ) {
      // dir ends with .../koffi/build and entry is koffi -> Keep only win32_x64/koffi.node
      for (const target of fs.readdirSync(full, { withFileTypes: true })) {
        const targetPath = path.join(full, target.name)
        if (target.name !== 'win32_x64') {
          fs.rmSync(targetPath, { recursive: true, force: true })
        }
      }
      continue
    }
    pruneNonWin64Koffi(full)
  }
}

exports.default = async function afterPack(context) {
  const unpackedDir = path.join(context.appOutDir, 'resources', 'app.asar.unpacked')
  pruneNonWin64Koffi(unpackedDir)

  const chromiumLicenses = path.join(context.appOutDir, 'LICENSES.chromium.html')
  if (fs.existsSync(chromiumLicenses)) {
    fs.rmSync(chromiumLicenses, { force: true })
  }
}

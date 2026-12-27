// Paste into script.google.com, change SECRET, then Deploy > New deployment > Web app
// Execute as: Me. Who has access: Anyone. Do this once per Google account.
const SECRET = 'change-this-password'

function doPost (e) {
  const body = JSON.parse(e.postData.contents)
  if (body.secret !== SECRET) return ContentService.createTextOutput('denied')
  // under 100 MB free: tell the bot to use the next Drive
  if (DriveApp.getStorageLimit() - DriveApp.getStorageUsed() < 100 * 1024 * 1024) return ContentService.createTextOutput('full')
  const found = DriveApp.getFoldersByName('SoldanBot')
  const folder = found.hasNext() ? found.next() : DriveApp.createFolder('SoldanBot')
  const old = folder.getFilesByName(body.name)
  if (old.hasNext()) old.next().setContent(body.content)
  else folder.createFile(body.name, body.content)
  return ContentService.createTextOutput('ok')
}

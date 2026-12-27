// Paste into script.google.com, change SECRET, then Deploy > New deployment > Web app
// Execute as: Me. Who has access: Anyone.
const SECRET = 'change-this-password'

function doPost (e) {
  const body = JSON.parse(e.postData.contents)
  if (body.secret !== SECRET) return ContentService.createTextOutput('denied')
  const found = DriveApp.getFoldersByName('SoldanBot')
  const folder = found.hasNext() ? found.next() : DriveApp.createFolder('SoldanBot')
  const old = folder.getFilesByName(body.name)
  if (old.hasNext()) old.next().setContent(body.content)
  else folder.createFile(body.name, body.content)
  return ContentService.createTextOutput('ok')
}

const { app, BrowserWindow } = require('electron')

let win

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => win?.focus())
  app.whenReady().then(() => {
    win = new BrowserWindow({
      fullscreen: true,
      autoHideMenuBar: true,
      backgroundColor: '#000000',
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false
      }
    })
    win.removeMenu()
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', e => e.preventDefault())
    win.loadFile('index.html')
  })
}

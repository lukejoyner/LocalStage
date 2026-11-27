const { app, BrowserWindow, shell } = require('electron');
const { spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');
const http = require('node:http');

let serverProcess = null;
let mainWindow = null;
const port = 4177;

function waitForServer(attempts = 80) {
  return new Promise((resolve, reject) => {
    const check = () => {
      const request = http.get(`http://127.0.0.1:${port}/api/v1/health`, (response) => {
        response.resume();
        if (response.statusCode === 200) return resolve();
        return retry();
      });
      request.on('error', retry);
      request.setTimeout(1000, () => {
        request.destroy();
        retry();
      });
    };

    let remaining = attempts;
    const retry = () => {
      remaining -= 1;
      if (remaining <= 0) return reject(new Error('Local Stage API did not start'));
      setTimeout(check, 100);
    };

    check();
  });
}

function startServer() {
  const isPackaged = app.isPackaged;
  const resourceRoot = isPackaged ? path.join(process.resourcesPath, 'app') : path.resolve(__dirname, '../..');
  const serverScript = isPackaged
    ? path.join(resourceRoot, 'api', 'server.js')
    : path.resolve(resourceRoot, 'apps/api/dist/server.js');
  const webDirectory = isPackaged
    ? path.join(resourceRoot, 'web', 'dist')
    : path.resolve(resourceRoot, 'apps/web/dist');

  if (!existsSync(serverScript)) throw new Error(`Server entry was not found: ${serverScript}`);

  const environment = {
    ...process.env,
    PORT: String(port),
    WEB_ORIGIN: `http://127.0.0.1:${port}`,
    DATABASE_PATH: path.join(app.getPath('userData'), 'stageplot.db'),
    STAGEPLOT_WEB_DIR: webDirectory,
    ELECTRON_RUN_AS_NODE: '1'
  };

  serverProcess = spawn(process.execPath, [serverScript], {
    env: environment,
    stdio: ['ignore', 'pipe', 'pipe'],
    cwd: resourceRoot
  });

  serverProcess.stdout?.on('data', (data) => console.log(String(data).trim()));
  serverProcess.stderr?.on('data', (data) => console.error(String(data).trim()));
}

async function createWindow() {
  startServer();
  await waitForServer();

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'Local Stage',
    icon: path.join(__dirname, 'local-stage.ico'),
    backgroundColor: '#101318',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  await mainWindow.loadURL(`http://127.0.0.1:${port}`);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => { mainWindow = null; });
}

app.on('ready', () => {
  createWindow().catch((error) => {
    console.error(error);
    app.quit();
  });
});

app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => {
  if (serverProcess && !serverProcess.killed) serverProcess.kill();
});

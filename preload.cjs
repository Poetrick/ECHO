const { contextBridge, ipcRenderer, webUtils } = require("electron");
contextBridge.exposeInMainWorld("echo", {
  call: (op, a) => ipcRenderer.invoke("echo", op, a),
  drop: (files) =>
    ipcRenderer.invoke(
      "echo",
      "drop",
      files.map((f) => webUtils.getPathForFile(f)),
    ),
  on: (cb) => ipcRenderer.on("event", (_, ...args) => cb(...args)),
});

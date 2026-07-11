const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("chessHarness", {
	checkCodex: () => ipcRenderer.invoke("codex:status"),
	requestMove: (input) => ipcRenderer.invoke("codex:move", input),
});

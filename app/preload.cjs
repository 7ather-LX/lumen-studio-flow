"use strict";

const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("flow", {
  version: () => ipcRenderer.invoke("flow:version"),
  visionPick: () => ipcRenderer.invoke("flow:vision:pick"),
  visionDescribe: (payload) => ipcRenderer.invoke("flow:vision:describe", payload),
  visionPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file) || "";
    } catch {
      return "";
    }
  },
  getConfig: () => ipcRenderer.invoke("flow:config:get"),
  setConfig: (patch) => ipcRenderer.invoke("flow:config:set", patch),
  health: () => ipcRenderer.invoke("flow:health"),
  models: () => ipcRenderer.invoke("flow:models"),
  ingestTraining: (payload) => ipcRenderer.invoke("flow:training:ingest", payload),
  previewWorkflow: (payload) => ipcRenderer.invoke("flow:workflow:preview", payload),
  listReferences: () => ipcRenderer.invoke("flow:references:list"),
  addReference: (payload) => ipcRenderer.invoke("flow:references:add", payload),
  readReferenceData: (payload) => ipcRenderer.invoke("flow:references:data", payload),
  removeReference: (payload) => ipcRenderer.invoke("flow:references:remove", payload),
  setReferenceCategory: (payload) => ipcRenderer.invoke("flow:references:set-category", payload),
  openReferences: () => ipcRenderer.invoke("flow:references:open"),
  cropReferenceSingle: (payload) => ipcRenderer.invoke("flow:references:crop-single", payload),
  openTutorial: (anchor) => ipcRenderer.invoke("flow:tutorial:open", anchor),
  start: () => ipcRenderer.invoke("flow:start"),
  llmStatus: () => ipcRenderer.invoke("flow:llm:status"),
  startLlm: () => ipcRenderer.invoke("flow:llm:start"),
  setupLocalAi: () => ipcRenderer.invoke("flow:llm:setup"),
  checkRuntime: () => ipcRenderer.invoke("flow:runtime:check"),
  installRuntime: (payload) => ipcRenderer.invoke("flow:runtime:install", payload),
  stylePacksList: () => ipcRenderer.invoke("flow:stylepacks:list"),
  installStylePacks: (payload) => ipcRenderer.invoke("flow:stylepacks:install", payload),
  onStylePackLog: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on("flow:stylepacks:log", listener);
    return () => ipcRenderer.removeListener("flow:stylepacks:log", listener);
  },
  cancelRuntime: () => ipcRenderer.invoke("flow:runtime:cancel"),
  pickArchive: () => ipcRenderer.invoke("flow:dialog:pick-archive"),
  useExistingComfy: (payload) => ipcRenderer.invoke("flow:runtime:use-existing", payload),
  pickFolder: (payload) => ipcRenderer.invoke("flow:dialog:pick-folder", payload),
  onRuntimeLog: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on("flow:runtime:log", listener);
    return () => ipcRenderer.removeListener("flow:runtime:log", listener);
  },
  stopLlm: () => ipcRenderer.invoke("flow:llm:stop"),
  llmChat: (payload) => ipcRenderer.invoke("flow:llm:chat", payload),
  cancel: () => ipcRenderer.invoke("flow:cancel"),
  appearanceList: () => ipcRenderer.invoke("flow:character:appearance:list"),
  appearanceSet: (payload) => ipcRenderer.invoke("flow:character:appearance:set", payload),
  appearanceRemove: (payload) => ipcRenderer.invoke("flow:character:appearance:remove", payload),
  llmResolveTag: (payload) => ipcRenderer.invoke("flow:llm:resolve-tag", payload),
  llmTranslateVision: (payload) => ipcRenderer.invoke("flow:llm:translate-vision", payload),
  generate: (payload) => ipcRenderer.invoke("flow:generate", payload),
  chooseDir: () => ipcRenderer.invoke("flow:choose-dir"),
  listOutputs: (payload) => ipcRenderer.invoke("flow:list-outputs", payload),
  hiddenList: () => ipcRenderer.invoke("flow:hidden:list"),
  hiddenSet: (payload) => ipcRenderer.invoke("flow:hidden:set", payload),
  workNotesLoad: () => ipcRenderer.invoke("flow:work-notes:load"),
  workNotesSave: (payload) => ipcRenderer.invoke("flow:work-notes:save", payload),
  storyList: () => ipcRenderer.invoke("flow:story:list"),
  storyLoad: (id) => ipcRenderer.invoke("flow:story:load", id),
  storySave: (project) => ipcRenderer.invoke("flow:story:save", project),
  storyDelete: (id) => ipcRenderer.invoke("flow:story:delete", id),
  storyExport: (id) => ipcRenderer.invoke("flow:story:export", id),
  storyImport: (text) => ipcRenderer.invoke("flow:story:import", text),
  storyImage: (file) => ipcRenderer.invoke("flow:story:image", file),
  storyImageExists: (file) => ipcRenderer.invoke("flow:story:image-exists", file),
  storySaveIllustration: (payload) => ipcRenderer.invoke("flow:story:save-illustration", payload),
  storyDeleteCandidates: (payload) => ipcRenderer.invoke("flow:story:delete-candidates", payload),
  storyPickExtras: (projectId) => ipcRenderer.invoke("flow:story:pick-extras", { projectId }),
  storyRemoveExtra: (payload) => ipcRenderer.invoke("flow:story:remove-extra", payload),
  galleryOrderSet: (payload) => ipcRenderer.invoke("flow:gallery-order:set", payload),
  galleryOrderMove: (payload) => ipcRenderer.invoke("flow:gallery-order:move", payload),
  startFileDrag: (paths) => ipcRenderer.send("flow:files:start-drag", paths),
  lastDragInfo: () => ipcRenderer.invoke("flow:files:last-drag"),
  companionStatus: () => ipcRenderer.invoke("flow:companion:status"),
  companionStart: () => ipcRenderer.invoke("flow:companion:start"),
  companionRetryTunnel: () => ipcRenderer.invoke("flow:companion:retry-tunnel"),
  companionStop: () => ipcRenderer.invoke("flow:companion:stop"),
  upscale: (payload) => ipcRenderer.invoke("flow:upscale", payload),
  upscaleInfo: () => ipcRenderer.invoke("flow:upscale:info"),
  upscaleInstallModels: () => ipcRenderer.invoke("flow:upscale:install"),
  upscaleOpenDir: () => ipcRenderer.invoke("flow:upscale:open-dir"),
  deleteOutput: (payload) => ipcRenderer.invoke("flow:delete-output", payload),
  reveal: (target) => ipcRenderer.invoke("flow:reveal", target),
  openExternal: (url) => ipcRenderer.invoke("flow:open-external", url),
  onLlmToken: (handler) => {
    const listener = (_event, payload) => handler(payload);
    ipcRenderer.on("flow:llm:token", listener);
    return () => ipcRenderer.removeListener("flow:llm:token", listener);
  },
  onProgress: (handler) => {
    const listener = (_event, payload) => handler(payload);
    ipcRenderer.on("flow:progress", listener);
    return () => ipcRenderer.removeListener("flow:progress", listener);
  },
});

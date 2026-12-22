'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('waqfa', {
  lock: (name, ...a) => ipcRenderer.invoke('lock:' + name, ...a),
  home: (name, ...a) => ipcRenderer.invoke('home:' + name, ...a),
  card: (name, v) => ipcRenderer.invoke('card:' + name, v),
  wall: () => ipcRenderer.invoke('wall:view'),
  show: (name) => ipcRenderer.invoke('show:' + name),
  note: (name) => ipcRenderer.invoke('note:' + name),
  on: (name, fn) => { if (['lock', 'changed', 'ask', 'wall'].includes(name)) ipcRenderer.on(name, (_, v) => fn(v)); },
});

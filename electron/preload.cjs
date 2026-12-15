const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('simlaporDesktop', {
  isDesktop: true,
  platform: process.platform,
});

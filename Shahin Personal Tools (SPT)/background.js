chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'applyProxy') {
    chrome.proxy.settings.set({ value: request.config, scope: 'regular' }, () => {
      sendResponse({ success: true });
    });
    return true;
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  const { proxyMode, customProxyConfig } = await chrome.storage.local.get(['proxyMode', 'customProxyConfig']);
  let config = { mode: 'direct' };
  if (proxyMode === 'system') config = { mode: 'system' };
  else if (proxyMode === 'custom' && customProxyConfig) {
    try { config = JSON.parse(customProxyConfig); } catch (e) {}
  }
  chrome.proxy.settings.set({ value: config, scope: 'regular' });
});
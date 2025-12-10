function escapeHtml(text) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  return text.replace(/[&<>"']/g, m => map[m]);
}

let currentMode = 'release'; 

document.addEventListener('DOMContentLoaded', async () => {
  
  const saved = await chrome.storage.local.get(['proxyMode', 'customProxyConfig']);
  currentMode = saved.proxyMode || 'release';
  const customJson = saved.customProxyConfig || JSON.stringify({
    mode: "fixed_servers",
    rules: { singleProxy: { scheme: "http", host: "127.0.0.1", port: 8080 } }
  }, null, 2);

  document.getElementById('proxyJson').value = customJson;
  const radio = document.querySelector(`input[name="mode"][value="${currentMode}"]`);
  if (radio) radio.checked = true;
  toggleProxyTextarea();

  
  document.querySelectorAll('input[name="mode"]').forEach(radio => {
    radio.addEventListener('change', () => applyProxyMode(radio.value));
  });

  
  document.getElementById('fetchNetwork').addEventListener('click', fetchNetworkInfo);
  document.getElementById('load_tabs').addEventListener('click', loadAllTabs);
  document.getElementById('Group').addEventListener('click', groupByKeyword);
  document.getElementById('Group_Ungroups').addEventListener('click', groupUngroupedTabs);
  document.getElementById('groupAll').addEventListener('click', groupAllTabs);
  document.getElementById('openDashboard').addEventListener('click', openDashboard);
  document.getElementById('discard').addEventListener('click', discardAllTabs);
  document.getElementById('down').addEventListener('click', downloadTabList);
  document.getElementById('input-text').addEventListener('input', filterTabsPreview);

  
  document.getElementById('aboutBtn').addEventListener('click', () => {
    document.getElementById('aboutModal').style.display = 'block';
  });

  document.querySelector('.close').addEventListener('click', () => {
    document.getElementById('aboutModal').style.display = 'none';
  });

  window.addEventListener('click', (event) => {
    const modal = document.getElementById('aboutModal');
    if (event.target === modal) {
      modal.style.display = 'none';
    }
  });
});


function toggleProxyTextarea() {
  document.getElementById('proxyJson').classList.toggle('visible', currentMode === 'custom');
}

async function applyProxyMode(mode) {
  currentMode = mode;
  toggleProxyTextarea();

  
  if (mode === 'release') {
    await chrome.proxy.settings.clear({ scope: 'regular' });
    await chrome.storage.local.set({ proxyMode: 'release' });
    return;
  }

  let config;
  if (mode === 'direct') {
    config = { mode: 'direct' };
  } else if (mode === 'system') {
    config = { mode: 'system' };
  } else if (mode === 'custom') {
    try {
      config = JSON.parse(document.getElementById('proxyJson').value);
      if (config.mode !== 'fixed_servers') throw new Error();
    } catch (e) {
      alert('⚠️ Invalid proxy JSON. Switching to Direct mode.');
      return applyProxyMode('direct');
    }
  }

  await chrome.storage.local.set({
    proxyMode: mode,
    customProxyConfig: mode === 'custom' ? document.getElementById('proxyJson').value : null
  });

  chrome.runtime.sendMessage({ action: 'applyProxy', config });
}


async function fetchNetworkInfo() {
  const btn = document.getElementById('fetchNetwork');
  const infoDiv = document.getElementById('network-details');
  btn.disabled = true;
  btn.textContent = 'Fetching...';
  infoDiv.innerHTML = '<em>Contacting Cloudflare...</em>';

  try {
    const res = await fetch('https:
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const text = await res.text();
    const lines = text.trim().split('\n');

    const data = {};
    lines.forEach(line => {
      const idx = line.indexOf('=');
      if (idx > 0) {
        const key = line.substring(0, idx);
        const value = line.substring(idx + 1);
        data[key] = value;
      }
    });

    const countryNames = {
      'IR': 'Iran', 'US': 'United States', 'GB': 'United Kingdom', 'DE': 'Germany',
      'FR': 'France', 'CA': 'Canada', 'AU': 'Australia', 'IN': 'India',
      'BR': 'Brazil', 'RU': 'Russia', 'CN': 'China', 'JP': 'Japan',
      'KR': 'South Korea', 'IT': 'Italy', 'ES': 'Spain', 'NL': 'Netherlands',
      'SE': 'Sweden', 'NO': 'Norway', 'FI': 'Finland', 'DK': 'Denmark',
      'SG': 'Singapore', 'AE': 'United Arab Emirates', 'TR': 'Turkey', 'ZA': 'South Africa'
    };

    const ip = data.ip || '—';
    const locCode = data.loc || '—';
    const locName = locCode !== '—' ? (countryNames[locCode] || locCode) : '—';

    let html = `<div style="margin-bottom:12px;"><strong>IP:</strong> ${ip}<br><strong>Location:</strong> ${locName}</div>`;
    html += '<div style="font-family: monospace; font-size:12px; color:#ccc; line-height:1.4;">';
    html += lines.map(line => `<div>${escapeHtml(line)}</div>`).join('');
    html += '</div>';

    infoDiv.innerHTML = html;
  } catch (e) {
    console.error('Network error:', e);
    infoDiv.innerHTML = `❌ Failed to fetch.<br><small>${e.message || 'Check connection'}</small>`;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Refresh Network Info';
  }
}


async function loadAllTabs() {
  const tabs = await chrome.tabs.query({});
  renderTabList(tabs);
}

async function filterTabsPreview() {
  const keyword = document.getElementById('input-text').value.trim().toLowerCase();
  if (!keyword) return document.getElementById('tab-list').innerHTML = '';
  const tabs = await chrome.tabs.query({});
  const matches = tabs.filter(tab =>
    (tab.title?.toLowerCase().includes(keyword)) ||
    (tab.url?.toLowerCase().includes(keyword))
  );
  renderTabList(matches);
}

function renderTabList(tabs) {
  const el = document.getElementById('tab-list');
  if (tabs.length === 0) {
    el.innerHTML = '<em>No tabs found</em>';
    return;
  }
  el.innerHTML = tabs.map(tab =>
    `<a href="${tab.url}" target="_blank">${tab.title || tab.url}</a>`
  ).join('<br>');
}

async function groupByKeyword() {
  const kw = document.getElementById('input-text').value.trim();
  if (!kw) return alert('Enter a keyword');
  const tabs = await chrome.tabs.query({});
  const ids = tabs.filter(t =>
    t.title?.toLowerCase().includes(kw.toLowerCase()) ||
    t.url?.toLowerCase().includes(kw.toLowerCase())
  ).map(t => t.id);
  if (ids.length < 2) return alert('Need ≥2 matching tabs');
  const gid = await chrome.tabs.group({ tabIds: ids });
  await chrome.tabGroups.update(gid, { title: kw, collapsed: false });
}

async function groupUngroupedTabs() {
  const tabs = await chrome.tabs.query({ groupId: -1 });
  const ids = tabs.map(t => t.id);
  if (ids.length < 2) return alert('Need ≥2 ungrouped tabs');
  const gid = await chrome.tabs.group({ tabIds: ids });
  await chrome.tabGroups.update(gid, { title: 'Ungrouped', collapsed: false });
}

async function groupAllTabs() {
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const tabIds = tabs.map(t => t.id);
  if (tabIds.length < 2) return alert('At least 2 tabs are required to create a group.');
  const groupId = await chrome.tabs.group({ tabIds });
  await chrome.tabGroups.update(groupId, { title: 'All Tabs', collapsed: false });
}

function openDashboard() {
  chrome.tabs.create({ url: 'dashboard.html' });
}

async function discardAllTabs() {
  if (!confirm('Free memory for all tabs? (Tabs stay open)')) return;
  const tabs = await chrome.tabs.query({});
  tabs.forEach(t => chrome.tabs.discard(t.id));
}

async function downloadTabList() {
  const tabs = await chrome.tabs.query({});
  let html = `<html><head><meta charset="utf-8"><title>My Tabs</title></head><body>\n`;
  tabs.forEach(t => html += `<p><a href="${t.url}">${t.title || t.url}</a></p>\n`);
  html += '</body></html>';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  a.download = 'my_tabs.html';
  a.click();
}
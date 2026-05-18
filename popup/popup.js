// TabVault - Popup Script
// 处理用户交互、会话管理和搜索功能

// ==================== 工具函数 ====================
// [MINOR 修复] 共享工具函数（popup 无法使用 ES6 module）

function isValidUrl(url) {
  if (!url) return false;
  
  const invalidPrefixes = [
    'chrome://',
    'chrome-extension://',
    'chrome-search://',
    'about:',
    'edge://',
    'file://',
    'brave://',
    'devtools://'
  ];
  
  return !invalidPrefixes.some(prefix => url.startsWith(prefix));
}

function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatTime(dateStr) {
  if (!dateStr) return '-';
  
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now - date;
  
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes} 分钟前`;
  if (hours < 24) return `${hours} 小时前`;
  if (days < 7) return `${days} 天前`;
  
  return formatDateShort(date);
}

function formatDateShort(date) {
  const d = new Date(date);
  const pad = n => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatDate(date) {
  const d = new Date(date);
  const pad = n => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getSessionTypeLabel(type) {
  switch (type) {
    case 'auto': return '自动';
    case 'quick': return '快速';
    case 'manual': return '手动';
    default: return '手动';
  }
}

// [MINOR 修复] sendMessage 添加错误处理
async function sendMessage(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(response);
      }
    });
  });
}

// ==================== 全局状态 ====================
let sessionsData = null;
let searchQuery = '';
let isSearching = false;
let expandedSessions = new Set(); // 记录展开的会话 ID

// ==================== DOM 元素 ====================
const elements = {
  saveBtn: document.getElementById('saveBtn'),
  settingsBtn: document.getElementById('settingsBtn'),
  searchInput: document.getElementById('searchInput'),
  clearSearchBtn: document.getElementById('clearSearch'),
  sessionsList: document.getElementById('sessionsList'),
  emptyState: document.getElementById('emptyState'),
  loadingState: document.getElementById('loadingState'),
  autoSaveStatus: document.getElementById('autoSaveStatus'),
  sessionCount: document.getElementById('sessionCount'),
  toast: document.getElementById('toast')
};

// ==================== 初始化 ====================
document.addEventListener('DOMContentLoaded', async () => {
  await loadSessions();
  setupEventListeners();
});

// ==================== 加载会话数据 ====================
async function loadSessions() {
  showLoading(true);
  
  try {
    const response = await sendMessage({ action: 'getSessions' });
    
    if (response.success) {
      sessionsData = response.data;
      updateUI();
    } else {
      showToast('加载失败', 'error');
    }
  } catch (error) {
    console.error('加载会话失败:', error);
    showToast('加载失败', 'error');
  } finally {
    showLoading(false);
  }
}

// ==================== UI 更新 ====================
function updateUI() {
  updateSessionList();
  updateStatusBar();
}

function updateSessionList() {
  const sessions = sessionsData?.sessions || [];
  
  if (sessions.length === 0) {
    elements.sessionsList.innerHTML = '';
    elements.emptyState.style.display = 'block';
    return;
  }
  
  elements.emptyState.style.display = 'none';
  
  if (isSearching) {
    renderSearchResults();
  } else {
    renderSessions(sessions);
  }
}

function renderSessions(sessions) {
  elements.sessionsList.innerHTML = sessions.map(session => {
    const isExpanded = expandedSessions.has(session.id);
    const tabs = session.tabs || [];
    const maxVisibleTabs = isExpanded ? tabs.length : 5; // 展开时显示全部
    const visibleTabs = tabs.slice(0, maxVisibleTabs);
    const hiddenTabsCount = tabs.length - maxVisibleTabs;

    return `
      <div class="session-card ${isExpanded ? 'expanded' : ''}" data-id="${session.id}">
        <div class="session-main">
          <span class="session-color ${session.color || 'blue'}"></span>
          <div class="session-info">
            <div class="session-name">${escapeHtml(session.name)}</div>
            <div class="session-meta">
              ${getSessionTypeLabel(session.type)} · ${formatTime(session.createdAt)} · ${tabs.length} 个标签页
            </div>
          </div>
          <div class="session-actions">
            <button class="action-icon expand" data-action="expand" data-id="${session.id}" title="${isExpanded ? '收起' : '展开'}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="${isExpanded ? '18 15 12 9 6 15' : '6 9 12 15 18 9'}"/>
              </svg>
            </button>
            <button class="action-icon rename" data-action="rename" data-id="${session.id}" title="重命名">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
            </button>
            <button class="action-icon restore" data-action="restore" data-id="${session.id}" title="恢复">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="1 4 1 10 7 10"/>
                <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>
              </svg>
            </button>
            <button class="action-icon delete" data-action="delete" data-id="${session.id}" title="删除">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
              </svg>
            </button>
          </div>
        </div>
        <div class="session-tabs-list">
          <div class="tabs-list-header">
            ${isExpanded ? '标签页列表' : ''}
          </div>
          <div class="tabs-list-content">
            ${visibleTabs.map(tab => {
              const faviconSrc = tab.favIconUrl && (tab.favIconUrl.startsWith('https://') || tab.favIconUrl.startsWith('http://'))
                ? escapeHtml(tab.favIconUrl)
                : `chrome://favicon/${encodeURIComponent(tab.url)}`;

              return `
                <div class="tab-item" data-url="${escapeHtml(tab.url)}">
                  <img class="tab-item-favicon" src="${faviconSrc}" alt="" onerror="this.src='chrome://favicon/${encodeURIComponent(tab.url)}'">
                  <span class="tab-item-title">${escapeHtml(tab.title)}</span>
                </div>
              `;
            }).join('')}
            ${hiddenTabsCount > 0 ? `
              <div class="tabs-more" data-action="show-all" data-id="${session.id}">
                还有 ${hiddenTabsCount} 个标签页...
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function renderSearchResults() {
  if (!searchQuery.trim()) {
    isSearching = false;
    updateSessionList();
    return;
  }
  
  const sessions = sessionsData?.sessions || [];
  const results = [];
  
  const lowerQuery = searchQuery.toLowerCase();
  
  for (const session of sessions) {
    const matchedTabs = session.tabs.filter(tab =>
      tab.title?.toLowerCase().includes(lowerQuery) ||
      tab.url?.toLowerCase().includes(lowerQuery)
    );
    
    if (matchedTabs.length > 0) {
      results.push({
        session,
        matchedTabs
      });
    }
  }
  
  if (results.length === 0) {
    elements.sessionsList.innerHTML = `
      <div class="empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <circle cx="11" cy="11" r="8"/>
          <path d="M21 21l-4.35-4.35"/>
        </svg>
        <p>未找到匹配的标签页</p>
        <p class="hint">尝试其他关键词</p>
      </div>
    `;
    return;
  }
  
  elements.sessionsList.innerHTML = results.map(result => `
    <div class="search-result-card">
      <div class="search-result-header">
        来自: ${escapeHtml(result.session.name)} (${result.matchedTabs.length} 个匹配)
      </div>
      <div class="search-result-tabs">
        ${result.matchedTabs.map(tab => {
          // [MINOR 修复] 安全处理 favIconUrl
          const faviconSrc = tab.favIconUrl && (tab.favIconUrl.startsWith('https://') || tab.favIconUrl.startsWith('http://'))
            ? escapeHtml(tab.favIconUrl)
            : `chrome://favicon/${encodeURIComponent(tab.url)}`;
          
          return `
            <div class="search-result-tab" data-url="${escapeHtml(tab.url)}" data-session="${result.session.id}">
              <img class="tab-favicon" src="${faviconSrc}" alt="" onerror="this.src='chrome://favicon/${encodeURIComponent(tab.url)}'">
              <span class="tab-title">${escapeHtml(tab.title)}</span>
              <span class="tab-url">${escapeHtml(tab.url)}</span>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `).join('');
}

function updateStatusBar() {
  const autoSaveEnabled = sessionsData?.autoSaveEnabled ?? true;
  const lastAutoSave = sessionsData?.lastAutoSave;
  const sessionsCount = sessionsData?.sessions?.length || 0;
  
  elements.autoSaveStatus.innerHTML = `
    <span class="status-dot ${autoSaveEnabled ? 'active' : ''}"></span>
    自动保存：${autoSaveEnabled ? '开启' : '关闭'}
  `;
  
  elements.sessionCount.textContent = `${sessionsCount} 个会话`;
}

// ==================== 事件监听 ====================
function setupEventListeners() {
  // 保存按钮
  elements.saveBtn.addEventListener('click', handleSave);

  // 设置按钮
  elements.settingsBtn.addEventListener('click', openSettings);

  // 搜索输入
  elements.searchInput.addEventListener('input', handleSearch);
  elements.clearSearchBtn.addEventListener('click', clearSearch);

  // 会话列表操作（包含展开/收起）
  elements.sessionsList.addEventListener('click', handleSessionAction);
}

// ==================== 保存会话 ====================
async function handleSave() {
  elements.saveBtn.classList.add('loading');

  try {
    // 获取当前窗口所有标签页
    const tabs = await chrome.tabs.query({ currentWindow: true });

    // 使用统一的 URL 过滤
    const filteredTabs = tabs.filter(tab => isValidUrl(tab.url));

    if (filteredTabs.length === 0) {
      showToast('没有可保存的标签页', 'error');
      return;
    }

    // 不再使用手动输入的名称和颜色，让 AI 生成名称，使用默认颜色
    const session = {
      type: 'manual',
      tabs: filteredTabs.map(tab => ({
        url: tab.url,
        title: tab.title,
        favIconUrl: tab.favIconUrl
      }))
    };

    // saveSession 内部会调用 LLM API 生成名称，无需手动指定
    const response = await sendMessage({ action: 'saveSession', session });

    if (response.success) {
      showToast(`已保存 ${filteredTabs.length} 个标签页`, 'success');
      elements.saveBtn.classList.add('success');

      setTimeout(() => {
        elements.saveBtn.classList.remove('success');
      }, 2000);

      await loadSessions();
    } else {
      showToast(response.error || '保存失败', 'error');
    }
  } catch (error) {
    console.error('保存失败:', error);
    showToast('保存失败: ' + error.message, 'error');
  } finally {
    elements.saveBtn.classList.remove('loading');
  }
}

// ==================== 搜索功能 ====================
function handleSearch(e) {
  searchQuery = e.target.value;
  
  if (searchQuery.trim()) {
    elements.clearSearchBtn.style.display = 'flex';
    isSearching = true;
  } else {
    elements.clearSearchBtn.style.display = 'none';
    isSearching = false;
  }
  
  updateSessionList();
}

function clearSearch() {
  elements.searchInput.value = '';
  searchQuery = '';
  isSearching = false;
  elements.clearSearchBtn.style.display = 'none';
  updateSessionList();
}

// ==================== 会话操作 ====================
async function handleSessionAction(e) {
  // 处理 tab-item 点击（打开标签页）
  const tabItem = e.target.closest('.tab-item');
  if (tabItem) {
    const url = tabItem.dataset.url;
    chrome.tabs.create({ url });
    return;
  }

  // 处理搜索结果中的标签页点击
  const searchResultTab = e.target.closest('.search-result-tab');
  if (searchResultTab) {
    const url = searchResultTab.dataset.url;
    chrome.tabs.create({ url });
    return;
  }

  // 处理按钮点击
  const btn = e.target.closest('.action-icon, .tabs-more');
  if (!btn) return;

  const action = btn.dataset.action;
  const sessionId = btn.dataset.id;

  switch (action) {
    case 'expand':
      toggleExpand(sessionId);
      break;
    case 'restore':
      await restoreSession(sessionId);
      break;
    case 'delete':
      await deleteSession(sessionId);
      break;
    case 'rename':
      await renameSession(sessionId);
      break;
    case 'show-all':
      // 展开显示所有标签页
      expandedSessions.add(sessionId);
      updateSessionList();
      break;
  }
}

// ==================== 展开/收起 ====================
function toggleExpand(sessionId) {
  if (expandedSessions.has(sessionId)) {
    expandedSessions.delete(sessionId);
  } else {
    expandedSessions.add(sessionId);
  }
  updateSessionList();
}

// [MAJOR 修复] 恢复模式从设置读取
async function restoreSession(sessionId) {
  try {
    // 从设置读取恢复模式
    const restoreMode = sessionsData?.restoreMode || 'newWindow';
    
    let newWindow = true;
    if (restoreMode === 'currentWindow') {
      newWindow = false;
    } else if (restoreMode === 'ask') {
      newWindow = confirm('在新窗口打开？\n（取消则在当前窗口追加）');
    }
    
    const response = await sendMessage({
      action: 'restoreSession',
      sessionId,
      newWindow
    });
    
    if (response.success) {
      showToast('已恢复会话', 'success');
      window.close();
    } else {
      showToast(response.error || '恢复失败', 'error');
    }
  } catch (error) {
    console.error('恢复失败:', error);
    showToast('恢复失败: ' + error.message, 'error');
  }
}

async function deleteSession(sessionId) {
  if (!confirm('确定删除此会话？')) return;
  
  try {
    const response = await sendMessage({ action: 'deleteSession', sessionId });
    
    if (response.success) {
      showToast('已删除会话', 'success');
      await loadSessions();
    } else {
      showToast('删除失败', 'error');
    }
  } catch (error) {
    console.error('删除失败:', error);
    showToast('删除失败: ' + error.message, 'error');
  }
}

// [MAJOR 修复] 添加 await
async function renameSession(sessionId) {
  const session = sessionsData?.sessions?.find(s => s.id === sessionId);
  if (!session) return;
  
  const newName = prompt('请输入新名称:', session.name);
  if (!newName || newName.trim() === '') return;
  
  try {
    // [CRITICAL 修复] 添加 await
    const response = await sendMessage({
      action: 'renameSession',
      sessionId,
      newName: newName.trim()
    });
    
    if (response.success) {
      showToast('已重命名', 'success');
      await loadSessions();
    } else {
      showToast('重命名失败', 'error');
    }
  } catch (error) {
    console.error('重命名失败:', error);
    showToast('重命名失败: ' + error.message, 'error');
  }
}

// ==================== 设置页面 ====================
function openSettings() {
  chrome.runtime.openOptionsPage();
}

// ==================== UI 工具函数 ====================
function showLoading(show) {
  elements.loadingState.style.display = show ? 'block' : 'none';
  elements.sessionsList.style.display = show ? 'none' : 'flex';
}

function showToast(message, type = 'info') {
  elements.toast.textContent = message;
  elements.toast.className = `toast ${type} show`;
  
  setTimeout(() => {
    elements.toast.classList.remove('show');
  }, 3000);
}
// TabVault - Background Service Worker
// 负责自动保存、会话管理和跨设备同步

import { generateUUID, formatDate, isValidUrl, checkStorageQuota } from './src/utils.js';
import { generateSessionName, isLLMConfigured } from './src/llm-service.js';

// ==================== 常量定义 ====================
const STORAGE_KEY = 'tabSessions';
const DEFAULT_AUTO_SAVE_INTERVAL = 30; // 默认自动保存间隔（分钟）
const DEFAULT_MAX_AUTO_SAVES = 10; // 默认最多保留的自动保存会话数

// ==================== LLM 名称生成辅助函数 ====================
async function generateAINameOrFallback(tabs, defaultName, settings) {
  // API Key 从 local storage 读取（不同步到云端）
  const localData = await chrome.storage.local.get('llmApiKey');
  const mergedSettings = {
    ...settings,
    llmApiKey: localData.llmApiKey || settings.llmApiKey
  };

  // 调试日志
  console.log('LLM 配置状态:', {
    hasBaseUrl: !!mergedSettings.llmBaseUrl,
    hasApiKey: !!mergedSettings.llmApiKey,
    baseUrl: mergedSettings.llmBaseUrl,
    model: mergedSettings.llmModel
  });

  if (isLLMConfigured(mergedSettings)) {
    console.log('调用 LLM API 生成名称...');
    const aiName = await generateSessionName(tabs, mergedSettings);
    console.log('LLM 返回名称:', aiName);
    if (aiName && aiName.trim()) {
      return aiName.trim().substring(0, 100);
    }
  }
  console.log('LLM 未配置或失败，使用默认名称:', defaultName);
  return defaultName;
}

// ==================== 初始化 ====================
chrome.runtime.onInstalled.addListener(async () => {
  console.log('TabVault 已安装');
  
  // 初始化存储
  const data = await chrome.storage.local.get(STORAGE_KEY);
  if (!data[STORAGE_KEY]) {
    await chrome.storage.local.set({
      [STORAGE_KEY]: {
        sessions: [],
        autoSaveEnabled: true,
        autoSaveInterval: DEFAULT_AUTO_SAVE_INTERVAL,
        maxAutoSaves: DEFAULT_MAX_AUTO_SAVES,
        restoreMode: 'newWindow',
        lastAutoSave: null
      }
    });
  }
  
  // 设置自动保存定时器
  await setupAutoSave();
});

// ==================== 自动保存功能 ====================
async function setupAutoSave() {
  // 从设置读取间隔
  const data = await chrome.storage.local.get(STORAGE_KEY);
  const interval = data[STORAGE_KEY]?.autoSaveInterval || DEFAULT_AUTO_SAVE_INTERVAL;
  
  // 创建定时器
  chrome.alarms.create('autoSave', {
    periodInMinutes: interval
  });
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'autoSave') {
    const settings = await chrome.storage.local.get(STORAGE_KEY);
    if (settings[STORAGE_KEY]?.autoSaveEnabled) {
      await performAutoSave();
    }
  }
});

// 监听设置变化，更新定时器
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area === 'sync' && changes[STORAGE_KEY]?.newValue?.autoSaveInterval) {
    const newInterval = changes[STORAGE_KEY].newValue.autoSaveInterval;
    await chrome.alarms.clear('autoSave');
    chrome.alarms.create('autoSave', {
      periodInMinutes: newInterval
    });
    console.log('自动保存间隔已更新:', newInterval, '分钟');
  }
});

async function performAutoSave() {
  try {
    // 获取所有打开的窗口和标签页
    const windows = await chrome.windows.getAll({ 
      windowTypes: ['normal'],
      populate: true 
    });
    
    if (windows.length === 0) return;
    
    // 保存所有标签页（使用统一的 URL 验证）
    const allTabs = [];
    for (const window of windows) {
      for (const tab of window.tabs) {
        if (isValidUrl(tab.url)) {
          allTabs.push({
            url: tab.url,
            title: tab.title,
            favIconUrl: tab.favIconUrl,
            windowId: window.id
          });
        }
      }
    }
    
    if (allTabs.length === 0) return;
    
    // 加载现有数据和设置
    const data = await chrome.storage.local.get(STORAGE_KEY);
    const sessions = data[STORAGE_KEY]?.sessions || [];
    const maxAutoSaves = data[STORAGE_KEY]?.maxAutoSaves || DEFAULT_MAX_AUTO_SAVES;
    const settings = data[STORAGE_KEY] || {};

    // 尝试 AI 生成名称
    const defaultName = `自动保存 ${formatDate(new Date())}`;
    const sessionName = await generateAINameOrFallback(allTabs, defaultName, settings);

    // 创建自动保存会话
    const autoSession = {
      id: generateUUID(),
      name: sessionName,
      color: 'grey',
      createdAt: new Date().toISOString(),
      type: 'auto',
      tabs: allTabs
    };
    
    // 移除旧的自动保存（保留最新的 maxAutoSaves 个）
    const autoSessions = sessions.filter(s => s.type === 'auto');
    const manualSessions = sessions.filter(s => s.type !== 'auto');
    
    autoSessions.unshift(autoSession);
    while (autoSessions.length > maxAutoSaves) {
      autoSessions.pop();
    }
    
    // 构建新数据
    const newData = {
      ...data[STORAGE_KEY],
      sessions: [...manualSessions, ...autoSessions],
      lastAutoSave: new Date().toISOString()
    };
    
    // 检查存储配额
    try {
      await checkStorageQuota(newData);
    } catch (quotaError) {
      console.warn('存储配额警告:', quotaError.message);
      // 自动清理最旧的会话
      if (autoSessions.length > 5) {
        autoSessions.splice(5);
      }
      newData.sessions = [...manualSessions, ...autoSessions];
    }
    
    // 保存更新后的会话列表
    await chrome.storage.local.set({
      [STORAGE_KEY]: newData
    });
    
    console.log('自动保存完成:', autoSession.name, '共', allTabs.length, '个标签页');
  } catch (error) {
    console.error('自动保存失败:', error);
  }
}

// ==================== 快捷键命令 ====================
chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'quick-save') {
    await quickSaveCurrentWindow();
  } else if (command === 'quick-restore') {
    await quickRestoreLastSession();
  }
});

async function quickSaveCurrentWindow() {
  try {
    const window = await chrome.windows.getCurrent({ populate: true });
    const tabs = window.tabs
      .filter(tab => isValidUrl(tab.url))
      .map(tab => ({
        url: tab.url,
        title: tab.title,
        favIconUrl: tab.favIconUrl
      }));

    if (tabs.length === 0) {
      showNotification('保存失败', '当前窗口没有可保存的标签页');
      return;
    }

    // 获取设置并尝试 AI 生成名称
    const data = await chrome.storage.local.get(STORAGE_KEY);
    const settings = data[STORAGE_KEY] || {};
    const defaultName = `快速保存 ${formatDate(new Date())}`;
    const sessionName = await generateAINameOrFallback(tabs, defaultName, settings);

    const session = {
      id: generateUUID(),
      name: sessionName,
      color: 'blue',
      createdAt: new Date().toISOString(),
      type: 'quick',
      tabs: tabs
    };

    const sessions = data[STORAGE_KEY]?.sessions || [];
    sessions.unshift(session);

    const newData = {
      ...data[STORAGE_KEY],
      sessions: sessions
    };

    // 检查存储配额
    try {
      await checkStorageQuota(newData);
    } catch (quotaError) {
      showNotification('存储空间不足', quotaError.message);
      return;
    }

    await chrome.storage.local.set({
      [STORAGE_KEY]: newData
    });

    showNotification('保存成功', `已保存 ${tabs.length} 个标签页`);
  } catch (error) {
    console.error('快速保存失败:', error);
    showNotification('保存失败', error.message);
  }
}

async function quickRestoreLastSession() {
  try {
    const data = await chrome.storage.local.get(STORAGE_KEY);
    const sessions = data[STORAGE_KEY]?.sessions || [];
    
    if (sessions.length === 0) {
      showNotification('恢复失败', '没有可恢复的会话');
      return;
    }
    
    const lastSession = sessions[0];
    await restoreSession(lastSession.id, true);
    showNotification('恢复成功', `已在新窗口打开 ${lastSession.tabs.length} 个标签页`);
  } catch (error) {
    console.error('快速恢复失败:', error);
    showNotification('恢复失败', error.message);
  }
}

// ==================== 消息处理 ====================
// [CRITICAL 修复] handleMessage 只返回数据，由外层统一 sendResponse
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message)
    .then(response => sendResponse(response))
    .catch(error => sendResponse({ success: false, error: error.message }));
  return true; // 保持消息通道开启
});

// [修复] handleMessage 返回结果而非调用 sendResponse
async function handleMessage(message) {
  switch (message.action) {
    case 'getSessions':
      const data = await chrome.storage.local.get(STORAGE_KEY);
      return { success: true, data: data[STORAGE_KEY] };
      
    case 'saveSession':
      return await saveSession(message.session);
      
    case 'restoreSession':
      await restoreSession(message.sessionId, message.newWindow);
      return { success: true };
      
    case 'deleteSession':
      await deleteSession(message.sessionId);
      return { success: true };
      
    case 'renameSession':
      await renameSession(message.sessionId, message.newName);
      return { success: true };
      
    case 'searchTabs':
      const results = await searchTabs(message.query);
      return { success: true, results };
      
    case 'toggleAutoSave':
      await toggleAutoSave(message.enabled);
      return { success: true };
      
    case 'checkStorage':
      try {
        await checkStorageQuota(message.data);
        return { success: true, hasQuota: true };
      } catch (error) {
        return { success: true, hasQuota: false, error: error.message };
      }
      
    default:
      return { success: false, error: 'Unknown action' };
  }
}

// ==================== 会话操作 ====================
async function saveSession(session) {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  const sessions = data[STORAGE_KEY]?.sessions || [];
  const settings = data[STORAGE_KEY] || {};

  // 过滤无效 URL
  const validTabs = (session.tabs && Array.isArray(session.tabs))
    ? session.tabs.filter(tab => isValidUrl(tab.url))
    : [];

  if (validTabs.length === 0) {
    return { success: false, error: '没有有效的标签页' };
  }

  // 尝试 AI 生成名称
  const defaultName = session.name || `会话 ${formatDate(new Date())}`;
  const sessionName = await generateAINameOrFallback(validTabs, defaultName, settings);

  // 创建新会话对象
  const newSession = {
    ...session,
    id: generateUUID(),
    name: sessionName,
    createdAt: new Date().toISOString(),
    type: session.type || 'manual',
    tabs: validTabs
  };

  sessions.unshift(newSession);

  const newData = {
    ...data[STORAGE_KEY],
    sessions: sessions
  };

  // 检查存储配额
  try {
    await checkStorageQuota(newData);
  } catch (quotaError) {
    return { success: false, error: quotaError.message };
  }

  await chrome.storage.local.set({
    [STORAGE_KEY]: newData
  });

  return { success: true, session: newSession };
}


async function restoreSession(sessionId, newWindow = true) {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  const sessions = data[STORAGE_KEY]?.sessions || [];
  const session = sessions.find(s => s.id === sessionId);

  if (!session) {
    throw new Error('会话不存在');
  }

  // 过滤无效 URL（防止恢复失败）
  const validTabs = session.tabs.filter(tab => isValidUrl(tab.url));

  if (validTabs.length === 0) {
    throw new Error('会话中没有有效的标签页');
  }

  // 获取当前已打开的标签页 URL
  const currentTabs = await chrome.tabs.query({});
  const currentUrls = new Set(currentTabs.map(tab => tab.url));

  // 过滤掉已打开的标签页
  const tabsToOpen = validTabs.filter(tab => !currentUrls.has(tab.url));
  const urls = tabsToOpen.map(tab => tab.url);

  // 如果所有标签页都已打开，提示用户
  if (urls.length === 0) {
    throw new Error('所有标签页都已打开');
  }

  // 如果部分标签页已打开，通知用户
  const skippedCount = validTabs.length - urls.length;
  if (skippedCount > 0) {
    showNotification('部分标签页已跳过', `${skippedCount} 个标签页已打开，已跳过`);
  }

  if (newWindow) {
    // 在新窗口打开
    await chrome.windows.create({ url: urls });
  } else {
    // 在当前窗口追加
    const currentWindow = await chrome.windows.getCurrent();
    for (const url of urls) {
      await chrome.tabs.create({ windowId: currentWindow.id, url });
    }
  }

  // 更新最后恢复时间
  session.lastRestored = new Date().toISOString();
  await chrome.storage.local.set({
    [STORAGE_KEY]: {
      ...data[STORAGE_KEY],
      sessions: sessions
    }
  });
}

async function deleteSession(sessionId) {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  const sessions = data[STORAGE_KEY]?.sessions || [];
  const filtered = sessions.filter(s => s.id !== sessionId);
  
  await chrome.storage.local.set({
    [STORAGE_KEY]: {
      ...data[STORAGE_KEY],
      sessions: filtered
    }
  });
}

async function renameSession(sessionId, newName) {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  const sessions = data[STORAGE_KEY]?.sessions || [];
  const session = sessions.find(s => s.id === sessionId);
  
  if (session) {
    // [修复] 限制名称长度
    session.name = newName.substring(0, 100);
    await chrome.storage.local.set({
      [STORAGE_KEY]: {
        ...data[STORAGE_KEY],
        sessions: sessions
      }
    });
  }
}

async function searchTabs(query) {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  const sessions = data[STORAGE_KEY]?.sessions || [];
  const results = [];
  
  const lowerQuery = query.toLowerCase();
  
  for (const session of sessions) {
    const matchedTabs = session.tabs.filter(tab => 
      tab.title?.toLowerCase().includes(lowerQuery) ||
      tab.url?.toLowerCase().includes(lowerQuery)
    );
    
    if (matchedTabs.length > 0) {
      results.push({
        session: session,
        matchedTabs: matchedTabs
      });
    }
  }
  
  return results;
}

async function toggleAutoSave(enabled) {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  await chrome.storage.local.set({
    [STORAGE_KEY]: {
      ...data[STORAGE_KEY],
      autoSaveEnabled: enabled
    }
  });
}

// ==================== 工具函数 ====================
function showNotification(title, message) {
  // 使用 chrome.notifications API 显示通知
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'assets/icons/icon128.png',
    title: title,
    message: message
  });
}

console.log('TabVault Service Worker 已启动');
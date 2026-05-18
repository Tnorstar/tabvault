// TabVault - Options Script
// 设置页面逻辑

import {
  isValidUrl,
  validateSession,
  generateUUID,
  formatDateShort,
  formatTime,
  calculateDataSize
} from '../src/utils.js';

import { ALLOWED_MODEL_PATTERN, generateSessionName, isLLMConfigured } from '../src/llm-service.js';

// ==================== Toast 工具函数 ====================
function showToast(message, type = 'info') {
  elements.toast.textContent = message;
  elements.toast.className = `toast ${type} show`;

  setTimeout(() => {
    elements.toast.classList.remove('show');
  }, 3000);
}

// ==================== DOM 元素 ====================
const elements = {
  autoSaveEnabled: document.getElementById('autoSaveEnabled'),
  autoSaveInterval: document.getElementById('autoSaveInterval'),
  maxAutoSaves: document.getElementById('maxAutoSaves'),
  lastAutoSaveTime: document.getElementById('lastAutoSaveTime'),
  syncStatus: document.getElementById('syncStatus'),
  syncDataSize: document.getElementById('syncDataSize'),
  restoreMode: document.getElementById('restoreMode'),
  exportBtn: document.getElementById('exportBtn'),
  importBtn: document.getElementById('importBtn'),
  importFile: document.getElementById('importFile'),
  clearAllBtn: document.getElementById('clearAllBtn'),
  openShortcutsBtn: document.getElementById('openShortcutsBtn'),
  toast: document.getElementById('toast'),
  // AI 设置元素
  llmBaseUrl: document.getElementById('llmBaseUrl'),
  llmApiKey: document.getElementById('llmApiKey'),
  llmModel: document.getElementById('llmModel'),
  testLLMBtn: document.getElementById('testLLMBtn'),
  llmTestResult: document.getElementById('llmTestResult')
};

// ==================== 初始化 ====================
document.addEventListener('DOMContentLoaded', async () => {
  await loadSettings();
  setupEventListeners();
});

// ==================== 加载设置 ====================
async function loadSettings() {
  try {
    const data = await chrome.storage.local.get('tabSessions');
    const settings = data.tabSessions || {};

    // API Key 从 local storage 读取（更安全，不同步）
    const localData = await chrome.storage.local.get('llmApiKey');

    // 自动保存设置
    elements.autoSaveEnabled.checked = settings.autoSaveEnabled ?? true;
    elements.lastAutoSaveTime.textContent = formatTime(settings.lastAutoSave);

    // [MAJOR 修复] 应用设置值
    if (settings.autoSaveInterval) {
      elements.autoSaveInterval.value = settings.autoSaveInterval;
    }
    if (settings.maxAutoSaves) {
      elements.maxAutoSaves.value = settings.maxAutoSaves;
    }
    if (settings.restoreMode) {
      elements.restoreMode.value = settings.restoreMode;
    }

    // AI 设置
    if (settings.llmBaseUrl) {
      elements.llmBaseUrl.value = settings.llmBaseUrl;
    }
    if (localData.llmApiKey) {
      elements.llmApiKey.value = localData.llmApiKey;
    }
    if (settings.llmModel) {
      elements.llmModel.value = settings.llmModel;
    } else {
      elements.llmModel.value = 'gpt-4o-mini';
    }

    // 计算同步数据大小
    const dataSize = calculateDataSize(data);
    elements.syncDataSize.textContent = dataSize;
    
  } catch (error) {
    console.error('加载设置失败:', error);
    showToast('加载设置失败', 'error');
  }
}

// ==================== 事件监听 ====================
function setupEventListeners() {
  // 自动保存开关
  elements.autoSaveEnabled.addEventListener('change', async (e) => {
    await updateSetting('autoSaveEnabled', e.target.checked);
    showToast(e.target.checked ? '自动保存已开启' : '自动保存已关闭', 'success');
  });
  
  // 保存间隔
  elements.autoSaveInterval.addEventListener('change', async (e) => {
    const interval = parseInt(e.target.value);
    await updateAutoSaveInterval(interval);
    showToast(`保存间隔已设置为 ${interval} 分钟`, 'success');
  });
  
  // 最大保存数量
  elements.maxAutoSaves.addEventListener('change', async (e) => {
    const max = parseInt(e.target.value);
    await updateSetting('maxAutoSaves', max);
    showToast(`最大保存数量已设置为 ${max} 个`, 'success');
  });
  
  // 恢复方式
  elements.restoreMode.addEventListener('change', async (e) => {
    await updateSetting('restoreMode', e.target.value);
    showToast('恢复方式已更新', 'success');
  });

  // AI 设置
  elements.llmBaseUrl.addEventListener('change', async (e) => {
    const url = e.target.value.trim();

    // 验证 URL 格式
    if (url) {
      try {
        const urlObj = new URL(url);
        if (!['http:', 'https:'].includes(urlObj.protocol)) {
          showToast('URL 协议无效，仅允许 http/https', 'error');
          return;
        }
      } catch {
        showToast('URL 格式无效', 'error');
        return;
      }
    }

    await updateSetting('llmBaseUrl', url);
    showToast('API Base URL 已更新', 'success');
  });

  // API Key 使用 local storage（不同步到云端，更安全）
  elements.llmApiKey.addEventListener('change', async (e) => {
    const apiKey = e.target.value.trim();

    // 验证 API Key 非空
    if (!apiKey) {
      showToast('API Key 不能为空', 'error');
      return;
    }

    await chrome.storage.local.set({ llmApiKey: apiKey });
    showToast('API Key 已更新', 'success');
  });

  elements.llmModel.addEventListener('change', async (e) => {
    const model = e.target.value.trim() || 'gpt-4o-mini';

    // 验证模型名称格式（使用导入的常量）
    if (!ALLOWED_MODEL_PATTERN.test(model)) {
      showToast('模型名称格式无效（仅允许字母、数字、-、_、.）', 'error');
      return;
    }

    // 同步 UI 显示（避免空值时 UI 与设置不一致）
    e.target.value = model;

    await updateSetting('llmModel', model);
    showToast('模型名称已更新', 'success');
  });

  // 测试 LLM 配置
  elements.testLLMBtn.addEventListener('click', handleTestLLM);

  // 导出
  elements.exportBtn.addEventListener('click', handleExport);
  
  // 导入
  elements.importBtn.addEventListener('click', () => elements.importFile.click());
  elements.importFile.addEventListener('change', handleImport);
  
  // 清除所有
  elements.clearAllBtn.addEventListener('click', handleClearAll);
  
  // 打开快捷键设置
  elements.openShortcutsBtn.addEventListener('click', () => {
    chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  });
}

// ==================== 设置更新 ====================
async function updateSetting(key, value) {
  try {
    const data = await chrome.storage.local.get('tabSessions');
    const settings = data.tabSessions || {};
    
    settings[key] = value;
    
    await chrome.storage.local.set({ tabSessions: settings });
  } catch (error) {
    console.error('更新设置失败:', error);
    showToast('更新失败', 'error');
  }
}

async function updateAutoSaveInterval(interval) {
  // 更新定时器
  await chrome.alarms.clear('autoSave');
  await chrome.alarms.create('autoSave', {
    periodInMinutes: interval
  });
  
  // 更新设置
  await updateSetting('autoSaveInterval', interval);
}

// ==================== 导出功能 ====================
async function handleExport() {
  try {
    const data = await chrome.storage.local.get('tabSessions');
    const sessions = data.tabSessions?.sessions || [];
    
    if (sessions.length === 0) {
      showToast('没有可导出的会话', 'error');
      return;
    }
    
    const exportData = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      sessions: sessions
    };
    
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const filename = `tab-sessions-${formatDateShort(new Date())}.json`;
    
    // 创建下载链接
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    
    URL.revokeObjectURL(url);
    
    showToast(`已导出 ${sessions.length} 个会话`, 'success');
  } catch (error) {
    console.error('导出失败:', error);
    showToast('导出失败', 'error');
  }
}

// ==================== 导入功能 ====================
// [MAJOR 修复] 添加严格验证
async function handleImport(e) {
  const file = e.target.files[0];
  if (!file) return;
  
  try {
    const text = await file.text();
    const importData = JSON.parse(text);
    
    // 基础验证
    if (!importData.sessions || !Array.isArray(importData.sessions)) {
      showToast('文件格式不正确', 'error');
      return;
    }
    
    // 版本检查
    if (!importData.version) {
      showToast('文件缺少版本信息，可能不兼容', 'warning');
    }
    
    // 验证每个 session
    const validSessions = [];
    const invalidSessions = [];
    
    for (const session of importData.sessions) {
      if (validateSession(session)) {
        validSessions.push(session);
      } else {
        invalidSessions.push(session);
      }
    }
    
    if (invalidSessions.length > 0) {
      showToast(`已过滤 ${invalidSessions.length} 个无效会话`, 'warning');
    }
    
    if (validSessions.length === 0) {
      showToast('没有有效的会话可导入', 'error');
      return;
    }
    
    const data = await chrome.storage.local.get('tabSessions');
    const existingSessions = data.tabSessions?.sessions || [];
    
    // 合并会话（避免重复）
    const newSessions = [...existingSessions];
    let importedCount = 0;
    
    for (const session of validSessions) {
      // 检查是否已存在（通过时间戳判断）
      const exists = newSessions.some(s => 
        s.createdAt === session.createdAt && s.name === session.name
      );
      
      if (!exists) {
        // 重新生成 ID
        session.id = generateUUID();
        session.type = session.type || 'imported';
        newSessions.push(session);
        importedCount++;
      }
    }
    
    // [修复] 检查配额
    const newData = {
      ...data.tabSessions,
      sessions: newSessions
    };
    
    const newItem = { tabSessions: newData };  // 包装成完整结构
    const newItemSize = JSON.stringify(newItem).length;
    
    // Chrome Storage Sync 配额限制
    const QUOTA_BYTES_PER_ITEM = 8192; // 8KB（单个 key）
    
    if (newItemSize > QUOTA_BYTES_PER_ITEM) {
      showToast('导入数据过大，请分批导入或清理旧会话', 'error');
      return;
    }
    
    await chrome.storage.local.set({
      tabSessions: newData
    });
    
    showToast(`已导入 ${importedCount} 个新会话`, 'success');
    
    // 清空文件选择
    elements.importFile.value = '';
    
    // 刷新数据大小显示
    const newSize = calculateDataSize({ tabSessions: { sessions: newSessions } });
    elements.syncDataSize.textContent = newSize;
    
  } catch (error) {
    console.error('导入失败:', error);
    showToast('导入失败：' + error.message, 'error');
  }
}

// ==================== 清除所有数据 ====================
async function handleClearAll() {
  if (!confirm('确定要清除所有会话数据？此操作不可恢复！')) return;
  
  if (!confirm('再次确认：清除所有数据？')) return;
  
  try {
    const data = await chrome.storage.local.get('tabSessions');
    
    await chrome.storage.local.set({
      tabSessions: {
        ...data.tabSessions,
        sessions: [],
        lastAutoSave: null
      }
    });
    
    showToast('所有数据已清除', 'success');
    
    // 更新显示
    elements.syncDataSize.textContent = calculateDataSize({ tabSessions: { sessions: [] } });
    elements.lastAutoSaveTime.textContent = '-';
    
  } catch (error) {
    console.error('清除失败:', error);
    showToast('清除失败', 'error');
  }
}

// ==================== 测试 LLM 配置 ====================
async function handleTestLLM() {
  const btn = elements.testLLMBtn;
  const resultDiv = elements.llmTestResult;

  // 显示加载状态
  btn.classList.add('loading');
  btn.disabled = true;
  resultDiv.style.display = 'block';
  resultDiv.className = 'test-result info';
  resultDiv.innerHTML = '<div class="test-result-title">正在测试...</div><div class="test-result-detail">请稍候，正在调用 LLM API</div>';

  console.log('===== LLM 测试开始 =====');

  try {
    // 获取当前配置
    const baseUrl = elements.llmBaseUrl.value.trim();
    const apiKey = elements.llmApiKey.value.trim();
    const model = elements.llmModel.value.trim() || 'gpt-4o-mini';

    console.log('配置信息:', {
      baseUrl: baseUrl || '(未配置)',
      apiKey: apiKey ? `${apiKey.substring(0, 10)}...` : '(未配置)',
      model
    });

    // 验证配置完整性
    if (!baseUrl) {
      console.error('测试失败: API Base URL 未配置');
      resultDiv.className = 'test-result error';
      resultDiv.innerHTML = '<div class="test-result-title">❌ 配置不完整</div><div class="test-result-detail">请先填写 API Base URL</div>';
      return;
    }

    if (!apiKey) {
      console.error('测试失败: API Key 未配置');
      resultDiv.className = 'test-result error';
      resultDiv.innerHTML = '<div class="test-result-title">❌ 配置不完整</div><div class="test-result-detail">请先填写 API Key</div>';
      return;
    }

    // 验证 URL 格式
    try {
      const urlObj = new URL(baseUrl);
      if (!['http:', 'https:'].includes(urlObj.protocol)) {
        console.error('测试失败: URL 协议无效', urlObj.protocol);
        resultDiv.className = 'test-result error';
        resultDiv.innerHTML = '<div class="test-result-title">❌ URL 格式错误</div><div class="test-result-detail">仅允许 http 或 https 协议</div>';
        return;
      }
      console.log('URL 格式验证通过:', urlObj.origin);
    } catch (e) {
      console.error('测试失败: URL 解析失败', e.message);
      resultDiv.className = 'test-result error';
      resultDiv.innerHTML = '<div class="test-result-title">❌ URL 格式错误</div><div class="test-result-detail">无法解析 URL: ' + e.message + '</div>';
      return;
    }

    // 验证模型名称
    if (!ALLOWED_MODEL_PATTERN.test(model)) {
      console.error('测试失败: 模型名称格式无效', model);
      resultDiv.className = 'test-result error';
      resultDiv.innerHTML = '<div class="test-result-title">❌ 模型名称格式错误</div><div class="test-result-detail">仅允许字母、数字、-、_、.</div>';
      return;
    }
    console.log('模型名称验证通过:', model);

    // 构建测试数据（模拟标签页）
    const testTabs = [
      { url: 'https://www.google.com', title: 'Google' },
      { url: 'https://www.github.com', title: 'GitHub' },
      { url: 'https://www.stackoverflow.com', title: 'Stack Overflow' }
    ];

    const settings = {
      llmBaseUrl: baseUrl,
      llmApiKey: apiKey,
      llmModel: model
    };

    console.log('调用 generateSessionName...');
    console.log('测试标签页:', testTabs);

    // 调用 LLM API
    const startTime = Date.now();
    const result = await generateSessionName(testTabs, settings);
    const elapsed = Date.now() - startTime;

    console.log('LLM 返回结果:', result);
    console.log('耗时:', elapsed, 'ms');

    if (result && result.trim()) {
      console.log('✅ 测试成功!');
      resultDiv.className = 'test-result success';
      resultDiv.innerHTML = `
        <div class="test-result-title">✅ 测试成功</div>
        <div class="test-result-detail">
          <p>生成的会话名称: <span class="test-result-name">"${result}"</span></p>
          <p>耗时: ${elapsed}ms</p>
          <p>API 配置正确，可以正常使用 AI 生成功能</p>
        </div>
      `;
      showToast('LLM 配置测试成功', 'success');
    } else {
      console.log('❌ 测试失败: 返回结果为空');
      resultDiv.className = 'test-result error';
      resultDiv.innerHTML = `
        <div class="test-result-title">❌ 测试失败</div>
        <div class="test-result-detail">
          <p>API 返回空结果或调用失败</p>
          <p>请检查:</p>
          <ul>
            <li>API Key 是否正确</li>
            <li>模型名称是否有效</li>
            <li>Base URL 是否正确</li>
            <li>网络连接是否正常</li>
          </ul>
          <p>查看 Console 获取详细错误信息</p>
        </div>
      `;
      showToast('LLM 配置测试失败', 'error');
    }

  } catch (error) {
    console.error('测试异常:', error);
    resultDiv.className = 'test-result error';
    resultDiv.innerHTML = `
      <div class="test-result-title">❌ 测试异常</div>
      <div class="test-result-detail">
        <p>错误: ${error.message}</p>
        <p>请查看 Console 获取详细信息</p>
      </div>
    `;
    showToast('测试异常: ' + error.message, 'error');
  } finally {
    console.log('===== LLM 测试结束 =====');
    btn.classList.remove('loading');
    btn.disabled = false;
  }
}
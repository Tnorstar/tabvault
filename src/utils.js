// TabVault - 共享工具函数
// 避免代码重复，统一维护

// ==================== UUID 生成 ====================
export function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

// ==================== URL 验证 ====================
export function isValidUrl(url) {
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

// ==================== 日期格式化 ====================
export function formatDate(date) {
  const d = new Date(date);
  const pad = n => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDateShort(date) {
  const d = new Date(date);
  const pad = n => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// ==================== 相对时间 ====================
export function formatTime(dateStr) {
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
  
  return formatDate(date);
}

// ==================== HTML 转义 ====================
export function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ==================== 存储配额检查 ====================
export async function checkStorageQuota(newData) {
  // 计算新数据项的大小
  const newItem = { tabSessions: newData };
  const newItemSize = JSON.stringify(newItem).length;

  // Chrome Storage Local 配额限制（宽松限制）
  const QUOTA_BYTES_PER_ITEM = 10485760; // 10MB（单个 key）

  console.log('[Storage Quota] 新数据大小:', newItemSize, 'bytes');
  console.log('[Storage Quota] 使用率:', (newItemSize / QUOTA_BYTES_PER_ITEM * 100).toFixed(2), '%');

  // 检查单 key 限制（10MB，实际几乎不会超出）
  if (newItemSize > QUOTA_BYTES_PER_ITEM) {
    console.error('[Storage Quota] 超出单 key 限制!');
    throw new Error('数据过大（超过10MB限制），请减少会话数量');
  }

  console.log('[Storage Quota] ✅ 配额检查通过');
  return true;
}

// ==================== Session 验证 ====================
export function validateSession(session) {
  if (!session.name || typeof session.name !== 'string') return false;
  if (!session.tabs || !Array.isArray(session.tabs)) return false;
  
  for (const tab of session.tabs) {
    if (!tab.url || typeof tab.url !== 'string') return false;
    if (!isValidUrl(tab.url)) return false;
    if (tab.title && typeof tab.title !== 'string') return false;
  }
  
  return true;
}

// ==================== Session 类型标签 ====================
export function getSessionTypeLabel(type) {
  switch (type) {
    case 'auto': return '自动';
    case 'quick': return '快速';
    case 'manual': return '手动';
    default: return '手动';
  }
}

// ==================== 数据大小计算 ====================
export function calculateDataSize(data) {
  const jsonStr = JSON.stringify(data);
  const bytes = new Blob([jsonStr]).size;
  
  if (bytes < 1024) {
    return `${bytes} B`;
  } else if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(2)} KB`;
  } else {
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  }
}
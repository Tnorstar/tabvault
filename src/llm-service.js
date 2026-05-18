// TabVault - LLM Service
// 使用 OpenAI 协议调用 LLM API 生成会话名称

const TIMEOUT_MS = 60000; // 60秒超时（火山引擎等国内 API 有推理过程，响应较慢）
const MAX_TOKENS = 50;
const TEMPERATURE = 0.7;
const ALLOWED_MODEL_PATTERN = /^[a-zA-Z0-9\-_.]+$/;

/**
 * 脱敏 URL（移除查询参数，防止泄露敏感信息）
 * @param {string} url - 原始 URL
 * @returns {string} - 脱敏后的 URL
 */
function sanitizeUrl(url) {
  try {
    const urlObj = new URL(url);
    return urlObj.origin + urlObj.pathname;
  } catch {
    return url;
  }
}

/**
 * 验证 API Base URL 格式
 * @param {string} baseUrl - API Base URL
 * @returns {boolean} - 是否有效
 */
function validateBaseUrl(baseUrl) {
  try {
    const urlObj = new URL(baseUrl);
    if (!['http:', 'https:'].includes(urlObj.protocol)) {
      console.error('LLM API URL 协议无效，仅允许 http/https');
      return false;
    }
    return true;
  } catch {
    console.error('LLM API URL 格式无效');
    return false;
  }
}

/**
 * 判断 LLM 是否已配置
 * @param {Object} settings - 存储的设置对象
 * @returns {boolean} - 是否已配置 API Key 和 Base URL
 */
export function isLLMConfigured(settings) {
  return !!settings?.llmApiKey && !!settings?.llmBaseUrl;
}

/**
 * 构建 prompt 内容（精简版，减少 token 数量）
 * @param {Array} tabs - 标签页数组
 * @returns {string} - prompt 文本
 */
function buildPrompt(tabs) {
  const maxDisplayTabs = 5;
  const displayTabs = tabs.slice(0, maxDisplayTabs);

  // 精简 prompt，只发送标题，不发送 URL（减少 token 数量）
  let prompt = '根据以下网页标题生成简洁会话名称（10字内中文）:\n';

  displayTabs.forEach((tab, index) => {
    // 只发送标题，截取前30字符（避免过长标题）
    const title = (tab.title || '无标题').substring(0, 30);
    prompt += `${index + 1}. ${title}\n`;
  });

  if (tabs.length > maxDisplayTabs) {
    prompt += `(共${tabs.length}个标签页)`;
  }

  return prompt;
}

/**
 * 清理并验证生成的名称
 * @param {string} content - API 返回的原始内容
 * @returns {string|null} - 清理后的名称或 null
 */
function sanitizeName(content) {
  if (!content || typeof content !== 'string') {
    return null;
  }

  const name = content
    .trim()
    .replace(/["\n\r\t]/g, '')
    .replace(/\s+/g, ' ')  // 合并多余空格
    .substring(0, 50);     // 50 字符足够

  return name || null;
}

/**
 * 生成会话名称
 * @param {Array} tabs - 标签页数组 [{url, title, ...}]
 * @param {Object} settings - LLM 配置 {llmBaseUrl, llmApiKey, llmModel}
 * @returns {Promise<string|null>} - 生成的名称，失败返回 null
 */
export async function generateSessionName(tabs, settings) {
  console.log('[LLM Service] generateSessionName 开始执行');
  console.log('[LLM Service] 输入参数:', {
    tabsCount: tabs?.length || 0,
    hasBaseUrl: !!settings?.llmBaseUrl,
    hasApiKey: !!settings?.llmApiKey,
    baseUrl: settings?.llmBaseUrl,
    model: settings?.llmModel
  });

  // 未配置时返回 null
  if (!isLLMConfigured(settings)) {
    console.log('[LLM Service] 未配置 API，返回 null');
    return null;
  }

  // 无标签页时返回 null
  if (!tabs || tabs.length === 0) {
    console.log('[LLM Service] 无标签页，返回 null');
    return null;
  }

  // 验证 Base URL
  if (!validateBaseUrl(settings.llmBaseUrl)) {
    console.log('[LLM Service] Base URL 验证失败，返回 null');
    return null;
  }

  // 验证模型名称
  const model = settings.llmModel || 'gpt-4o-mini';
  if (!ALLOWED_MODEL_PATTERN.test(model)) {
    console.log('[LLM Service] 模型名称验证失败:', model);
    return null;
  }

  const baseUrl = settings.llmBaseUrl.replace(/\/$/, '');
  const apiUrl = `${baseUrl}/chat/completions`;
  const prompt = buildPrompt(tabs);

  console.log('[LLM Service] API URL:', apiUrl);
  console.log('[LLM Service] 模型:', model);
  console.log('[LLM Service] Prompt:', prompt);
  console.log('[LLM Service] 开始发送 API 请求...');
  console.log('[LLM Service] 超时时间:', TIMEOUT_MS, 'ms (60秒)');
  console.log('[LLM Service] ===== 请用以下 curl 命令手动测试 API =====');
  console.log(`curl -X POST "${apiUrl}" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -d '{"model":"${model}","messages":[{"role":"user","content":"测试"}],"max_tokens":10}'`);
  console.log('[LLM Service] ===== curl 命令结束 =====');

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      console.warn('[LLM Service] ⏱️ 请求即将超时，正在 abort...');
      controller.abort();
    }, TIMEOUT_MS);

    const requestBody = {
      model: model,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: MAX_TOKENS,
      temperature: TEMPERATURE,
      stream: false  // 禁用流式响应
    };
    console.log('[LLM Service] 请求体:', JSON.stringify(requestBody, null, 2));

    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${settings.llmApiKey}`
      },
      body: JSON.stringify(requestBody),
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    console.log('[LLM Service] API 响应状态:', response.status, response.statusText);

    // 处理速率限制
    if (response.status === 429) {
      const retryAfter = response.headers.get('Retry-After');
      console.warn('[LLM Service] 速率限制 429，需等待:', retryAfter || '未知', '秒');
      return null;
    }

    // 处理认证错误
    if (response.status === 401) {
      console.error('[LLM Service] 认证失败 401 - API Key 无效或已过期');
      return null;
    }

    // 处理其他错误
    if (!response.ok) {
      console.error('[LLM Service] API 错误:', response.status, response.statusText);
      return null;
    }

    const data = await response.json();
    console.log('[LLM Service] API 响应数据:', JSON.stringify(data, null, 2));

    const content = data.choices?.[0]?.message?.content;
    console.log('[LLM Service] 提取的内容:', content);

    const result = sanitizeName(content);
    console.log('[LLM Service] 最终结果:', result);

    return result;

  } catch (error) {
    console.error('[LLM Service] 捕获异常:', error.name, error.message);
    if (error.name === 'AbortError') {
      console.warn('[LLM Service] 请求超时 (60秒) - API 响应时间过长');
      console.warn('[LLM Service] 可能原因: 网络慢、API 服务器繁忙、模型复杂');
    } else if (error.message?.includes('network') || error.message?.includes('fetch')) {
      console.error('[LLM Service] 网络错误 - 无法连接到 API');
    } else {
      console.error('[LLM Service] 其他错误:', error);
    }
    return null;
  }
}

// 导出常量供其他模块使用
export { ALLOWED_MODEL_PATTERN };
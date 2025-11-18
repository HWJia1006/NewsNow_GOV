/**
 * 统一的 fetch 工具函数
 * 提供一致的 API 请求封装
 */

/**
 * 统一的 fetch 包装函数
 * @param url URL 路径（会自动拼接 baseURL）
 * @param options fetch 选项
 * @returns JSON 数据
 */
export async function myFetch<T = unknown>(
  url: string,
  options: RequestInit & { body?: any } = {}
): Promise<T> {
  // 获取 baseURL，兼容不同的环境变量名
  const baseURL = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_BASE_URL || 'http://YOUR_SERVER_IP:8081'

  // 构建完整 URL
  const fullUrl = url.startsWith('http') ? url : `${baseURL}${url}`

  // 处理请求头
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...options.headers as Record<string, string>,
  }

  // 处理请求体
  const fetchOptions: RequestInit = {
    ...options,
    headers,
  }

  if (options.body && typeof options.body === 'object') {
    fetchOptions.body = JSON.stringify(options.body)
  }

  // 发送请求
  const response = await fetch(fullUrl, fetchOptions)

  // 检查响应状态
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`)
  }

  // 解析 JSON
  const data = await response.json()
  return data as T
}

/**
 * GET 请求快捷方法
 */
export async function myGet<T = unknown>(url: string, params?: Record<string, string>): Promise<T> {
  const urlObj = new URL(url.startsWith('http') ? url : `${import.meta.env.VITE_API_BASE_URL || 'http://YOUR_SERVER_IP:8081'}${url}`)

  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      urlObj.searchParams.set(key, value)
    })
  }

  return myFetch<T>(urlObj.toString(), { method: 'GET' })
}

/**
 * POST 请求快捷方法
 */
export async function myPost<T = unknown>(url: string, body?: any): Promise<T> {
  return myFetch<T>(url, {
    method: 'POST',
    body,
  })
}

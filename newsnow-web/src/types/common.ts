/**
 * 通用类型定义
 * 定义项目中常用的类型和接口
 */

/**
 * 基础API响应类型
 */
export interface ApiResponse<T = any> {
  success: boolean
  data: T
  message?: string
  code?: number
  timestamp?: number
}

/**
 * 分页响应类型
 */
export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination: {
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
}

/**
 * 通用状态类型
 */
export type Status = 'idle' | 'loading' | 'success' | 'error'

/**
 * 主题类型
 */
export type ThemeType = 'light' | 'dark' | 'auto'

/**
 * 设备类型
 */
export type DeviceType = 'mobile' | 'tablet' | 'desktop'

/**
 * 屏幕尺寸断点
 */
export interface Breakpoints {
  xs: number
  sm: number
  md: number
  lg: number
  xl: number
  '2xl': number
}

/**
 * 位置信息
 */
export interface Position {
  x: number
  y: number
}

/**
 * 尺寸信息
 */
export interface Size {
  width: number
  height: number
}

/**
 * 矩形区域
 */
export interface Rect extends Position, Size {}

/**
 * 颜色值
 */
export type ColorValue = string

/**
 * 动画缓动函数
 */
export type EasingFunction = 'linear' | 'ease' | 'ease-in' | 'ease-out' | 'ease-in-out' | string

/**
 * 事件处理器类型
 */
export type EventHandler<T = Event> = (event: T) => void

/**
 * 异步事件处理器类型
 */
export type AsyncEventHandler<T = Event> = (event: T) => Promise<void>

/**
 * 可选属性类型
 */
export type Optional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>

/**
 * 必需属性类型
 */
export type Required<T, K extends keyof T> = T & { [P in K]-?: T[P] }

/**
 * 深度只读类型
 */
export type DeepReadonly<T> = {
  readonly [P in keyof T]: T[P] extends object ? DeepReadonly<T[P]> : T[P]
}

/**
 * 深度部分类型
 */
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P]
}

/**
 * 提取数组元素类型
 */
export type ArrayElement<T> = T extends (infer U)[] ? U : never

/**
 * 提取函数返回类型
 */
export type ReturnType<T> = T extends (...args: any[]) => infer R ? R : never

/**
 * 提取函数参数类型
 */
export type Parameters<T> = T extends (...args: infer P) => any ? P : never

/**
 * 联合类型转交叉类型
 */
export type UnionToIntersection<U> = (U extends any ? (k: U) => void : never) extends (k: infer I) => void ? I : never

/**
 * 条件类型
 */
export type If<C extends boolean, T, F> = C extends true ? T : F

/**
 * 非空类型
 */
export type NonNullable<T> = T extends null | undefined ? never : T

/**
 * 函数组件Props类型
 */
export interface ComponentProps {
  className?: string
  style?: React.CSSProperties
  children?: React.ReactNode
}

/**
 * 键值对类型
 */
export type KeyValuePair<T = any> = {
  key: string
  value: T
}

/**
 * 选择器类型
 */
export type Selector<T, R> = (state: T) => R

/**
 * 比较函数类型
 */
export type CompareFunction<T> = (a: T, b: T) => number

/**
 * 映射类型
 */
export type MapType<T> = {
  [key: string]: T
}

/**
 * 集合类型
 */
export type SetType<T> = Set<T>

/**
 * 错误类型
 */
export interface AppError {
  code: string
  message: string
  details?: any
  timestamp?: number
}

/**
 * 日志级别
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

/**
 * 日志条目
 */
export interface LogEntry {
  level: LogLevel
  message: string
  timestamp: number
  data?: any
  source?: string
}

/**
 * 配置项类型
 */
export type ConfigValue = string | number | boolean | object | null

/**
 * 配置对象类型
 */
export type ConfigObject = Record<string, ConfigValue>

/**
 * 环境类型
 */
export type Environment = 'development' | 'staging' | 'production'

/**
 * 版本信息
 */
export interface VersionInfo {
  major: number
  minor: number
  patch: number
  prerelease?: string
  build?: string
}

/**
 * 缓存选项
 */
export interface CacheOptions {
  ttl?: number // 生存时间（毫秒）
  maxSize?: number // 最大缓存数量
  strategy?: 'lru' | 'fifo' | 'lfu' // 缓存策略
}

/**
 * 重试选项
 */
export interface RetryOptions {
  maxAttempts: number
  delay: number
  backoff?: 'linear' | 'exponential'
  maxDelay?: number
}

/**
 * 验证规则
 */
export interface ValidationRule<T = any> {
  required?: boolean
  min?: number
  max?: number
  pattern?: RegExp
  custom?: (value: T) => boolean | string
  message?: string
}

/**
 * 表单字段类型
 */
export interface FormField<T = any> {
  name: string
  value: T
  error?: string
  touched: boolean
  rules?: ValidationRule<T>[]
}

/**
 * 表单状态类型
 */
export type FormState<T = any> = Record<string, FormField<T>>

/**
 * 排序方向
 */
export type SortDirection = 'asc' | 'desc'

/**
 * 排序配置
 */
export interface SortConfig {
  key: string
  direction: SortDirection
}

/**
 * 过滤配置
 */
export interface FilterConfig {
  key: string
  value: any
  operator?: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'nin' | 'contains'
}

/**
 * 搜索配置
 */
export interface SearchConfig {
  query: string
  fields?: string[]
  fuzzy?: boolean
}

/**
 * 导出格式
 */
export type ExportFormat = 'json' | 'csv' | 'xlsx' | 'pdf'

/**
 * 导出选项
 */
export interface ExportOptions {
  format: ExportFormat
  filename?: string
  filters?: FilterConfig[]
  sort?: SortConfig[]
  fields?: string[]
}
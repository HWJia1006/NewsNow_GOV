/**
 * NewsNow React 类型定义
 * 基于原始应用类型系统
 */

// 颜色类型（主题色）
export type Color =
  | "primary"
  | "red"
  | "orange"
  | "yellow"
  | "green"
  | "blue"
  | "purple"
  | "pink"
  | "gray"
  | "slate"
  | "neutral"

// 新闻源 ID 类型
export type SourceID = string

// 栏目 ID 类型
export type ColumnID = "focus" | "hottest" | "realtime" | "china" | "world" | "tech" | "finance"

// 固定栏目（显示在导航栏）
export const fixedColumnIds: ColumnID[] = ["focus", "hottest", "realtime"]

// 隐藏栏目（默认不显示）
export const hiddenColumnIds: ColumnID[] = ["china", "world", "tech", "finance"]

/**
 * 新闻源配置接口
 */
export interface Source {
  // 显示名称
  name: string

  // 刷新间隔（毫秒）
  interval: number

  // 主题色
  color: Color

  // 副标题（可选）
  title?: string

  // 描述（可选）
  desc?: string

  // 类型：热点排序或时间线
  type?: "hottest" | "realtime"

  // 所属栏目
  column?: Exclude<ColumnID, "focus" | "hottest" | "realtime">

  // 主页链接
  home?: string

  // 是否禁用
  disable?: boolean | "cf"

  // 重定向到另一个源
  redirect?: SourceID
}

/**
 * 新闻条目接口
 */
export interface NewsItem {
  // 唯一 ID
  id: string | number

  // 标题
  title: string

  // 链接
  url: string

  // 移动端链接（可选）
  mobileUrl?: string

  // 发布时间
  publishTime?: number | string
  pubDate?: number | string

  // 额外信息
  extra?: {
    // 悬停提示
    hover?: string

    // 日期（备用）
    date?: number | string

    // 额外信息文本
    info?: string

    // 排名变化
    diff?: number

    // 图标
    icon?:
      | string
      | {
          url: string
          scale?: number
        }
  }

  // 热度排名（热点类型）
  hotRank?: number

  // 分类
  category?: string

  // 来源名称
  source?: string
}

/**
 * 新闻源响应接口
 */
export interface SourceResponse {
  // 状态
  status: "success" | "cache" | "error"

  // 源 ID
  id: SourceID

  // 更新时间
  updatedTime: number | string

  // 新闻列表
  items: NewsItem[]
}

/**
 * 栏目配置接口
 */
export interface Column {
  // 显示名称
  name: string

  // 包含的新闻源
  sources: SourceID[]
}

/**
 * 元数据类型
 */
export type Metadata = Record<ColumnID, Column>

/**
 * API 响应通用格式
 */
export interface ApiResponse<T = any> {
  code: number
  message: string
  data: T
}

/**
 * 新闻列表查询参数
 */
export interface NewsQueryParams {
  page: number
  pageSize: number
  source?: SourceID
  column?: ColumnID
  keyword?: string
}

/**
 * 新闻列表响应
 */
export interface NewsListResponse {
  list: NewsItem[]
  total: number
  page: number
  pageSize: number
}

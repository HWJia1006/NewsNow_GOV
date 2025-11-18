/**
 * 栏目元数据配置
 * 定义所有栏目及其包含的新闻源
 */

import sources from "./sources.json"
import type { Metadata, ColumnID, SourceID } from "./types"

// 栏目配置
export const columns = {
  china: {
    zh: "国内",
    en: "China",
  },
  world: {
    zh: "国际",
    en: "World",
  },
  tech: {
    zh: "科技",
    en: "Tech",
  },
  finance: {
    zh: "财经",
    en: "Finance",
  },
  focus: {
    zh: "关注",
    en: "Focus",
  },
  realtime: {
    zh: "实时",
    en: "Realtime",
  },
  hottest: {
    zh: "最热",
    en: "Hottest",
  },
} as const

/**
 * 生成元数据配置
 * 根据新闻源的配置自动分配到对应栏目
 */
function generateMetadata(): Metadata {
  const metadata: Partial<Metadata> = {}

  // 处理每个栏目
  Object.keys(columns).forEach((columnId) => {
    const id = columnId as ColumnID

    // 初始化栏目
    metadata[id] = {
      name: columns[id as keyof typeof columns].zh,
      sources: [],
    }
  })

  // 遍历所有新闻源，分配到对应栏目
  Object.entries(sources).forEach(([sourceId, source]) => {
    const id = sourceId as SourceID
    const sourceConfig = source as any

    // 如果源被禁用，跳过
    if (sourceConfig.disable) return

    // 如果源有重定向，跳过（避免重复）
    if (sourceConfig.redirect) return

    // 确定栏目
    let column: ColumnID

    if (sourceConfig.type === "hottest" && !sourceConfig.column) {
      // 热点类型且未指定栏目 -> 最热栏目
      column = "hottest"
    } else if (sourceConfig.type === "realtime" && !sourceConfig.column) {
      // 实时类型且未指定栏目 -> 实时栏目
      column = "realtime"
    } else if (sourceConfig.column) {
      // 指定了栏目 -> 对应栏目
      column = sourceConfig.column as ColumnID
    } else {
      // 默认 -> 最热栏目
      column = "hottest"
    }

    // 添加到对应栏目的 sources 数组
    if (metadata[column]) {
      metadata[column]!.sources.push(id)
    }
  })

  return metadata as Metadata
}

// 导出元数据
export const metadata = generateMetadata()

// 导出固定栏目 ID
export const fixedColumnIds: ColumnID[] = ["focus", "hottest", "realtime"]

// 导出隐藏栏目 ID（需要用户添加）
export const hiddenColumnIds: ColumnID[] = ["china", "world", "tech", "finance"]

// 所有栏目 ID
export const allColumnIds: ColumnID[] = [...fixedColumnIds, ...hiddenColumnIds]

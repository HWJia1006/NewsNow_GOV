import { useQuery } from "@tanstack/react-query"
import { useCallback } from "react"
import { useWindowSize } from "@uidotdev/usehooks"
import type { SourceID, SourceResponse, NewsItem } from "../shared/types"
import { useRefetch, refetchSources } from "./useRefetch"
import { cacheSources } from "./query"
import { delay } from "../utils/common"
import { myFetch } from "../utils/fetch"
import sources from "../shared/sources.json"

/**
 * 优化的数据获取 Hook - 提取了 NewsCard 中的复杂 useQuery 逻辑
 */
export function useSourceData(id: SourceID) {
  const { refresh } = useRefetch()

  // 获取缓存中的初始数据
  const cachedData = cacheSources.get(id)

  const { data, isFetching, isError } = useQuery<SourceResponse | undefined>({
    queryKey: ["source", id],
    queryFn: async ({ queryKey }) => {
      const id = queryKey[1] as SourceID
      const url = `/s?id=${id}`

      console.log(`[useSourceData] 开始获取数据: ${id}, 缓存存在: ${!!cachedData}`)

      const response: SourceResponse = await myFetch(url)

      console.log(`[useSourceData] 获取到数据: ${id}`, {
        hasItems: !!response.items,
        itemsCount: response.items?.length,
        status: response.status
      })

      // 计算排名变化
      try {
        if (response.items && sources[id].type === "hottest" && cacheSources.has(id)) {
          const cachedItems = cacheSources.get(id)!.items
          response.items = response.items.map((item, i) => {
            const oldIndex = cachedItems.findIndex(k => k.id === item.id)
            const diff = oldIndex === -1 ? undefined : oldIndex - i
            return {
              ...item,
              extra: {
                ...item.extra,
                diff,
              },
            }
          })
        }
      } catch (e) {
        console.error(e)
      }

      cacheSources.set(id, response)
      return response
    },
    initialData: cachedData,
    placeholderData: cachedData, // 确保总是有数据
    staleTime: Infinity,
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
    // 不要设置 enabled
  })

  // 确保总是有数据返回
  const finalData = data || cachedData

  console.log(`[useSourceData] 最终结果: ${id}`, {
    dataFromQuery: data,
    cachedData: !!cachedData,
    finalData: !!finalData,
    hasItems: !!finalData?.items,
    itemsCount: finalData?.items?.length
  })

  return {
    data: finalData,
    isFetching,
    isError,
    refresh: () => refresh(id),
  }
}

/**
 * 响应式 Hook - 提取公共逻辑
 */
export function useResponsiveUrl() {
  const { width } = useWindowSize()
  const isMobile = width < 768

  const getUrl = (item: NewsItem) => {
    return isMobile ? item.mobileUrl || item.url : item.url
  }

  return { isMobile, getUrl }
}

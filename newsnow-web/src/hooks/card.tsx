import type { NewsItem, SourceID, SourceResponse } from "../shared/types"
import { useQuery } from "@tanstack/react-query"
import { AnimatePresence, motion, useInView } from "framer-motion"
import { forwardRef, useImperativeHandle, useRef, useState, useEffect, useCallback } from "react"
import { useWindowSize } from "@uidotdev/usehooks"
import { SmoothScrollbar as OverlayScrollbar } from "../components/SmoothScrollbar"
import { refetchSources } from "./useRefetch"
import sources from "../shared/sources.json"
import { useRefetch } from "./useRefetch"
import { cacheSources } from "./query"
import { delay } from "../utils/common"
import { fetchSourceById } from "../api/news"

export interface ItemsProps extends React.HTMLAttributes<HTMLDivElement> {
  id: SourceID
  isDragging?: boolean
  setHandleRef?: (ref: HTMLElement | null) => void
}

interface NewsCardProps {
  id: SourceID
  setHandleRef?: (ref: HTMLElement | null) => void
}

export const CardWrapper = forwardRef<HTMLElement, ItemsProps>(({ id, isDragging, setHandleRef, style, ...props }, dndRef) => {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true })

  useImperativeHandle(dndRef, () => ref.current! as HTMLDivElement)

  return (
    <div
      ref={ref}
      className={cn(
        "flex flex-col h-500px rounded-2xl p-4 cursor-default",
        "transition-opacity-300",
        isDragging && "op-50",
        `bg-${sources[id].color}-500 dark:bg-${sources[id].color} bg-op-40!`,
      )}
      style={{
        transformOrigin: "50% 50%",
        ...style,
      }}
      {...props}
    >
      {inView && <NewsCard id={id} setHandleRef={setHandleRef} />}
    </div>
  )
})

function NewsCard({ id, setHandleRef }: NewsCardProps) {
  const { refresh } = useRefetch()
  const { isFocused, toggleFocus } = useFocusWith()

  const { data, isFetching, isError } = useQuery({
    queryKey: ["source", id],
    queryFn: async ({ queryKey }) => {
      const id = queryKey[1] as SourceID
      const needLatest = refetchSources.has(id)
      if (needLatest) {
        refetchSources.delete(id)
      } else if (cacheSources.has(id)) {
        await delay(200)
        return cacheSources.get(id)
      }

      const response: SourceResponse = await fetchSourceById(id, needLatest)

      // 计算排名变化
      if (response.items && sources[id].type === "hottest" && cacheSources.has(id)) {
        response.items.forEach((item, i) => {
          const o = cacheSources.get(id)!.items.findIndex(k => k.id === item.id)
          item.extra = {
            ...item?.extra,
            diff: o === -1 ? undefined : o - i,
          }
        })
      }

      cacheSources.set(id, response)
      return response
    },
    placeholderData: () => cacheSources.get(id),
    staleTime: Infinity,
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
  })

  const items = data?.items || []
  const hasData = items.length > 0

  return (
    <>
      <CardHeader
        id={id}
        isError={isError}
        updatedTime={data?.updatedTime}
        isFocused={isFocused}
        toggleFocus={toggleFocus}
        onRefresh={() => refresh(id)}
        setHandleRef={setHandleRef}
      />

      <OverlayScrollbar
        className={cn(
          "h-full p-2 overflow-y-auto rounded-2xl bg-base bg-op-70!",
          isFetching && "animate-pulse",
          `sprinkle-${sources[id].color}`,
        )}
        options={{ overflow: { x: "hidden" } }}
        defer
      >
        <div className={cn("transition-opacity-500", isFetching && "op-20")}>
          {hasData ? (
            sources[id].type === "hottest" ?
              <NewsListHot items={items} /> :
              <NewsListTimeLine items={items} />
          ) : (
            <div className="p-4 text-center text-neutral-400">
              {isError ? "获取失败" : isFetching ? "加载中..." : "暂无新闻"}
            </div>
          )}
        </div>
      </OverlayScrollbar>
    </>
  )
}

/**
 * 卡片头部组件
 */
function CardHeader({
  id,
  isError,
  updatedTime,
  isFocused,
  toggleFocus,
  onRefresh,
  setHandleRef,
}: {
  id: SourceID
  isError: boolean
  updatedTime?: number | string
  isFocused: boolean
  toggleFocus: () => void
  onRefresh: () => void
  setHandleRef?: (ref: HTMLElement | null) => void
}) {
  return (
    <div className="flex justify-between mx-2 mt-0 mb-2 items-center">
      <SourceInfo id={id} isError={isError} updatedTime={updatedTime} />
      <div className={cn("flex gap-2 text-lg", `color-${sources[id].color}`)}>
        <RefreshButton isFetching={false} onClick={onRefresh} />
        <FocusButton isFocused={isFocused} onToggle={toggleFocus} />
        {setHandleRef && <DragHandle setHandleRef={setHandleRef} />}
      </div>
    </div>
  )
}

function SourceInfo({ id, isError, updatedTime }: {
  id: SourceID
  isError: boolean
  updatedTime?: number | string
}) {
  const source = sources[id]

  return (
    <div className="flex gap-2 items-center">
      <a
        className="w-8 h-8 rounded-full bg-cover"
        target="_blank"
        rel="noopener noreferrer"
        href={source.home}
        title={source.desc}
        style={{ backgroundImage: `url(/icons/${id.split("-")[0]}.png)` }}
      />
      <span className="flex flex-col">
        <span className="flex items-center gap-2">
          <span className="text-xl font-bold" title={source.desc}>
            {source.name}
          </span>
          {source.title && (
            <span className={cn("text-sm", `color-${source.color} bg-base op-80 bg-op-50! px-1 rounded`)}>
              {source.title}
            </span>
          )}
        </span>
        <span className="text-xs op-70">
          <UpdatedTime isError={isError} updatedTime={updatedTime} />
        </span>
      </span>
    </div>
  )
}

function RefreshButton({ isFetching, onClick }: { isFetching: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className={cn("btn", isFetching ? "i-ph:circle-dashed-duotone animate-spin" : "i-ph:arrow-counter-clockwise-duotone")}
      onClick={onClick}
      aria-label="刷新"
    />
  )
}

function FocusButton({ isFocused, onToggle }: { isFocused: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className={cn("btn", isFocused ? "i-ph:star-fill" : "i-ph:star-duotone")}
      onClick={onToggle}
      aria-label={isFocused ? "取消收藏" : "收藏"}
    />
  )
}

function DragHandle({ setHandleRef }: { setHandleRef: (ref: HTMLElement | null) => void }) {
  return (
    <div
      ref={setHandleRef}
      className="btn i-ph:dots-six-vertical-duotone cursor-grab"
      aria-label="拖拽"
    />
  )
}

function UpdatedTime({ isError, updatedTime }: { updatedTime: number | string | undefined, isError: boolean }) {
  const [txt, setTxt] = useState<string>("")

  useEffect(() => {
    const update = () => setTxt(getRelativeTime(updatedTime ?? ""))
    update()
    const timer = setInterval(update, 60 * 1000)
    return () => clearInterval(timer)
  }, [updatedTime])

  if (isError) return "获取失败"
  return txt ? `${txt}更新` : "加载中..."
}

function useFocusWith() {
  const [isFocused, setIsFocused] = useState(false)
  const toggleFocus = useCallback(() => setIsFocused(v => !v), [])
  return { isFocused, toggleFocus }
}

function DiffNumber({ diff }: { diff: number }) {
  return (
    <AnimatePresence>
      <motion.span
        initial={{ opacity: 0, y: -15 }}
        animate={{ opacity: 0.5, y: -7 }}
        exit={{ opacity: 0, y: -15 }}
        transition={{ duration: 0.3 }}
        className={cn("absolute left-0 text-xs", diff < 0 ? "text-green" : "text-red")}
      >
        {diff > 0 ? `+${diff}` : diff}
      </motion.span>
    </AnimatePresence>
  )
}

function ExtraInfo({ item }: { item: NewsItem }) {
  if (item?.extra?.info) {
    return <>{item.extra.info}</>
  }

  if (item?.extra?.icon) {
    const { url, scale } = typeof item.extra.icon === "string"
      ? { url: item.extra.icon, scale: 1 }
      : item.extra.icon

    return (
      <img
        src={url}
        style={{ transform: `scale(${scale ?? 1})` }}
        className="h-4 inline align-middle"
        alt="icon"
        onError={e => (e.currentTarget.style.display = "none")}
      />
    )
  }

  return null
}

function NewsUpdatedTime({ date }: { date: string | number }) {
  const relativeTime = useRelativeTime(date)
  return <>{relativeTime}</>
}

function NewsListHot({ items }: { items: NewsItem[] }) {
  const { getUrl } = useResponsiveUrl()

  return (
    <ol className="flex flex-col gap-2">
      {items.map((item, i) => (
        <a
          key={item.id}
          href={getUrl(item)}
          target="_blank"
          rel="noopener noreferrer"
          title={item.extra?.hover}
          className="flex gap-2 items-center relative cursor-pointer hover:bg-neutral-400/10 rounded-md pr-1 visited:text-neutral-400 transition-all"
        >
          <span className="bg-neutral-400/10 min-w-6 flex justify-center items-center rounded-md text-sm">
            {i + 1}
          </span>
          {item.extra?.diff !== undefined && <DiffNumber diff={item.extra.diff} />}
          <span className="flex-1">
            <span className="mr-2 text-base">{item.title}</span>
            <span className="text-xs text-neutral-400/80 align-middle">
              <ExtraInfo item={item} />
            </span>
          </span>
        </a>
      ))}
    </ol>
  )
}

function NewsListTimeLine({ items }: { items: NewsItem[] }) {
  const { getUrl } = useResponsiveUrl()

  return (
    <ol className="border-s border-neutral-400/50 flex flex-col ml-1">
      {items.map(item => {
        const date = item.pubDate || item.extra?.date
        return (
          <li key={`${item.id}-${date || ""}`} className="flex flex-col">
            <span className="flex items-center gap-1 text-neutral-400/50 ml--1">
              <span>-</span>
              {date && <NewsUpdatedTime date={date} />}
              <span className="text-xs text-neutral-400/80">
                <ExtraInfo item={item} />
              </span>
            </span>
            <a
              href={getUrl(item)}
              target="_blank"
              rel="noopener noreferrer"
              title={item.extra?.hover}
              className="ml-2 px-1 hover:bg-neutral-400/10 rounded-md visited:text-neutral-400/80 cursor-pointer transition-all"
            >
              {item.title}
            </a>
          </li>
        )
      })}
    </ol>
  )
}

// 辅助函数
function getRelativeTime(date: string | number): string {
  const ts = typeof date === 'string' ? new Date(date).getTime() : date
  if (!ts) return ''
  const diff = Date.now() - ts
  if (diff < 60_000) return '刚刚'
  if (diff < 60 * 60_000) return `${Math.floor(diff / 60_000)}分钟前`
  if (diff < 24 * 60 * 60_000) return `${Math.floor(diff / (60 * 60_000))}小时前`
  return `${Math.floor(diff / (24 * 60 * 60_000))}天前`
}

function useRelativeTime(date: string | number) {
  const [time, setTime] = useState(() => getRelativeTime(date))

  useEffect(() => {
    const timer = setInterval(() => setTime(getRelativeTime(date)), 60_000)
    return () => clearInterval(timer)
  }, [date])

  return time
}

function useResponsiveUrl() {
  const { width } = useWindowSize()
  const isMobile = (width || 1024) < 768

  const getUrl = (item: NewsItem) => {
    if (isMobile && item.extra?.mobileUrl) {
      return item.extra.mobileUrl
    }
    return item.url
  }

  return { getUrl }
}

function cn(...classes: Array<string | false | undefined>) {
  return classes.filter(Boolean).join(" ")
}

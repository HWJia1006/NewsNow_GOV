// 刷新触发机制相关Hook
export { useVisibility, useSimpleVisibility, usePageActive, usePowerSaving } from './useVisibility'
export {
  useFocusDetection,
  useSimpleFocus,
  useTabFocus,
  useComprehensiveFocus
} from './useFocusDetection'
export {
  useMemoryCache,
  useLocalStorageCache,
  useCacheInvalidation,
  useSmartCache,
  useCacheManagement
} from './useCacheManagement'
export {
  useRefreshStrategy,
  useSmartRefresh,
  useEcoRefresh
} from './useRefreshStrategy'
export { useRefreshManager } from './useRefreshManager'

// 卡片组件刷新相关Hook
export { useCardRefresh, useSimpleCardRefresh } from './useCardRefresh'
export { useCardStateManager } from './useCardStateManager'

// 内容保证与去重相关Hook
export {
  useContentDeduplication,
  useSimpleContentDeduplication,
  type NewsItem,
  type ContentFingerprint,
  type DeduplicationConfig,
  type DeduplicationStats
} from './useContentDeduplication'
export {
  useContentValidation,
  useSimpleContentValidation,
  type ValidationResult,
  type FilterRule,
  type ValidationConfig
} from './useContentValidation'
export {
  useContentGuarantee,
  useSimpleContentGuarantee,
  type ContentGuaranteeResult,
  type ContentGuaranteeConfig,
  type ContentEnhancement
} from './useContentGuarantee'

// 实时板块相关Hook
export {
  useRealtimeManager,
  type RealtimeSource,
  type RealtimeSourceState,
  type RealtimeManagerConfig,
  type RealtimeStats
} from './useRealtimeManager'
export {
  useRealtimeFeed,
  useSimpleRealtimeFeed,
  type RealtimeFeedConfig,
  type RealtimeFeedItem,
  type RealtimeFeedState
} from './useRealtimeFeed'
export {
  useRealtimeStats,
  useSimpleRealtimeStats,
  type RealtimeStatsConfig,
  type PerformanceMetrics,
  type TrendDataPoint,
  type AnomalyEvent,
  type PredictionResult,
  type StatsHistory
} from './useRealtimeStats'

// 用户交互与体验优化相关Hook
export {
  useUserInteraction,
  useSimpleUserInteraction,
  type InteractionEventType,
  type InteractionEvent,
  type UserBehaviorPattern,
  type UserPreferences,
  type UserSession,
  type UserInteractionConfig
} from './useUserInteraction'
export {
  useGestureInteraction,
  useSimpleGestureInteraction,
  type GestureType,
  type GestureDirection,
  type TouchPoint,
  type GestureEvent,
  type GestureConfig,
  type GestureHandler
} from './useGestureInteraction'
export {
  useAccessibility,
  useSimpleAccessibility,
  type AccessibilityConfig,
  type AriaLabels,
  type KeyboardShortcuts,
  type FocusManager,
  type SpeechSynthesizer,
  type SpeechOptions
} from './useAccessibility'
export {
  useThemeSystem,
  useSimpleTheme,
  type ThemeType,
  type ColorPalette,
  type ThemeConfig
} from './useThemeSystem'

// 其他现有Hook
export { useSearchHistory } from './useSearchHistory'
export { useTheme } from './useTheme'
export { usePullToRefresh } from './usePullToRefresh'
export { useInfiniteScroll } from './useInfiniteScroll'
export { useDraggableOrder } from './useDraggableOrder'
export { useSearchNews } from './useSearchNews'
export { useColumnNews } from './useColumnNews'
export { useDraggable } from './useDraggable'
export { useFocusSources } from './useFocusSources'
export { useHottestSources } from './useHottestSources'
export { useRealtimeSources } from './useRealtimeSources'
export { useHomeNewsSources } from './useHomeNewsSources'
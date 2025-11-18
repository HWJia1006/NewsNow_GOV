import { useIsFetching } from '@tanstack/react-query'
import type { SourceID } from '../shared/types'
interface RefreshButtonProps {
  onRefresh?: () => void
}

export function RefreshButton({ onRefresh }: RefreshButtonProps) {
  const isFetching = useIsFetching()

  return (
    <button
      type='button'
      title='刷新'
      className={[
        'btn text-xl',
        isFetching ? 'i-ph:spinner-gap animate-spin' : 'i-ph:arrow-counter-clockwise-duotone'
      ].join(' ')}
      onClick={onRefresh}
    />
  )
}

interface RefreshSourceButtonProps {
  sourceId: SourceID
  onRefresh: (id: SourceID) => void
  isFetching: boolean
}

export function RefreshSourceButton({ sourceId, onRefresh, isFetching }: RefreshSourceButtonProps) {
  return (
    <button
      type='button'
      title='刷新此源'
      className={[
        'btn text-lg',
        isFetching ? 'i-ph:circle-dashed-duotone animate-spin' : 'i-ph:arrow-counter-clockwise-duotone'
      ].join(' ')}
      onClick={() => onRefresh(sourceId)}
    />
  )
}

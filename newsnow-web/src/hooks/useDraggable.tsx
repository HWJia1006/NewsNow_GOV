import { useState, useRef, useEffect } from 'react'

interface DragPosition {
  x: number
  y: number
}

interface UseDraggableOptions {
  disabled?: boolean
  onDragStart?: (e: DragEvent) => void
  onDragEnd?: (e: DragEvent) => void
  onDrag?: (e: DragEvent, position: DragPosition) => void
}

export function useDraggable(options: UseDraggableOptions = {}) {
  const { disabled = false, onDragStart, onDragEnd, onDrag } = options
  const [isDragging, setIsDragging] = useState(false)
  const [dragPosition, setDragPosition] = useState<DragPosition>({ x: 0, y: 0 })
  const elementRef = useRef<HTMLElement>(null)
  const dragStartPos = useRef<DragPosition>({ x: 0, y: 0 })

  useEffect(() => {
    const element = elementRef.current
    if (!element || disabled) return

    const handleDragStart = (e: DragEvent) => {
      setIsDragging(true)
      dragStartPos.current = {
        x: e.clientX,
        y: e.clientY
      }

      if (onDragStart) {
        onDragStart(e)
      }
    }

    const handleDragEnd = (e: DragEvent) => {
      setIsDragging(false)
      setDragPosition({ x: 0, y: 0 })

      if (onDragEnd) {
        onDragEnd(e)
      }
    }

    const handleDrag = (e: DragEvent) => {
      if (!isDragging) return

      const newPosition = {
        x: e.clientX - dragStartPos.current.x,
        y: e.clientY - dragStartPos.current.y
      }

      setDragPosition(newPosition)

      if (onDrag) {
        onDrag(e, newPosition)
      }
    }

    element.draggable = true
    element.addEventListener('dragstart', handleDragStart)
    element.addEventListener('dragend', handleDragEnd)
    element.addEventListener('drag', handleDrag)

    return () => {
      element.removeEventListener('dragstart', handleDragStart)
      element.removeEventListener('dragend', handleDragEnd)
      element.removeEventListener('drag', handleDrag)
    }
  }, [disabled, isDragging, onDragStart, onDragEnd, onDrag])

  return {
    elementRef,
    isDragging,
    dragPosition
  }
}
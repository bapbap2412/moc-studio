'use client'

import { Children, isValidElement, useCallback, useContext, useEffect, useId, useRef, useState, type ChangeEventHandler, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'
import { OverlayPortalContainerContext } from '@/components/admin/admin-ui'

type OptionProps = { value?: string | number; label?: string; disabled?: boolean; children?: ReactNode }
type Option = { value: string; label: string; disabled?: boolean }

function textContent(node: ReactNode): string {
  return Children.toArray(node).map((child) => {
    if (typeof child === 'string' || typeof child === 'number') return String(child)
    if (isValidElement(child)) return textContent((child.props as { children?: ReactNode }).children)
    return ''
  }).join('')
}

function getOptions(children: ReactNode): Option[] {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement(child)) return []
    const props = child.props as OptionProps
    if (child.type === 'option') {
      const label = props.label ?? textContent(props.children)
      return [{ value: String(props.value ?? label), label, disabled: props.disabled }]
    }
    if (child.type === 'optgroup') return getOptions(props.children)
    return []
  })
}

type PopupPosition = { top: number; left: number; width: number; maxHeight: number }

export function StyledSelect({
  id,
  name,
  value,
  defaultValue,
  onChange,
  required,
  disabled,
  autoComplete: _autoComplete,
  className = '',
  children,
  'aria-label': ariaLabel,
}: {
  id?: string
  name?: string
  value?: string | number
  defaultValue?: string | number
  onChange?: ChangeEventHandler<HTMLSelectElement>
  required?: boolean
  disabled?: boolean
  autoComplete?: string
  className?: string
  children: ReactNode
  'aria-label'?: string
}) {
  const options = getOptions(children)
  const portalContainer = useContext(OverlayPortalContainerContext)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const controlled = value !== undefined
  const [internalValue, setInternalValue] = useState(String(defaultValue ?? options[0]?.value ?? ''))
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [position, setPosition] = useState<PopupPosition | null>(null)
  const selectedValue = controlled ? String(value) : internalValue
  const selectedOption = options.find((option) => option.value === selectedValue) ?? options[0]

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger) return
    const rect = trigger.getBoundingClientRect()
    const containerRect = portalContainer?.current?.getBoundingClientRect()
    const safeTop = Math.max(8, (containerRect?.top ?? 0) + 8)
    const safeBottom = Math.min(window.innerHeight - 8, (containerRect?.bottom ?? window.innerHeight) - 8)
    const below = Math.max(0, safeBottom - rect.bottom - 6)
    const above = Math.max(0, rect.top - safeTop - 6)
    const estimatedHeight = Math.min(256, options.length * 34 + 8)
    const placeAbove = below < estimatedHeight && above > below
    const maxHeight = Math.max(80, Math.min(256, placeAbove ? above : below))
    const popupHeight = Math.min(estimatedHeight, maxHeight)
    const maxWidth = Math.max(120, Math.min(window.innerWidth - 16, (containerRect?.width ?? window.innerWidth) - 16))
    const width = Math.min(maxWidth, Math.max(rect.width, 192))
    const minLeft = Math.max(8, (containerRect?.left ?? 0) + 8)
    const maxLeft = Math.min(window.innerWidth - width - 8, (containerRect?.right ?? window.innerWidth) - width - 8)
    const left = Math.min(Math.max(rect.left, minLeft), Math.max(minLeft, maxLeft))
    const top = placeAbove
      ? Math.max(safeTop, rect.top - popupHeight - 6)
      : Math.min(rect.bottom + 6, safeBottom - popupHeight)
    setPosition({ top, left, width, maxHeight })
  }, [options.length, portalContainer])

  useEffect(() => {
    if (!open) return
    updatePosition()
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (triggerRef.current?.contains(target) || popupRef.current?.contains(target)) return
      setOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, updatePosition])

  function choose(option: Option) {
    if (option.disabled) return
    if (!controlled) setInternalValue(option.value)
    onChange?.({ target: { value: option.value }, currentTarget: { value: option.value } } as React.ChangeEvent<HTMLSelectElement>)
    setOpen(false)
    triggerRef.current?.focus()
  }

  function handleTriggerKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (open && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      const option = options[activeIndex]
      if (option) choose(option)
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (!open) {
        const selectedIndex = options.findIndex((option) => option.value === selectedValue)
        setActiveIndex(Math.max(0, selectedIndex))
        setOpen(true)
        return
      }
      const direction = event.key === 'ArrowUp' ? -1 : 1
      setActiveIndex((current) => (current + direction + options.length) % options.length)
    }
  }

  const popup = open && position && typeof document !== 'undefined' ? createPortal(
    <div
      ref={popupRef}
      id={listId}
      role="listbox"
      aria-label={ariaLabel}
      className="fixed z-[1000] overflow-y-auto rounded-xl border border-[#e2ded3] bg-white p-1.5 text-[#4b5735] shadow-xl shadow-black/15 ring-1 ring-black/5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      style={{ top: position.top, left: position.left, width: position.width, maxHeight: position.maxHeight }}
    >
      {options.map((option, index) => (
        <button
          key={`${option.value}-${index}`}
          type="button"
          role="option"
          aria-selected={option.value === selectedValue}
          disabled={option.disabled}
          onPointerMove={() => setActiveIndex(index)}
          onClick={() => choose(option)}
          className={`flex min-h-9 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm outline-none transition-colors ${
            index === activeIndex ? 'bg-[#f3f2ec]' : 'hover:bg-[#f3f2ec]'
          } ${option.disabled ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'} ${option.value === selectedValue ? 'font-medium text-[#4b5735]' : ''}`}
        >
          <span className="min-w-0 break-words">{option.label}</span>
          {option.value === selectedValue && <Check aria-hidden="true" className="size-4 shrink-0" />}
        </button>
      ))}
    </div>,
    portalContainer?.current ?? document.body,
  ) : null

  return (
    <>
      {name && <input type="hidden" name={name} value={selectedValue} />}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-required={required}
        onKeyDown={handleTriggerKeyDown}
        onClick={() => {
          if (disabled) return
          const selectedIndex = options.findIndex((option) => option.value === selectedValue)
          setActiveIndex(Math.max(0, selectedIndex))
          setOpen((current) => !current)
        }}
        className={`group relative inline-flex items-center justify-between gap-3 text-left ${className}`}
      >
        <span className="min-w-0 flex-1 truncate">{selectedOption?.label ?? ''}</span>
        <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-muted-foreground transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
      </button>
      {popup}
    </>
  )
}

'use client'

import { Children, isValidElement, type ChangeEventHandler, type ReactNode } from 'react'
import { Select } from '@base-ui/react/select'
import { Check, ChevronDown } from 'lucide-react'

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

export function StyledSelect({
  id,
  name,
  value,
  defaultValue,
  onChange,
  required,
  disabled,
  autoComplete,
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
  const rootValueProps = value !== undefined ? { value: String(value) } : { defaultValue: defaultValue === undefined ? undefined : String(defaultValue) }

  return (
    <Select.Root
      {...rootValueProps}
      items={options}
      name={name}
      id={id}
      required={required}
      disabled={disabled}
      autoComplete={autoComplete}
      onValueChange={(nextValue) => {
        if (onChange) onChange({ target: { value: String(nextValue ?? '') }, currentTarget: { value: String(nextValue ?? '') } } as React.ChangeEvent<HTMLSelectElement>)
      }}
    >
      <Select.Trigger id={id} aria-label={ariaLabel} className={`group relative inline-flex items-center justify-between gap-3 text-left ${className}`}>
        <Select.Value className="min-w-0 flex-1 truncate" placeholder={options[0]?.label ?? 'Chọn mục'} />
        <Select.Icon className="shrink-0"><ChevronDown aria-hidden="true" className="size-4 text-muted-foreground transition-transform duration-150 group-data-[popup-open]:rotate-180" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner side="bottom" align="start" alignItemWithTrigger={false} sideOffset={5} collisionAvoidance={{ side: 'shift', align: 'shift', fallbackAxisSide: 'none' }} className="z-[100] outline-none">
          <Select.Popup className="w-[var(--anchor-width)] min-w-48 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-xl shadow-foreground/10 ring-1 ring-black/5">
            <Select.List className="max-h-[min(16rem,var(--available-height))] overflow-y-auto">
              {options.map((option) => (
                <Select.Item
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  className="flex min-h-8 cursor-default items-center justify-between gap-3 rounded-lg px-2.5 py-1 text-[13px] outline-none transition-colors data-highlighted:bg-secondary data-disabled:cursor-not-allowed data-disabled:opacity-40 data-selected:bg-primary data-selected:font-medium data-selected:text-primary-foreground"
                >
                  <Select.ItemText className="min-w-0 break-words whitespace-normal">{option.label}</Select.ItemText>
                  <Select.ItemIndicator><Check aria-hidden="true" className="size-4" /></Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  )
}

import React from 'react'

interface ActionIconButtonProps {
  tip: string
  onClick: (e: React.MouseEvent) => void
  className?: string
  tipAlign?: 'left' | 'right' | 'center'
  tipPosition?: 'top' | 'bottom'
  children: React.ReactNode
}

/** 零原生 title 提示的轻量按钮，使用高对比 iOS 胶囊提示杜绝 Win32 透明窗黑框与浅色态黑底黑字 */
export const ActionIconButton: React.FC<ActionIconButtonProps> = ({
  tip,
  onClick,
  className = '',
  tipAlign = 'right',
  tipPosition = 'bottom',
  children
}) => {
  const alignCls =
    tipAlign === 'left'
      ? 'left-0'
      : tipAlign === 'center'
        ? 'left-1/2 -translate-x-1/2'
        : 'right-0'

  const posCls = tipPosition === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'

  return (
    <div className="group/tip relative inline-flex">
      <button type="button" onClick={onClick} className={`ios-press ${className}`}>
        {children}
      </button>
      <span
        data-keep-white="true"
        style={{
          backgroundColor: 'rgba(22, 22, 26, 0.94)',
          color: '#f8fafc',
          borderColor: 'rgba(255, 255, 255, 0.2)',
          boxShadow: '0 8px 22px rgba(0, 0, 0, 0.34), inset 0 0.5px 0 rgba(255, 255, 255, 0.24)'
        }}
        className={`pointer-events-none absolute z-50 ${posCls} ${alignCls} origin-top scale-95 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-medium opacity-0 transition-all duration-150 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover/tip:scale-100 group-hover/tip:opacity-100`}
      >
        {tip}
      </span>
    </div>
  )
}

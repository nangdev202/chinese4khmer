import type { ReactNode } from 'react'

type SiteLayoutProps = {
  children: ReactNode
  header: ReactNode
  footer: ReactNode
  overlay?: ReactNode
  mainClassName?: string
  className?: string
}

export function SiteLayout({
  children,
  header,
  footer,
  overlay,
  mainClassName,
  className,
}: SiteLayoutProps) {
  return (
    <div className={`site-shell ${className ?? ''}`.trim()}>
      {header}
      <main className={mainClassName}>{children}</main>
      {overlay}
      {footer}
    </div>
  )
}

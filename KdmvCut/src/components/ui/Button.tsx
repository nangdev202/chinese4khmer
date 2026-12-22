import type { ButtonHTMLAttributes, ReactNode } from 'react';
type Variant='primary'|'secondary'|'ghost'|'icon';
export function Button({variant='secondary',children,...props}:{variant?:Variant;children?:ReactNode}&ButtonHTMLAttributes<HTMLButtonElement>){return <button className={`ui-btn ui-btn-${variant}`} {...props}>{children}</button>}

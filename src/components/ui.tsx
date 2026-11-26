import type { ComponentProps } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
export function cn(...classes:Parameters<typeof clsx>) { return twMerge(clsx(...classes)); }
export function Button({className,type='button',...props}:ComponentProps<'button'>) {
  return <button type={type} className={cn('button',className)} {...props}/>;
}
export function Feedback({error,message}:{error?:string;message?:string}) {
  return <>{error && <p className="feedback error" role="alert">{error}</p>}{message && <p className="feedback success" role="status">{message}</p>}</>;
}

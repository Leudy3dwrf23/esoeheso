'use client';

import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export function AppointmentDetails({ action, children }: { action?: ReactNode; children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return <>
    <div className="workday-entry-actions">
      {action}
      <button type="button" className="workday-details-button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        Detalles <ChevronDown size={16} aria-hidden="true"/>
      </button>
    </div>
    <div id={id} hidden={!open} className="agenda-details workday-entry-body">{children}</div>
  </>;
}

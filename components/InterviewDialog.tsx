"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

export function InterviewDialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  return (
    <dialog ref={dialog} className="interview-dialog" aria-labelledby="dialog-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <header><h2 id="dialog-title">{title}</h2><button className="icon-only" type="button" onClick={onClose} aria-label="Close dialog"><X size={20} /></button></header>
      {children}
    </dialog>
  );
}

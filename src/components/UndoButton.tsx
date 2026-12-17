"use client";

import { useEffect } from "react";
import { Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";

// Typing and the time select keep their own undo, and an open dialog or popover owns the keys.
// The time pickers are Radix selects: a button with role combobox, and a listbox when open.
const OWN_UNDO =
  'input, textarea, select, [contenteditable], [role="combobox"], [role="listbox"], [role="dialog"]';

interface UndoButtonProps {
  canUndo: boolean;
  onUndo: () => void;
}

/** The Undo button of the editor; Ctrl+Z (Cmd+Z on macOS) does the same outside a field or dialog. */
export default function UndoButton({ canUndo, onUndo }: UndoButtonProps) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // Holding the keys repeats the event: one press is one undo.
      const isUndoKey =
        !event.repeat &&
        (event.ctrlKey || event.metaKey) &&
        !event.shiftKey &&
        !event.altKey &&
        event.key.toLowerCase() === "z";
      const target = event.target instanceof Element ? event.target : null;
      if (!isUndoKey || !canUndo || target?.closest(OWN_UNDO)) return;

      event.preventDefault();
      onUndo();
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [canUndo, onUndo]);

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={!canUndo}
      onClick={() => onUndo()}
      aria-keyshortcuts="Control+Z Meta+Z"
    >
      <Undo2 aria-hidden />
      Undo
    </Button>
  );
}

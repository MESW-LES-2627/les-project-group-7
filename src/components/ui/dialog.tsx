"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import { lockPageScroll } from "@/lib/scroll-lock";

/**
 * Accessible modal Dialog built with native HTML and React portals.
 * Follows the shadcn/ui API surface (Dialog, DialogContent, DialogHeader, etc.)
 * without requiring @radix-ui/react-dialog as a dependency.
 */

interface DialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Wraps Tab from the last control of the dialog to the first, and Shift+Tab the other way. */
function trapTab(event: KeyboardEvent, root: HTMLElement | null) {
  const dialog = root?.querySelector<HTMLElement>('[role="dialog"]');
  if (!dialog) return;
  const controls = Array.from(
    dialog.querySelectorAll<HTMLElement>(FOCUSABLE)
  ).filter((el) => el.getAttribute("aria-disabled") !== "true");
  const first = controls[0] ?? dialog;
  const last = controls[controls.length - 1] ?? dialog;
  const active = document.activeElement;
  if (event.shiftKey && (active === first || active === dialog)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  } else if (!dialog.contains(active)) {
    event.preventDefault();
    first.focus();
  }
}

/** The id of the title of the dialog, so the dialog is named by it; null while the dialog has no title. */
const TitleContext = React.createContext<{
  titleId: string;
  hasTitle: boolean;
  setHasTitle: (has: boolean) => void;
}>({ titleId: "", hasTitle: false, setHasTitle: () => {} });

/**
 * The element of the open dialog. A dropdown or a calendar opened from inside it renders there and not in
 * the body, so Tab stays between the controls of the dialog and a click on it is not a click outside.
 */
const PortalContainerContext = React.createContext<HTMLElement | null>(null);
function usePortalContainer(): HTMLElement | undefined {
  return React.useContext(PortalContainerContext) ?? undefined;
}

/** The open dialogs, the last opened on top: only that one answers the keys, so a dialog over another is not closed with it. */
const openDialogs: React.RefObject<HTMLDivElement | null>[] = [];

function Dialog({ open, onOpenChange, children }: DialogProps) {
  // Lets the focus effect find this dialog's own content, not another dialog in the page.
  const rootRef = React.useRef<HTMLDivElement>(null);
  const titleId = React.useId();
  // The latest onOpenChange, so the effect below runs on `open` only: a parent that passes a new function on
  // every render must not move this dialog to the top of the stack again.
  const onOpenChangeRef = React.useRef(onOpenChange);
  React.useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  });
  const [hasTitle, setHasTitle] = React.useState(false);

  // Escape closes the dialog; Tab and Shift+Tab stay inside it.
  React.useEffect(() => {
    if (!open) return;
    openDialogs.push(rootRef);
    const onKeyDown = (event: KeyboardEvent) => {
      if (openDialogs[openDialogs.length - 1] !== rootRef) return;
      // A dropdown or a calendar that is open took the key (Escape closes it, not the dialog).
      if (event.defaultPrevented) return;
      if (event.key === "Escape") onOpenChangeRef.current?.(false);
      if (event.key === "Tab") trapTab(event, rootRef.current);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      openDialogs.splice(openDialogs.indexOf(rootRef), 1);
    };
  }, [open]);

  // The page behind does not scroll while the dialog is open (#187).
  React.useEffect(() => {
    if (!open) return;
    return lockPageScroll();
  }, [open]);

  // Focus moves into the dialog when it opens and back to the button that opened it when it closes.
  // It depends only on `open`: a parent that passes a new onOpenChange on every render must not
  // pull the focus out of the field being typed in.
  React.useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    rootRef.current?.querySelector<HTMLElement>('[role="dialog"]')?.focus();
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="presentation"
    >
      {/* Backdrop */}
      <div
        className="backdrop-blur-xs fixed inset-0 bg-black/60"
        onClick={() => onOpenChange?.(false)}
        aria-hidden="true"
      />
      <TitleContext.Provider value={{ titleId, hasTitle, setHasTitle }}>
        {children}
      </TitleContext.Provider>
    </div>
  );
}

const DialogContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { onClose?: () => void }
>(({ className, children, onClose, ...props }, ref) => {
  const { titleId, hasTitle } = React.useContext(TitleContext);
  const [element, setElement] = React.useState<HTMLDivElement | null>(null);

  return (
    <PortalContainerContext.Provider value={element}>
      <div
        ref={(node) => {
          setElement(node);
          if (typeof ref === "function") ref(node);
          else if (ref) ref.current = node;
        }}
        className={cn(
          // overscroll-contain: at its end the dialog does not pass the scroll on to the page (#187)
          "relative z-50 max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-6 shadow-xl outline-none",
          className
        )}
        role="dialog"
        aria-modal="true"
        // Named by its title when it has one, so a screen reader says what the dialog is (#187).
        aria-labelledby={hasTitle ? titleId : undefined}
        // So the dialog itself can take the focus when it opens.
        tabIndex={-1}
        {...props}
      >
        {onClose && (
          <button
            onClick={onClose}
            className="absolute right-3 top-3 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        {children}
      </div>
    </PortalContainerContext.Provider>
  );
});
DialogContent.displayName = "DialogContent";

const DialogHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex flex-col space-y-1 pr-8", className)}
    {...props}
  />
));
DialogHeader.displayName = "DialogHeader";

const DialogTitle = React.forwardRef<
  HTMLHeadingElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => {
  const { titleId, setHasTitle } = React.useContext(TitleContext);

  React.useEffect(() => {
    setHasTitle(true);
    return () => setHasTitle(false);
  }, [setHasTitle]);

  return (
    <h3
      ref={ref}
      id={titleId}
      className={cn("text-xl font-bold text-slate-900", className)}
      {...props}
    />
  );
});
DialogTitle.displayName = "DialogTitle";

const DialogDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p ref={ref} className={cn("text-xs text-slate-500", className)} {...props} />
));
DialogDescription.displayName = "DialogDescription";

const DialogFooter = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex items-center justify-end gap-2 pt-2", className)}
    {...props}
  />
));
DialogFooter.displayName = "DialogFooter";

export {
  usePortalContainer,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
};

"use client";

import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

// The app has no ThemeProvider: dark is a class on <html> and the slate scale flips with it
// (globals.css), so the toast uses the slate classes and needs no theme prop.
const Toaster = (props: ToasterProps) => (
  <Sonner
    className="toaster group"
    toastOptions={{
      classNames: {
        toast:
          "group toast group-[.toaster]:border-slate-200 group-[.toaster]:bg-white group-[.toaster]:text-slate-900 group-[.toaster]:shadow-lg",
        actionButton:
          "group-[.toast]:bg-indigo-600 group-[.toast]:text-white group-[.toast]:focus-visible:ring-2 group-[.toast]:focus-visible:ring-indigo-500",
      },
    }}
    {...props}
  />
);

export { Toaster };

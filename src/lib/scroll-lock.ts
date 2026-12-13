/**
 * Stops the page from scrolling while a dialog is open, so a wheel turn on the dialog does not move the
 * page behind it (#187). Dialogs can open over each other: the page stays locked until the last one
 * closes. The width of the scrollbar that disappears is kept as padding, so the page does not shift.
 */

let openDialogs = 0;
let before = { overflow: "", paddingRight: "" };

/** Locks the page; call the returned function once, when the dialog closes. */
export function lockPageScroll(): () => void {
  const body = document.body;
  if (openDialogs === 0) {
    before = {
      overflow: body.style.overflow,
      paddingRight: body.style.paddingRight,
    };
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    body.style.overflow = "hidden";
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
  }
  openDialogs += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    openDialogs -= 1;
    if (openDialogs === 0) {
      body.style.overflow = before.overflow;
      body.style.paddingRight = before.paddingRight;
    }
  };
}

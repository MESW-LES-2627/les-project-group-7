/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, afterEach } from "vitest";
import { lockPageScroll } from "./scroll-lock";

describe("lockPageScroll: the page behind an open dialog does not scroll (#187)", () => {
  afterEach(() => {
    document.body.style.overflow = "";
    document.body.style.paddingRight = "";
  });

  it("stops the page from scrolling, and lets it scroll again when released", () => {
    const release = lockPageScroll();
    expect(document.body.style.overflow).toBe("hidden");
    release();
    expect(document.body.style.overflow).toBe("");
  });

  it("keeps the page locked until the last of two dialogs closes", () => {
    const releaseCard = lockPageScroll();
    const releaseConfirm = lockPageScroll();
    releaseConfirm();
    expect(document.body.style.overflow).toBe("hidden");
    releaseCard();
    expect(document.body.style.overflow).toBe("");
  });

  it("puts back what the page had before", () => {
    document.body.style.overflow = "clip";
    const release = lockPageScroll();
    release();
    expect(document.body.style.overflow).toBe("clip");
  });

  it("releasing twice does not unlock for another dialog still open", () => {
    const releaseA = lockPageScroll();
    const releaseB = lockPageScroll();
    releaseA();
    releaseA();
    expect(document.body.style.overflow).toBe("hidden");
    releaseB();
    expect(document.body.style.overflow).toBe("");
  });
});

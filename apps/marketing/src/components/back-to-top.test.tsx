// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { BackToTop } from "@/components/back-to-top";

afterEach(() => vi.unstubAllGlobals());

it("returns the visitor to the top after scrolling down", async () => {
  const scrollTo = vi.fn();
  vi.stubGlobal("scrollTo", scrollTo);
  vi.stubGlobal("scrollY", 700);
  const user = userEvent.setup();
  render(<BackToTop />);
  fireEvent.scroll(window);
  await user.click(screen.getByRole("button", { name: "Return to top" }));
  expect(scrollTo).toHaveBeenCalledWith({ behavior: "smooth", top: 0 });
});

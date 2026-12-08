// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { PhoneField } from "@/components/phone-field";

it("formats typing and submits the formatted phone value", async () => {
  const user = userEvent.setup();
  render(<form aria-label="Customer"><PhoneField label="Phone" name="phone" /></form>);
  const input = screen.getByRole("textbox", { name: "Phone" });
  expect(input).toBeInvalid();
  await user.type(input, "8704232037");
  expect(input).toHaveValue("(870) 423-2037");
  expect(input).toBeValid();
  expect(new FormData(screen.getByRole("form") as HTMLFormElement).get("phone")).toBe("(870) 423-2037");
  await user.clear(input);
  await user.type(input, "870");
  expect(input).toBeInvalid();
});

it("formats an existing value and allows an optional phone to be cleared", async () => {
  const user = userEvent.setup();
  render(<PhoneField label="Phone" name="phone" value="+1 8704232037" required={false} />);
  const input = screen.getByRole("textbox", { name: "Phone" });
  expect(input).toHaveValue("(870) 423-2037");
  await user.clear(input);
  expect(input).toBeValid();
});

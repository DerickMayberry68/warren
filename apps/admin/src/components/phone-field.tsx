"use client";

import { useState } from "react";
import { Field, Input, displayPhone, formatPhoneInput } from "@warren/ui";

/** US phone input that formats as you type: (870) 423-2037. */
export function PhoneField({ label, name, value, required = true }: { label: string; name: string; value?: string | null; required?: boolean }) {
  const [phone, setPhone] = useState(() => value ? displayPhone(value) : "");
  return <Field label={label}>
    <Input name={name} type="tel" inputMode="tel" autoComplete="tel" placeholder="(870) 423-2037" value={phone}
      onChange={event => setPhone(formatPhoneInput(event.target.value))} required={required} maxLength={14}
      pattern="\(\d{3}\) \d{3}-\d{4}" title="10-digit phone number, like (870) 423-2037" />
  </Field>;
}

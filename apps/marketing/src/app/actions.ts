"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@warren/supabase/server";
import { normalizePhone } from "@warren/ui";

export type ContactActionState = {
  ok: boolean;
  message: string;
};

const initialError = {
  ok: false,
  message: "Something went wrong. Please call the shop at (870) 423-2037.",
};

function readRequiredString(formData: FormData, key: string) {
  const value = formData.get(key);

  if (typeof value !== "string") {
    return "";
  }

  return value.trim();
}

export async function submitContact(
  _previousState: ContactActionState,
  formData: FormData,
): Promise<ContactActionState> {
  const trap = readRequiredString(formData, "company");

  if (trap) {
    return {
      ok: true,
      message: "Thanks. We will be in touch.",
    };
  }

  const name = readRequiredString(formData, "name");
  const email = readRequiredString(formData, "email");
  const rawPhone = readRequiredString(formData, "phone");
  const phone = rawPhone ? normalizePhone(rawPhone) : null;
  const service = readRequiredString(formData, "service") || "General inquiry";
  const message = readRequiredString(formData, "message");

  if (!name || !email || !message) {
    return {
      ok: false,
      message: "Name, email, and message are required.",
    };
  }

  if (!email.includes("@")) {
    return {
      ok: false,
      message: "Please enter a valid email address.",
    };
  }

  if (rawPhone && !phone) {
    return {
      ok: false,
      message: "Please enter a 10-digit phone number, or leave it blank.",
    };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.from("contacts").insert({
      email,
      message,
      name,
      phone,
      service,
      source: "marketing",
      status: "new",
    });

    if (error) {
      return {
        ok: false,
        message: error.message,
      };
    }

    revalidatePath("/");

    return {
      ok: true,
      message: "Thanks. Your request has been saved.",
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes("Missing NEXT_PUBLIC")) {
      return {
        ok: false,
        message:
          "Contact storage is not configured yet. Add the Warren Supabase env vars, then try again.",
      };
    }

    return initialError;
  }
}

export type ServiceRequestState = ContactActionState & {
  values?: Record<string, string>;
};

const requestFields = ["name", "email", "phone", "service", "equipment", "address", "where", "details"] as const;

/** Service or repair order: becomes a New job on the shop's schedule (submit_service_request in Postgres). */
export async function submitServiceRequest(
  _previousState: ServiceRequestState,
  formData: FormData,
): Promise<ServiceRequestState> {
  if (readRequiredString(formData, "company")) {
    return { ok: true, message: "Thanks. Your request was received." };
  }

  const values = Object.fromEntries(
    requestFields.map((key) => [key, readRequiredString(formData, key)]),
  ) as Record<(typeof requestFields)[number], string>;
  const fail = (message: string): ServiceRequestState => ({ ok: false, message, values });

  if (requestFields.some((key) => !values[key])) {
    return fail("Please fill in every field so we can schedule the work.");
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(values.email)) {
    return fail("Please enter a valid email address.");
  }
  const phone = normalizePhone(values.phone);
  if (!phone) {
    return fail("Please enter a 10-digit phone number.");
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("submit_service_request", {
      p_name: values.name,
      p_email: values.email,
      p_phone: phone,
      p_service: values.service,
      p_equipment: values.equipment,
      p_address: values.address,
      p_where: values.where,
      p_details: values.details,
    });

    if (error) {
      // Validation messages raised by the database are written for customers; anything else is not.
      return fail(/^(Please|Too many)/.test(error.message) ? error.message : initialError.message);
    }

    return {
      ok: true,
      message: `Thanks. Your request #${data} was received. We'll contact you to get it on the schedule.`,
    };
  } catch {
    return fail(initialError.message);
  }
}

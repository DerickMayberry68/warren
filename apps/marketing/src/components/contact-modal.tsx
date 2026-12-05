"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, CheckCircle2, Loader2, X } from "lucide-react";
import { formatPhoneInput } from "@warren/ui";
import {
  type ContactActionState,
  type ServiceRequestState,
  submitContact,
  submitServiceRequest,
} from "@/app/actions";

const initialState: ContactActionState = {
  ok: false,
  message: "",
};

const services = [
  "Welding or fabrication",
  "Portable welding",
  "Trailer, truck, or implement repair",
  "Generator inquiry",
  "Parts and service",
  "DewEze or Deutz equipment",
];

type ContactModalProps = {
  className?: string;
  label: string;
  tone?: "solid" | "outline" | "dark";
};

type Mode = "order" | "question";

const tones = {
  solid:
    "bg-[#d9762a] text-[#17130f] hover:bg-[#ee9a4d]",
  outline:
    "border border-[#f7f0e2]/28 text-[#f7f0e2] hover:border-[#f7f0e2]/60 hover:bg-[#f7f0e2]/8",
  dark:
    "bg-[#17130f] text-[#f7f0e2] hover:bg-[#2a2119]",
};

const inputClass =
  "h-11 rounded-md border border-[#2a2119]/16 bg-white px-3 font-normal outline-none transition focus:border-[#8f3f21] focus:ring-2 focus:ring-[#d9762a]/25";
const textareaClass =
  "min-h-32 rounded-md border border-[#2a2119]/16 bg-white p-3 font-normal outline-none transition focus:border-[#8f3f21] focus:ring-2 focus:ring-[#d9762a]/25";
const labelClass = "grid gap-2 text-sm font-semibold";

export function ContactModal({
  className = "",
  label,
  tone = "solid",
}: ContactModalProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("order");
  // Bumped on every open so each visit starts with a fresh form.
  const [session, setSession] = useState(0);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    closeRef.current?.focus();

    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <>
      <button
        className={`inline-flex h-12 items-center justify-center gap-2 rounded-md px-5 text-sm font-bold transition ${tones[tone]} ${className}`}
        onClick={() => {
          setSession((value) => value + 1);
          setOpen(true);
        }}
        type="button"
      >
        {label}
        <ArrowRight className="size-4" />
      </button>

      {/* Rendered on <body> so a parent with a transform or overflow (like the generator carousel)
          can't trap or clip the full-screen dialog. */}
      {open ? createPortal(
        <div
          aria-labelledby={titleId}
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#17130f]/78 p-4 backdrop-blur-sm"
          role="dialog"
        >
          <button
            aria-label="Close request form"
            className="absolute inset-0 cursor-default"
            onClick={close}
            type="button"
          />
          <div className="relative max-h-[92svh] w-full max-w-2xl overflow-y-auto rounded-lg border border-[#f7f0e2]/16 bg-[#f4efe5] text-[#17130f] shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#2a2119]/12 p-5 sm:p-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#8f3f21]">
                  Warren Welding
                </p>
                <h2 className="mt-2 text-2xl font-semibold" id={titleId}>
                  Start a shop request
                </h2>
              </div>
              <button
                aria-label="Close request form"
                className="rounded-md p-2 text-[#5d5147] transition hover:bg-[#2a2119]/8 hover:text-[#17130f]"
                onClick={close}
                ref={closeRef}
                type="button"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="px-5 pt-5 sm:px-6 sm:pt-6">
              <div
                aria-label="Request type"
                className="grid grid-cols-2 gap-1 rounded-md border border-[#2a2119]/14 bg-white p-1 text-sm font-bold"
                role="radiogroup"
              >
                {(
                  [
                    ["order", "Service or repair order"],
                    ["question", "Question or quote"],
                  ] as const
                ).map(([value, text]) => (
                  <button
                    aria-checked={mode === value}
                    className={`rounded px-3 py-2.5 transition ${
                      mode === value
                        ? "bg-[#17130f] text-[#f7f0e2]"
                        : "text-[#5d5147] hover:bg-[#2a2119]/6"
                    }`}
                    key={value}
                    onClick={() => setMode(value)}
                    role="radio"
                    type="button"
                  >
                    {text}
                  </button>
                ))}
              </div>
            </div>

            {mode === "order" ? (
              <OrderForm key={`order-${session}`} onDone={close} />
            ) : (
              <QuestionForm key={`question-${session}`} onDone={close} />
            )}
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}

function Notice({ state }: { state: ContactActionState }) {
  if (!state.message) {
    return null;
  }

  return (
    <p
      aria-live="polite"
      className={`rounded-md border p-3 text-sm ${
        state.ok
          ? "border-green-700/20 bg-green-700/10 text-green-900"
          : "border-[#8f3f21]/20 bg-[#d9762a]/12 text-[#6f2f19]"
      }`}
    >
      {state.message}
    </p>
  );
}

function Footer({ pending }: { pending: boolean }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-[#6a5b50]">
        Prefer the phone? Call (870) 423-2037.
      </p>
      <button
        className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[#17130f] px-5 text-sm font-bold text-[#f7f0e2] transition hover:bg-[#2a2119] disabled:cursor-not-allowed disabled:opacity-65"
        disabled={pending}
        type="submit"
      >
        {pending ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Sending
          </>
        ) : (
          "Send request"
        )}
      </button>
    </div>
  );
}

function Sent({ message, onDone }: { message: string; onDone: () => void }) {
  return (
    <div aria-live="polite" className="grid gap-5 p-5 sm:p-6">
      <div className="flex items-start gap-3 rounded-md border border-green-700/20 bg-green-700/10 p-4 text-green-900">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
        <p>{message}</p>
      </div>
      <button
        className="inline-flex h-11 items-center justify-center rounded-md bg-[#17130f] px-5 text-sm font-bold text-[#f7f0e2] transition hover:bg-[#2a2119] sm:justify-self-end"
        onClick={onDone}
        type="button"
      >
        Done
      </button>
    </div>
  );
}

function SpamTrap() {
  return (
    <input
      aria-hidden="true"
      autoComplete="off"
      className="hidden"
      name="company"
      tabIndex={-1}
      type="text"
    />
  );
}

/** Service or repair order: saved as a New job on the shop's schedule. */
function OrderForm({ onDone }: { onDone: () => void }) {
  const [state, formAction, pending] = useActionState<ServiceRequestState, FormData>(
    submitServiceRequest,
    initialState,
  );
  const [phone, setPhone] = useState("");
  const values = state.values ?? {};

  if (state.ok) {
    return <Sent message={state.message} onDone={onDone} />;
  }

  return (
    // Keep what the customer typed if the request comes back with an error.
    <form action={formAction} className="grid gap-5 p-5 sm:p-6" onReset={(event) => event.preventDefault()}>
      <SpamTrap />
      <p className="text-sm text-[#5d5147]">
        Tell us what needs work. We&apos;ll review it and contact you to get it on the schedule.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          Name
          <input autoComplete="name" className={inputClass} defaultValue={values.name} maxLength={160} name="name" required type="text" />
        </label>
        <label className={labelClass}>
          Email
          <input autoComplete="email" className={inputClass} defaultValue={values.email} maxLength={254} name="email" required type="email" />
        </label>
        <label className={labelClass}>
          Phone
          <input
            autoComplete="tel"
            className={inputClass}
            inputMode="tel"
            maxLength={14}
            name="phone"
            onChange={(event) => setPhone(formatPhoneInput(event.target.value))}
            pattern="\(\d{3}\) \d{3}-\d{4}"
            placeholder="(870) 555-0123"
            required
            title="10-digit phone number"
            type="tel"
            value={phone}
          />
        </label>
        <label className={labelClass}>
          Service
          <select className={inputClass} defaultValue={values.service ?? services[0]} name="service" required>
            {services.map((service) => (
              <option key={service}>{service}</option>
            ))}
          </select>
        </label>
      </div>

      <label className={labelClass}>
        Equipment
        <input
          className={inputClass}
          defaultValue={values.equipment}
          maxLength={500}
          name="equipment"
          placeholder="Make, model, and serial number if you have it"
          required
          type="text"
        />
      </label>

      <label className={labelClass}>
        Your address
        <input
          autoComplete="street-address"
          className={inputClass}
          defaultValue={values.address}
          maxLength={500}
          name="address"
          placeholder="Street, city, state"
          required
          type="text"
        />
      </label>

      <fieldset className="grid gap-2 text-sm">
        <legend className="mb-2 font-semibold">Where should the work happen?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(
            [
              ["shop", "I'll bring it to the shop"],
              ["field", "Come to my location"],
            ] as const
          ).map(([value, text]) => (
            <label
              className="flex items-center gap-3 rounded-md border border-[#2a2119]/16 bg-white px-3 py-3 has-[:checked]:border-[#8f3f21] has-[:checked]:ring-2 has-[:checked]:ring-[#d9762a]/25"
              key={value}
            >
              <input
                className="size-4 accent-[#8f3f21]"
                defaultChecked={values.where === value}
                name="where"
                required
                type="radio"
                value={value}
              />
              {text}
            </label>
          ))}
        </div>
      </fieldset>

      <label className={labelClass}>
        What needs to be done?
        <textarea className={textareaClass} defaultValue={values.details} maxLength={4000} name="details" required />
      </label>

      <Notice state={state} />
      <Footer pending={pending} />
    </form>
  );
}

/** General question or quote request: saved to inquiries, not the schedule. */
function QuestionForm({ onDone }: { onDone: () => void }) {
  const [state, formAction, pending] = useActionState(submitContact, initialState);
  const [phone, setPhone] = useState("");

  if (state.ok) {
    return <Sent message={state.message} onDone={onDone} />;
  }

  return (
    <form action={formAction} className="grid gap-5 p-5 sm:p-6">
      <SpamTrap />

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          Name
          <input autoComplete="name" className={inputClass} name="name" required type="text" />
        </label>
        <label className={labelClass}>
          Email
          <input autoComplete="email" className={inputClass} name="email" required type="email" />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          <span>
            Phone <span className="font-normal opacity-70">(optional)</span>
          </span>
          <input
            autoComplete="tel"
            className={inputClass}
            inputMode="tel"
            maxLength={14}
            name="phone"
            onChange={(event) => setPhone(formatPhoneInput(event.target.value))}
            pattern="\(\d{3}\) \d{3}-\d{4}"
            placeholder="(870) 555-0123"
            title="10-digit phone number"
            type="tel"
            value={phone}
          />
        </label>
        <label className={labelClass}>
          Service
          <select className={inputClass} name="service">
            {services.map((service) => (
              <option key={service}>{service}</option>
            ))}
          </select>
        </label>
      </div>

      <label className={labelClass}>
        What can we help with?
        <textarea className={textareaClass} name="message" required />
      </label>

      <Notice state={state} />
      <Footer pending={pending} />
    </form>
  );
}

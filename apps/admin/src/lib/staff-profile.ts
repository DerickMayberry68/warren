import { normalizePhone } from "@warren/ui";

export type StaffProfile = {
  first_name: string;
  last_name: string;
  phone: string;
  job_title: string;
};

export function readStaffProfile(form: FormData): { profile: StaffProfile; error?: string } {
  const read = (key: string) => String(form.get(key) ?? "").trim();
  const profile = { first_name: read("first_name"), last_name: read("last_name"), phone: read("phone"), job_title: read("job_title") };
  if (!profile.first_name || !profile.last_name) return { profile, error: "First name and last name are required." };
  if (profile.first_name.length > 100 || profile.last_name.length > 100) return { profile, error: "Names must be 100 characters or fewer." };
  if (profile.job_title.length > 100) return { profile, error: "Job title must be 100 characters or fewer." };
  if (profile.phone) {
    const phone = normalizePhone(profile.phone);
    if (!phone) return { profile, error: "Enter a 10-digit phone number, like (870) 423-2037, or leave it blank." };
    profile.phone = phone;
  }
  return { profile };
}

export function staffProfileFromMetadata(metadata: Record<string, unknown>): StaffProfile {
  const text = (key: string) => typeof metadata[key] === "string" ? metadata[key] as string : "";
  return { first_name: text("first_name"), last_name: text("last_name"), phone: text("phone"), job_title: text("job_title") };
}

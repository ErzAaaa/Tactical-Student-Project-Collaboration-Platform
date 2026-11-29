"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { dataClient } from "@/lib/data";
import { Button, Input } from "@/components/ui/primitives";

export default function OnboardingPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [faculty, setFaculty] = useState("");
  const [bio, setBio] = useState("");
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void dataClient.getCurrentUser().then((profile) => {
      setName(profile?.name ?? "");
      setLoading(false);
    });
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!name.trim() || !institution.trim() || !faculty.trim() || !consent) {
      setError("Name, institution, faculty, and privacy consent are required.");
      return;
    }

    setSaving(true);
    const response = await fetch("/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: name.trim(),
        institution: institution.trim(),
        faculty: faculty.trim(),
        bio: bio.trim(),
        privacy_consent: true,
        onboarding_completed: true,
      }),
    });
    setSaving(false);
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      setError(body.error || "Unable to complete onboarding.");
      return;
    }
    router.replace("/projects");
  };

  if (loading) {
    return <div className="text-sm text-slate-600">Loading profile...</div>;
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="mx-auto max-w-xl space-y-5 rounded-xl border border-slate-200 bg-white p-6"
    >
      <div>
        <h1 className="text-2xl font-bold">Complete your profile</h1>
        <p className="mt-1 text-sm text-slate-600">
          Institution and faculty are required.
        </p>
      </div>
      <label className="block space-y-1 text-sm font-medium">
        Name
        <Input label="Name" value={name} onChange={(event) => setName(event.target.value)} required />
      </label>
      <label className="block space-y-1 text-sm font-medium">
        Institution
        <Input
          label="Institution"
          value={institution}
          onChange={(event) => setInstitution(event.target.value)}
          required
        />
      </label>
      <label className="block space-y-1 text-sm font-medium">
        Faculty
        <Input label="Faculty" value={faculty} onChange={(event) => setFaculty(event.target.value)} required />
      </label>
      <label className="block space-y-1 text-sm font-medium">
        Bio
        <textarea
          className="w-full rounded-lg border border-slate-300 px-3 py-2"
          value={bio}
          onChange={(event) => setBio(event.target.value)}
          maxLength={300}
        />
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
          required
        />
        <span>I have read and consent to the draft privacy notice.</span>
      </label>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <Button type="submit" disabled={saving}>
        {saving ? "Saving..." : "Complete onboarding"}
      </Button>
    </form>
  );
}

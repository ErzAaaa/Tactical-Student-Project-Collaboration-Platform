export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-4 rounded-xl border border-slate-200 bg-white p-6">
      <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">DRAFT</p>
      <h1 className="text-2xl font-bold">Privacy Notice</h1>
      <p className="text-sm leading-7 text-slate-700">
        ShowUp is being developed and this privacy notice is a draft. ShowUp may process
        account identifiers, profile details, institution, faculty, Proof-of-Work links,
        application pitches, and notifications. GitHub public repository information may
        be imported from GitHub. OAuth tokens are not stored. If an optional AI provider
        is enabled, only application and role evidence needed for a match insight may be
        sent to that provider, without names, faculty, photos, URLs, or reliability data.
        Final retention, provider, and account deletion terms are pending review.
      </p>
    </article>
  );
}

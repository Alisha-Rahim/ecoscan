import Link from "next/link";

export default function PrivacyPage() {
  return (
    <section className="flex flex-1 flex-col gap-5 px-5 py-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-green-900">
          Privacy Policy
        </h1>
        <p className="mt-1 text-sm text-green-900">
          How EcoScan handles your photos, location, and account data.
        </p>
      </div>

      <div className="flex flex-col gap-4 rounded-2xl border border-green-100 bg-white p-5 text-sm leading-relaxed text-green-950 shadow-xs">
        <div>
          <h2 className="text-base font-semibold text-green-900">
            1. Photos are not stored
          </h2>
          <p className="mt-1 text-green-900">
            When you scan an item, your photo is resized in your browser and
            sent to the server in memory for AI classification, then immediately
            discarded. EcoScan never saves uploaded photos to disk or cloud
            storage.
          </p>
        </div>

        <div>
          <h2 className="text-base font-semibold text-green-900">
            2. Location is used only when you tap
          </h2>
          <p className="mt-1 text-green-900">
            EcoScan never tracks your location in the background and never
            stores your coordinates on your profile. Browser location is
            requested only when you tap{" "}
            <span className="font-semibold">Find disposal point</span>,{" "}
            <span className="font-semibold">Use my current location</span>, or{" "}
            <span className="font-semibold">Check in here</span> to find nearby
            drop-off points or verify a 100-meter check-in.
          </p>
        </div>

        <div>
          <h2 className="text-base font-semibold text-green-900">
            3. How to delete your account
          </h2>
          <p className="mt-1 text-green-900">
            You can delete your account at any time from the{" "}
            <Link
              href="/profile"
              className="font-semibold text-green-800 underline underline-offset-2"
            >
              Profile
            </Link>{" "}
            tab by tapping{" "}
            <span className="font-semibold">Delete my account</span> and
            confirming. This permanently removes your profile, scan history,
            corrections, points ledger, and sign-in account.
          </p>
        </div>
      </div>

      <Link
        href="/"
        className="flex min-h-[48px] w-full items-center justify-center rounded-xl border border-green-200 bg-white px-4 text-sm font-semibold text-green-900 active:bg-green-50"
      >
        Back to Scan
      </Link>
    </section>
  );
}

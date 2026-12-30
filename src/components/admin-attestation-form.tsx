"use client";

import { useActionState, type ReactNode } from "react";
import { attestOfficialSourcesAction } from "@/app/admin/(console)/review-queue/actions";

const initialState = { status: "idle" as const, message: "" };

export function AdminAttestationForm({ children }: { children: ReactNode }) {
  const [state, formAction, pending] = useActionState(attestOfficialSourcesAction, initialState);

  return (
    <form action={formAction}>
      {children}
      <div className="space-y-3 border-t border-white/[0.07] bg-black/20 px-5 py-4">
        {state.message && <p role={state.status === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${state.status === "error" ? "border-rose-400/20 bg-rose-400/10 text-rose-200" : "border-emerald-400/20 bg-emerald-400/10 text-emerald-200"}`}>{state.message}</p>}
        <label className="block text-xs font-semibold text-slate-300">Attestation note
          <input name="note" required minLength={5} maxLength={500} className="mt-2 w-full rounded-xl border border-white/10 bg-[#0b1018] px-4 py-3 text-sm text-white outline-none focus:border-cyan-400/60" placeholder="What you checked, for example: opened homepage and docs, both run by the provider"/>
        </label>
        <label className="flex items-start gap-3 text-xs leading-5 text-slate-300">
          <input type="checkbox" name="confirmed" value="yes" required className="mt-1"/>
          I opened the homepage and documentation of every selected API, and they belong to the named provider.
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">This does not publish anything. The automated verifier still runs its own checks first.</p>
          <button type="submit" disabled={pending} className="rounded-xl bg-gradient-to-r from-rose-500 to-red-600 px-5 py-3 text-xs font-extrabold text-white disabled:opacity-50">{pending ? "Saving…" : "Attest selected sources"}</button>
        </div>
      </div>
    </form>
  );
}

// Shown while an agent prices a package: exactly what they receive per booking
// (price − 6%, whatever way the pilgrim pays) and why 6%. Updates live.
import React, { useState } from "react";
import { TrendingUp, ChevronDown, ChevronUp } from "lucide-react";
import { agentCutFor, AGENT_CUT_PCT, AGENT_CUT_BREAKDOWN } from "../../../../paymentPlans/agentCut";

const fmtUsd = (n) => `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function AgentPayoutNotice({ priceUsd }) {
  const [open, setOpen] = useState(false);
  const price = Number(priceUsd);
  const c = Number.isFinite(price) && price > 0 ? agentCutFor(price) : null;

  return (
    <div className="rounded-2xl p-4 space-y-2 mt-1 text-sm" style={{ background: "#F0F8F0", border: "1px solid #C8DFC8", color: "#1f4d2e" }}>
      <div className="flex items-center gap-2">
        <TrendingUp className="h-4 w-4" style={{ color: "#C9A84C" }} />
        <span className="text-xs font-bold uppercase tracking-wider" style={{ color: "#4a7c5f" }}>What you receive (per adult booking)</span>
      </div>

      {c ? (
        <>
          <div className="flex justify-between"><span>Pilgrim pays</span><span className="font-semibold">{fmtUsd(c.amount)}</span></div>
          <div className="flex justify-between"><span>Umrah Market standard fee ({AGENT_CUT_PCT}%)</span><span className="font-semibold" style={{ color: "#dc2626" }}>−{fmtUsd(c.cut)}</span></div>
          <div className="flex justify-between pt-2" style={{ borderTop: "1px solid #C8DFC8" }}>
            <span className="font-bold">You receive</span><span className="font-bold" style={{ color: "#0D3D2B" }}>{fmtUsd(c.share)}</span>
          </div>
        </>
      ) : (
        <p>Enter the adult price to see exactly what you will receive.</p>
      )}

      <p className="text-xs leading-relaxed" style={{ color: "#4a7c5f" }}>
        The same {AGENT_CUT_PCT}% applies however the pilgrim pays: M-Pesa, card, Paystack, pay in bits or Lipa Mdogo Mdogo.
        Payment provider fees and the cost of sending the money to you come out of the {AGENT_CUT_PCT}%, so nothing else is deducted.
      </p>

      <button type="button" onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-1 text-xs font-semibold hover:underline">
        Why {AGENT_CUT_PCT}%? {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>
      {open && (
        <div className="space-y-1 text-xs">
          {(c ? c.lines : AGENT_CUT_BREAKDOWN).map((l) => (
            <div key={l.key} className="flex justify-between gap-3">
              <span>{l.label} <span className="opacity-70">({l.why})</span></span>
              <span className="whitespace-nowrap font-semibold">{l.pct}%{c ? ` · ${fmtUsd(l.amount)}` : ""}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

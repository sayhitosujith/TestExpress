import { CAPABILITIES, PLANS, capabilitiesOf, priceLabel } from "./plans";

const SKY = "var(--theme-500)";
const NAVY = "var(--theme-navy)";

/**
 * Every capability against every plan, as one grid.
 *
 * The carousel shows one tier at a time and only what each tier adds, so
 * "does Pro include export?" means reading back through earlier cards. This
 * answers it in a row. Built from the same catalogue as the cards
 * (capabilitiesOf already folds in earlier tiers), so the two cannot disagree.
 * Rows are limited to capabilities some plan actually carries: a row of dashes
 * would advertise a feature nobody can buy.
 *
 * @param {{onChoose: (plan: string) => void}} props `onChoose` gets the plan's
 *   value, the same callback the carousel's "Get started" uses.
 */
export default function PlanComparison({ onChoose }) {
  const included = PLANS.map((plan) => new Set(capabilitiesOf(plan.value)));
  const rows = CAPABILITIES.filter((c) => included.some((set) => set.has(c.id)));
  const name = (plan) => plan.label || plan.value;

  return (
    // Scrolls sideways on a phone; the capability column stays pinned so a
    // tick is never separated from what it stands for.
    <div className="overflow-x-auto rounded-2xl border border-[#e2e8f0] bg-white shadow-lg text-left">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <caption className="sr-only">Capabilities included in each plan</caption>
        <thead>
          <tr className="bg-[#f8fafc]">
            <th scope="col" className="sticky left-0 z-10 bg-[#f8fafc] px-4 py-4 text-xs font-bold uppercase tracking-wide text-[#64748b]">
              Capability
            </th>
            {PLANS.map((plan) => (
              <th key={plan.value} scope="col" className="px-4 py-4 text-center">
                <div className="font-black uppercase tracking-wide" style={{ color: NAVY }}>{name(plan)}</div>
                <div className="mt-1 text-xs font-semibold text-[#475569]">{priceLabel(plan)}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cap) => (
            <tr key={cap.id} className="border-t border-[#f1f5f9]">
              <th scope="row" className="sticky left-0 z-10 min-w-[160px] sm:min-w-[280px] bg-white px-4 py-3 font-medium text-[#334155]">
                {cap.label}
              </th>
              {PLANS.map((plan, i) => (
                <td key={plan.value} className="px-4 py-3 text-center">
                  {included[i].has(cap.id) ? (
                    <span className="font-black" style={{ color: SKY }} aria-label="Included">✓</span>
                  ) : (
                    <span className="text-[#cbd5e1]" aria-label="Not included">—</span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-[#e2e8f0]">
            <td className="sticky left-0 z-10 bg-white" />
            {PLANS.map((plan) => (
              <td key={plan.value} className="px-3 py-4 text-center">
                <button
                  onClick={() => onChoose(plan.value)}
                  className="whitespace-nowrap rounded-full px-4 py-2 text-xs font-black uppercase tracking-wide text-white shadow hover:shadow-md transition-shadow"
                  style={{ background: SKY }}
                  aria-label={`Get started with ${name(plan)}`}
                >
                  Get started
                </button>
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

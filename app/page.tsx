import { Intake } from "@/components/intake";
import { RULES } from "@/lib/engine/rules";
import { LABELS } from "@/lib/engine/taxonomy";

export default function Home() {
  return (
    <div className="wrap">
      <section className="hero">
        <div>
          <span className="eyebrow">Contract review · private by default</span>
          <h1>Find the clauses that <mark>quietly cost you</mark>, before you sign.</h1>
          <p className="lede">
            ContractIQ reads a contract the way a careful reviewer does: it maps every clause, flags{" "}
            {RULES.length} kinds of one-sided terms, and tells you what to ask for instead. Each finding is
            highlighted in the document itself, so you can check it in seconds.
          </p>
          <div className="legend">
            <span><i style={{ background: "var(--crit)" }} />critical</span>
            <span><i style={{ background: "var(--high)" }} />high</span>
            <span><i style={{ background: "var(--med)" }} />medium</span>
            <span><i style={{ background: "var(--low)" }} />low</span>
          </div>
        </div>
        <Intake />
      </section>
      <section className="pillars">
        <div className="card">
          <span className="eyebrow">01 · Evidence</span>
          <h3>Every flag quotes the contract</h3>
          <p>Findings point at exact character ranges in your document. Nothing is summarised away and nothing is invented.</p>
        </div>
        <div className="card">
          <span className="eyebrow">02 · Your side</span>
          <h3>Risk depends on who you are</h3>
          <p>An auto-renewal hurts the customer; net-90 payment hurts the vendor. Switch perspective and the score re-weights.</p>
        </div>
        <div className="card">
          <span className="eyebrow">03 · Private</span>
          <h3>Runs in your browser</h3>
          <p>{Object.keys(LABELS).length} clause types, {RULES.length} rules, no upload. An optional Claude review is checked quote by quote against your text.</p>
        </div>
      </section>
    </div>
  );
}

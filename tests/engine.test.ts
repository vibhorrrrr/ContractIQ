import { describe, expect, it } from "vitest";
import { analyze } from "../lib/engine/analyze";
import { SAMPLES } from "../lib/samples";
import { toNumber } from "../lib/engine/rules";
import { normalise } from "../lib/engine/segment";

describe("labelled sample contracts", () => {
  for (const s of SAMPLES) {
    const a = analyze(s.text, s.perspective);
    const fired = new Set(a.findings.map((f) => f.rule));
    it(`${s.id}: fires every expected rule`, () => {
      expect(s.expect.filter((r) => !fired.has(r))).toEqual([]);
    });
    it(`${s.id}: stays quiet where it should`, () => {
      expect(s.absent.filter((r) => fired.has(r))).toEqual([]);
    });
    it(`${s.id}: every quote is verbatim at its span`, () => {
      const text = normalise(s.text);
      for (const f of a.findings) if (f.span) expect(text.slice(f.span.start, f.span.end).trim()).toBe(f.quote);
      for (const t of a.terms) if (t.span) expect(text.slice(t.span.start, t.span.end).trim()).toBe(t.quote);
    });
  }

  it("ranks the provider-friendly SaaS paper riskier than the balanced NDA", () => {
    const saas = analyze(SAMPLES[0].text, "customer"), nda = analyze(SAMPLES[1].text, "customer");
    expect(saas.score).toBeGreaterThan(7);
    expect(nda.score).toBeLessThan(2.5);
  });

  it("re-weights findings by perspective", () => {
    const asCustomer = analyze(SAMPLES[0].text, "customer"), asVendor = analyze(SAMPLES[0].text, "vendor");
    expect(asVendor.score).toBeLessThan(asCustomer.score);
  });

  it("extracts key terms", () => {
    const t = Object.fromEntries(analyze(SAMPLES[0].text).terms.map((x) => [x.label, x.value]));
    expect(t["Parties"]).toContain("Northwind Cloud Ltd");
    expect(t["Effective date"]).toBe("March 1, 2026");
    expect(t["Governing law"]).toContain("Delaware");
  });

  it("flags missing core clauses on a bare document", () => {
    const rules = analyze("The parties agree that Seller will deliver 100 chairs to Buyer.").findings.map((f) => f.rule);
    expect(rules).toEqual(expect.arrayContaining(["missing-liability", "missing-termination", "missing-governing_law"]));
    expect(rules).not.toContain("missing-payment");
  });

  it("reads singular caps, more written numbers and lease wording", () => {
    const rules = (t: string) => analyze(t, "customer").findings.map((f) => f.rule);
    expect(rules("Provider's aggregate liability shall not exceed the fees paid in the one (1) month preceding the claim.")).toContain("low-liability-cap");
    expect(rules("Provider will notify Customer of a security breach within fourteen (14) days of discovery.")).toContain("slow-breach-notice");
    expect(rules("Landlord may terminate this Agreement at any time without cause on thirty (30) days notice.")).toContain("termination-convenience-one-sided");
    expect(rules("Landlord may increase the rent at any time upon thirty (30) days notice.")).toContain("unilateral-price-change");
  });

  it("parses written numbers", () => {
    expect(toNumber("twenty-four")).toBe(24);
    expect(toNumber("90")).toBe(90);
  });
});

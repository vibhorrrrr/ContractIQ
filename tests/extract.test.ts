import { describe, expect, it } from "vitest";
import { unwrap } from "../lib/extract";

describe("unwrap", () => {
  it("joins lines wrapped mid-sentence but keeps headings and sentence ends", () => {
    const pdf = "2. Fees and Payment\nInvoices are payable within ninety (90) days of receipt of the\ninvoice. Company may withhold payment.\n3. Term";
    expect(unwrap(pdf)).toBe("2. Fees and Payment\nInvoices are payable within ninety (90) days of receipt of the invoice. Company may withhold payment.\n3. Term");
  });
});

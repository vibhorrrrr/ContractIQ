// Sample contracts written for this project (fictional companies). They double
// as labelled fixtures: `expect` lists the rules a correct engine must fire.

export type Sample = { id: string; title: string; blurb: string; perspective: "customer" | "vendor"; text: string; expect: string[]; absent: string[] };

const saas = `MASTER SUBSCRIPTION AGREEMENT

This Master Subscription Agreement (the "Agreement") is effective as of March 1, 2026 and is entered into by and between Northwind Cloud Ltd. ("Provider"), and Halden Retail GmbH ("Customer").

1. Term
The initial term of this Agreement is twelve (12) months from the Effective Date. This Agreement shall automatically renew for successive twelve (12) month renewal terms unless either party gives written notice of non-renewal at least ninety (90) days prior to the end of the then-current term.

2. Fees and Payment
Customer shall pay the subscription fees of EUR 48,000 per year. Invoices are payable within fifteen (15) days of the invoice date. Overdue amounts accrue interest at 2% per month. Provider reserves the right to increase the fees at any time upon thirty (30) days notice. All fees are non-refundable.

3. Termination
Provider may terminate this Agreement for convenience at any time upon thirty (30) days written notice. Either party may terminate this Agreement for material breach that remains uncured thirty (30) days after written notice. Upon any termination, all remaining fees for the then-current term become immediately due and payable.

4. Customer Data
Customer grants Provider a worldwide licence to use, copy and analyse Customer Data for any purpose, including to improve and train Provider's products and models. Provider will notify Customer of a security incident affecting Customer Data within ten (10) business days of confirming it.

5. Warranties
The Service is provided "as is" and Provider disclaims all warranties, express or implied, including merchantability and fitness for a particular purpose.

6. Limitation of Liability
Provider's aggregate liability under this Agreement shall not exceed the fees paid by Customer in the three (3) months preceding the claim. In no event shall Provider be liable for indirect, incidental or consequential damages.

7. Indemnification
Customer shall defend, indemnify and hold harmless Provider from any claims arising out of Customer's use of the Service. Customer's indemnification obligations shall not be subject to the limitation of liability in Section 6.

8. Changes to this Agreement
Provider may modify this Agreement at any time by posting updated terms, and Customer's continued use of the Service constitutes acceptance.

9. Governing Law and Disputes
This Agreement is governed by the laws of the State of Delaware, without regard to conflict of law principles. Any dispute shall be resolved by binding arbitration in Wilmington, Delaware. Customer waives any right to participate in a class action. Each party waives its right to a trial by jury.
`;

const nda = `MUTUAL NON-DISCLOSURE AGREEMENT

This Mutual Non-Disclosure Agreement is dated 12 January 2026 and is made between Lumen Analytics B.V. ("Lumen"), and Okafor Biotech Ltd. ("Okafor").

1. Purpose
The parties wish to evaluate a possible collaboration on clinical data pipelines (the "Purpose") and will exchange confidential information for that Purpose only.

2. Confidential Information
"Confidential Information" means any non-public technical, commercial or financial information disclosed by one party to the other, whether orally or in writing, that is marked confidential or would reasonably be understood to be confidential.

3. Obligations
The receiving party shall keep the Confidential Information confidential, use it only for the Purpose, and disclose it only to employees and advisers who need to know it and are bound by equivalent obligations. These obligations continue for a period of five (5) years after disclosure, and indefinitely for trade secrets.

4. Term and Termination
This Agreement has an initial term of two (2) years. Either party may terminate this Agreement for any reason on thirty (30) days written notice. On termination each party shall return or destroy the other's Confidential Information.

5. Limitation of Liability
Neither party shall be liable for indirect or consequential damages. Each party's aggregate liability under this Agreement shall not exceed EUR 250,000.

6. Governing Law
This Agreement is governed by the laws of the Netherlands. The courts of Amsterdam shall have exclusive jurisdiction over any dispute.

7. General
No amendment of this Agreement is effective unless in writing and signed by both parties. Neither party may assign this Agreement without the prior written consent of the other.
`;

const consulting = `INDEPENDENT CONSULTING AGREEMENT

This Consulting Agreement is effective as of June 1, 2026 and is entered into by and between Vantor Robotics Inc. ("Company"), and Priya Raman ("Consultant").

1. Services and Fees
Consultant will provide machine learning engineering services. Company shall pay Consultant USD 95 per hour. Invoices are payable net 90 from receipt.

2. Term and Termination
The term of this Agreement is six (6) months. Company may terminate this Agreement at any time without cause on five (5) days notice.

3. Intellectual Property
Consultant hereby assigns to Company all right, title and interest in any inventions, works and ideas conceived by Consultant during the term, whether or not related to the Services and whether or not made during working hours.

4. Confidentiality
Consultant shall keep confidential all non-public information of Company for a period of one (1) year after termination.

5. Non-Competition
During the term and for a period of twenty-four (24) months thereafter, Consultant shall not directly or indirectly engage in any business that competes with Company anywhere in the world.

6. Non-Solicitation
For twelve (12) months after termination Consultant shall not solicit any employee of Company.

7. Liability
Consultant shall be liable for all losses arising from the Services, and Consultant's liability shall not be limited in amount. Consultant shall indemnify and hold harmless Company against all claims. Any breach of Section 5 entitles Company to liquidated damages of USD 50,000.

8. Governing Law
This Agreement is governed by the laws of the State of California.
`;

export const SAMPLES: Sample[] = [
  {
    id: "saas", title: "SaaS subscription (provider-friendly)", blurb: "A cloud vendor's paper: auto-renewal, data reuse, a tiny liability cap.", perspective: "customer", text: saas,
    expect: ["auto-renewal", "high-late-interest", "unilateral-price-change", "no-refund-on-termination", "termination-convenience-one-sided", "data-use-rights", "slow-breach-notice", "as-is", "low-liability-cap", "one-sided-indemnity", "uncapped-indemnity", "unilateral-amendment", "class-waiver", "jury-waiver"],
    absent: ["missing-liability", "missing-governing_law", "missing-dispute_resolution", "long-non-compete", "personal-guarantee"],
  },
  {
    id: "nda", title: "Mutual NDA (balanced)", blurb: "A reasonable two-way NDA. A good engine should stay quiet.", perspective: "customer", text: nda,
    expect: [],
    absent: ["short-confidentiality", "auto-renewal", "unlimited-liability", "unilateral-amendment", "one-sided-indemnity", "missing-confidentiality", "missing-governing_law", "missing-liability"],
  },
  {
    id: "consulting", title: "Consulting agreement (company-friendly)", blurb: "An individual consultant signing a client's template.", perspective: "customer", text: consulting,
    expect: ["long-payment-terms", "broad-ip-assignment", "short-confidentiality", "long-non-compete", "unlimited-liability", "liquidated-damages"],
    absent: ["auto-renewal", "missing-governing_law"],
  },
];

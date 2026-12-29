import Link from "next/link";
import { LegalDocument, type LegalSection } from "@/components/marketing/legal-document";
import { LEGAL_CONTACT_EMAIL, legalMetadata } from "@/lib/legal";

export const metadata = legalMetadata(
  "Refund policy",
  "How refunds work for Creative subscription payments to Modgeto.",
);

const contact = <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>;

/** Owner's choice: no partial refunds; mistaken charges refunded (D-015, D-066, D-069; D-074). */
const sections: LegalSection[] = [
  {
    id: "what-it-covers",
    title: "What this policy covers",
    body: (
      <>
        <p>
          This policy covers only the payments Creatives make to Modgeto for Service capacity,
          charged by card through Paystack.
        </p>
        <p>
          <strong>Client Project payments are not covered.</strong> They are made directly to the
          Creative, outside Modgeto. Modgeto doesn&rsquo;t collect them and can&rsquo;t refund them;
          ask the Creative.
        </p>
      </>
    ),
  },
  {
    id: "monthly",
    title: "Monthly payments",
    body: (
      <>
        <p>
          Paid capacity is billed monthly and renews automatically. We don&rsquo;t refund or credit
          part of a month.
        </p>
        <p>
          You can lower your capacity, or end paid capacity, at any time in your Subscription
          screen. The change takes effect at the end of the month you have paid for, and you keep
          your capacity until then. You can undo it before that date.
        </p>
      </>
    ),
  },
  {
    id: "upgrades",
    title: "Raising your capacity",
    body: (
      <p>
        Raising your capacity takes effect at once, at the full new monthly price, and starts a new
        month from the payment. The unused part of the previous month isn&rsquo;t refunded or
        credited.
      </p>
    ),
  },
  {
    id: "missed",
    title: "If a renewal doesn't go through",
    body: (
      <p>
        You have 7 days to pay. If we have your card, we try it again on days 1, 3 and 6, and you
        can pay yourself at any point. If it is still unpaid after 7 days, your capacity goes back
        to the free Service. Nothing is deleted, and your Requests and Projects carry on.
      </p>
    ),
  },
  {
    id: "account-changes",
    title: "Suspended or deleted accounts",
    body: (
      <ul>
        <li>
          A suspended account isn&rsquo;t charged again. Its paid capacity ends at the end of the
          paid month.
        </li>
        <li>Deleting your account ends paid capacity at once, without a refund.</li>
      </ul>
    ),
  },
  {
    id: "mistakes",
    title: "Charges made by mistake",
    body: (
      <>
        <p>We refund a charge in full if:</p>
        <ul>
          <li>you were charged twice for the same month;</li>
          <li>you were charged after ending paid capacity took effect; or</li>
          <li>you were charged an amount different from the price shown when you paid.</li>
        </ul>
        <p>
          Email {contact} within [number] days of the charge, with the date and amount. Once we
          confirm it, we refund it to the card through Paystack. Your bank decides how long the
          refund takes to appear.
        </p>
      </>
    ),
  },
  {
    id: "contact",
    title: "Questions",
    body: (
      <p>
        Questions about a subscription payment: {contact}. The{" "}
        <Link href="/terms">terms of use</Link> explain how subscriptions work.
      </p>
    ),
  },
];

export default function RefundsPage() {
  return (
    <LegalDocument
      title="Refund policy"
      summary="How refunds work for the payments Creatives make to Modgeto for Service capacity."
      sections={sections}
    />
  );
}

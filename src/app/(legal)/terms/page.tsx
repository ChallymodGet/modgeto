import Link from "next/link";
import { LegalDocument, type LegalSection } from "@/components/marketing/legal-document";
import { LEGAL_CONTACT_EMAIL, legalMetadata } from "@/lib/legal";

export const metadata = legalMetadata(
  "Terms of use",
  "The rules for using Modgeto as a Creative or a Client.",
);

const contact = <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>;

/**
 * Drafted from the product rules (CLAUDE.md §4, D-002, D-015, D-059, D-066,
 * D-069; D-074). Liability, governing-law details and the operator are left
 * as placeholders for the owner and a lawyer.
 */
const sections: LegalSection[] = [
  {
    id: "about",
    title: "About these terms",
    body: (
      <p>
        These terms are an agreement between you and [Operator legal name], [registered address]
        (&ldquo;Modgeto&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;). By creating an account or using
        Modgeto, you accept them. Our <Link href="/privacy">privacy notice</Link> explains how we
        handle personal data, and our <Link href="/refunds">refund policy</Link> covers subscription
        payments.
      </p>
    ),
  },
  {
    id: "what-modgeto-is",
    title: "What Modgeto is, and isn't",
    body: (
      <>
        <p>
          Modgeto lets Creatives present their Services and receive structured Project Requests, and
          lets Creatives and Clients agree scope, price and terms, record payments and start
          Projects.
        </p>
        <ul>
          <li>
            The agreement for a Project is between the Creative and the Client. Modgeto is not a
            party to it, and doesn&rsquo;t employ or act for either of them.
          </li>
          <li>
            Modgeto does not collect, hold or guarantee Client Project payments. They are made
            directly to the Creative, outside Modgeto.
          </li>
          <li>
            Project work happens outside Modgeto. We don&rsquo;t check the quality of work or
            whether it was delivered.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "accounts",
    title: "Your account",
    body: (
      <ul>
        <li>You must be [minimum age] or over to create an account.</li>
        <li>
          You sign in with your email address and a password, and verify both your email and your
          phone number.
        </li>
        <li>
          Keep your details accurate and your password private. You are responsible for what happens
          on your account.
        </li>
        <li>One account per person. Don&rsquo;t create an account for someone else.</li>
      </ul>
    ),
  },
  {
    id: "creatives",
    title: "If you are a Creative",
    body: (
      <ul>
        <li>
          You decide your Services, prices, terms and availability, and you are responsible for them
          and for the work you agree to do.
        </li>
        <li>
          Changes you make to a Service don&rsquo;t change Requests already submitted. Any change to
          the scope, price, timeline or commitment of a Request is a proposal the Client must
          accept.
        </li>
        <li>
          The payment details you add must be yours and correct. Confirm only amounts you have
          actually received.
        </li>
        <li>
          Only you can start a Project, and only you can close it. Starting a Project is always your
          explicit choice.
        </li>
        <li>
          Every Creative can publish one Service free. Publishing more needs paid capacity, as
          described in your Subscription screen and our <Link href="/refunds">refund policy</Link>.
        </li>
      </ul>
    ),
  },
  {
    id: "clients",
    title: "If you are a Client",
    body: (
      <ul>
        <li>
          When you submit a Request, you review and accept the Service&rsquo;s terms. Your submitted
          choices and Project Brief can&rsquo;t be edited afterwards.
        </li>
        <li>
          If the scope, price or terms change during the Request, you accept the final terms before
          the Project can start.
        </li>
        <li>
          Declaring a payment in Modgeto records that you say you sent it. It isn&rsquo;t confirmed
          until the Creative confirms what they received.
        </li>
        <li>
          Ready to Start means everything is agreed. The Project starts only when the Creative
          starts it.
        </li>
      </ul>
    ),
  },
  {
    id: "project-payments",
    title: "Payments between Creatives and Clients",
    body: (
      <p>
        Project payments are made directly between the Client and the Creative using the payment
        details the Creative provides. Modgeto doesn&rsquo;t process, hold or refund them. Any
        question about a Project payment, including a refund, is between the Client and the
        Creative. Modgeto keeps the record of what was declared and confirmed.
      </p>
    ),
  },
  {
    id: "subscriptions",
    title: "Creative subscriptions",
    body: (
      <ul>
        <li>
          Creatives can pay Modgeto monthly to publish more Services, from 2 up to 10. Current
          prices are shown in the Subscription screen before you pay.
        </li>
        <li>
          Payments are made by card through Paystack, and renew automatically each month on the
          saved card until you lower your capacity to the free Service.
        </li>
        <li>
          Raising your capacity takes effect at once, at the full new monthly price, and starts a
          new month. Lowering it or ending paid capacity takes effect at the end of the paid month.
        </li>
        <li>
          If a renewal doesn&rsquo;t go through, you have 7 days to pay before your capacity goes
          back to the free Service. Nothing is deleted.
        </li>
        <li>
          Refunds are covered by our <Link href="/refunds">refund policy</Link>.
        </li>
      </ul>
    ),
  },
  {
    id: "content",
    title: "Your content",
    body: (
      <>
        <p>
          You keep ownership of what you add to Modgeto: profiles, Services, Briefs, files and
          messages. You give us permission to store, display and process it as needed to run
          Modgeto, for example to show your storefront or to share a Brief with the Creative it was
          sent to.
        </p>
        <p>
          Only add content you have the right to share. Uploaded files are checked, and private
          files are virus scanned; files that fail are blocked and deleted.
        </p>
      </>
    ),
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    body: (
      <>
        <p>Don&rsquo;t use Modgeto to:</p>
        <ul>
          <li>offer or request anything unlawful, or mislead or defraud anyone;</li>
          <li>
            record payments that weren&rsquo;t made, or confirm amounts you didn&rsquo;t receive;
          </li>
          <li>harass people, send spam or impersonate someone;</li>
          <li>upload malware or content you don&rsquo;t have the right to share;</li>
          <li>
            get around limits, bot checks or access controls, or collect data from Modgeto by
            automated means.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "moderation",
    title: "Suspension and moderation",
    body: (
      <p>
        If an account or Service breaks these terms, we may take a Service offline or suspend the
        account. A suspended account can still sign in and see its Requests and Projects, but
        can&rsquo;t change Requests, Projects, Services, payment methods or the profile. Contact{" "}
        {contact} if you think we got it wrong.
      </p>
    ),
  },
  {
    id: "ending",
    title: "Deleting your account",
    body: (
      <p>
        You can delete your account in your Account settings once you have no open Requests or
        Active Projects. It is locked at once and anonymised after 30 days. Paid capacity ends
        without a refund. Shared Requests, Projects and payment records stay, so the other person
        keeps the record you agreed together. See the <Link href="/privacy">privacy notice</Link>{" "}
        for details.
      </p>
    ),
  },
  {
    id: "liability",
    title: "Disclaimers and liability",
    body: (
      <>
        <p>
          We work to keep Modgeto available and accurate, but we provide it as it is and can&rsquo;t
          promise it will always be uninterrupted or error free.
        </p>
        <p>
          [Limitation of liability, to be confirmed with legal counsel, including what Modgeto is
          and isn&rsquo;t responsible for between Creatives and Clients, and any maximum amount.]
        </p>
      </>
    ),
  },
  {
    id: "law",
    title: "Governing law",
    body: (
      <p>
        These terms are governed by the laws of the Federal Republic of Nigeria. [Courts or dispute
        process, to be confirmed with legal counsel.]
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes and contact",
    body: (
      <p>
        When these terms change, we update the date at the top. If a change matters, we tell account
        holders in Modgeto or by email before it takes effect. Questions: {contact}.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalDocument
      title="Terms of use"
      summary="The rules for using Modgeto as a Creative or a Client, in plain words."
      sections={sections}
    />
  );
}

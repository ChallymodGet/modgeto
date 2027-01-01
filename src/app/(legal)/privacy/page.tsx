import { LegalDocument, type LegalSection } from "@/components/marketing/legal-document";
import { LEGAL_CONTACT_EMAIL, legalMetadata } from "@/lib/legal";

export const metadata = legalMetadata(
  "Privacy notice",
  "What Modgeto collects, why, who it is shared with, how long it is kept and your rights.",
);

const contact = <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>;

/**
 * Drafted from what the app does (D-074): data held (docs/03, D-063), the seven
 * service providers (Sentry added by D-075), retention (D-053, D-061, D-062,
 * D-067, D-068, D-069) and browser storage. Update it when any of those change.
 */
const sections: LegalSection[] = [
  {
    id: "who-we-are",
    title: "Who we are",
    body: (
      <>
        <p>
          Modgeto is operated by [Operator legal name], [registered address] (&ldquo;Modgeto&rdquo;,
          &ldquo;we&rdquo;, &ldquo;us&rdquo;). We decide how the personal data described here is
          used, and we follow the Nigeria Data Protection Act 2023.
        </p>
        <p>Questions about this notice or your data: {contact}.</p>
      </>
    ),
  },
  {
    id: "what-modgeto-does",
    title: "What Modgeto does",
    body: (
      <p>
        Modgeto lets independent Creatives package their Services and share one link. Clients use it
        to send Project Requests, agree scope and price, and record payments they make directly to
        the Creative. Modgeto does not collect Client Project payments. Creatives pay Modgeto only
        for extra Service capacity.
      </p>
    ),
  },
  {
    id: "what-we-collect",
    title: "What we collect",
    body: (
      <>
        <h3>Your account</h3>
        <ul>
          <li>Your full name, email address and password. Passwords are stored only as a hash.</li>
          <li>
            Your phone number, which we verify with a code delivered by phone call or text message.
            We use it for security checks, not for marketing or routine messages.
          </li>
        </ul>
        <h3>Creative profiles and Services</h3>
        <ul>
          <li>
            Your username, display name, professional title, introduction, about text, location,
            profile image, links, disciplines and availability.
          </li>
          <li>Your Services, prices, terms, work samples and images.</li>
          <li>The payment details you add for Clients, such as bank or mobile money details.</li>
        </ul>
        <h3>Project Requests</h3>
        <ul>
          <li>
            The Service, options and price a Client chose, their Project Brief and any files they
            attach.
          </li>
          <li>Questions, replies, proposals, the terms each person accepted, and when they did.</li>
          <li>
            Payments a Client declares (amount, method, date, reference and optional proof), what
            the Creative confirms as received, and the Project&rsquo;s start and close.
          </li>
        </ul>
        <h3>Subscription billing (Creatives)</h3>
        <p>
          Card payments are made on Paystack&rsquo;s page. We never see your full card number. We
          keep the card brand, last four digits and expiry to show you, a reference Paystack gives
          us for charging the card each month, your plan and your billing history.
        </p>
        <h3>Visitors without an account</h3>
        <p>
          When you start configuring a Service without signing in, we create a temporary guest
          session after a bot check, so your choices, Brief answers and files are kept until you
          sign up or sign in.
        </p>
        <h3>Security and usage</h3>
        <ul>
          <li>
            Your network (IP) address, used for bot checks and to limit how often sign-in, sign-up
            and other actions can be tried. Sign-in, sign-up and password reset limits also keep a
            one-way hash of the email address used.
          </li>
          <li>Records of verification codes sent to your phone.</li>
          <li>
            Audit records of important actions, such as price agreements, payment confirmations,
            Project starts and Admin actions.
          </li>
          <li>
            Product events, such as &ldquo;Service published&rdquo; or &ldquo;Request
            submitted&rdquo;, with ids, statuses and amounts. They never include Brief content or
            messages.
          </li>
          <li>
            Daily view counts for each public profile and Service page. Nothing about the visitor is
            kept with them; to limit repeated counting, a one-way hash of the network address is
            kept for a day.
          </li>
          <li>
            Error reports when something breaks: what failed and where in our code, the page address
            without anything after the &ldquo;?&rdquo;, your browser&rsquo;s language and time zone,
            and your account id if you are signed in. They never include your name, email, phone,
            network address, form contents or passwords.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "how-we-use-it",
    title: "How we use it",
    body: (
      <>
        <ul>
          <li>
            <strong>To run Modgeto for you</strong> (our contract with you): your account,
            storefront, Requests, Projects, notifications and subscription.
          </li>
          <li>
            <strong>To keep Modgeto safe</strong> (our legitimate interests): verifying email and
            phone, bot checks, rate limits, checking uploaded files and virus scanning private
            files, and investigating misuse.
          </li>
          <li>
            <strong>To keep records we are required to keep</strong> (legal obligation), such as
            billing records.
          </li>
          <li>
            <strong>To improve Modgeto</strong> (our legitimate interests), using the product events
            described above.
          </li>
        </ul>
        <p>
          We send in-app notifications and email about your Requests, Projects, account and
          subscription. You can turn most emails off in your Email settings. We don&rsquo;t sell
          your personal data or use it for advertising.
        </p>
      </>
    ),
  },
  {
    id: "who-sees-it",
    title: "Who can see your information",
    body: (
      <ul>
        <li>
          <strong>Anyone</strong> can see a Creative&rsquo;s public profile and published Services.
        </li>
        <li>
          <strong>The Creative and Client of a Request</strong> can see its Brief, files, messages,
          proposals and payment records. A Creative&rsquo;s payment details are shown only to the
          Client of a Request that has reached the payment stage.
        </li>
        <li>
          <strong>Your email address and phone number</strong> stay private.
        </li>
        <li>
          <strong>Modgeto Admins</strong> can see account and Request records when they need to, for
          support and moderation. Their access to private files is recorded.
        </li>
      </ul>
    ),
  },
  {
    id: "service-providers",
    title: "Service providers",
    body: (
      <>
        <p>
          We use these companies to run Modgeto. They process data on our behalf and only as needed
          for their service:
        </p>
        <ul>
          <li>
            <strong>Supabase</strong>: database and sign-in.
          </li>
          <li>
            <strong>Vercel</strong>: hosting, scheduled tasks and the virus scanner for uploaded
            files.
          </li>
          <li>
            <strong>Cloudflare</strong>: file storage (R2) and bot checks (Turnstile). Turnstile
            runs on sign-up, sign-in and password reset, and when a visitor first starts a guest
            session; your network address is sent with the check.
          </li>
          <li>
            <strong>Brevo</strong>: sending email.
          </li>
          <li>
            <strong>Termii</strong>: sending phone verification codes.
          </li>
          <li>
            <strong>Sentry</strong>: error reports, so we can find and fix problems. It receives
            only what is listed under &ldquo;Security and usage&rdquo; above.
          </li>
          <li>
            <strong>Paystack</strong>: subscription card payments. We send Paystack your email
            address when you pay.
          </li>
        </ul>
        <p>
          Some of these providers process data outside Nigeria, including in [hosting region]. Where
          they do, we rely on [transfer safeguard, for example the provider&rsquo;s data processing
          terms].
        </p>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies and browser storage",
    body: (
      <>
        <p>
          Modgeto uses only what it needs to work. There are no advertising or tracking cookies.
        </p>
        <ul>
          <li>Sign-in cookies, which keep you or your guest session signed in.</li>
          <li>
            A short-lived cookie (24 hours) that connects an email verification link to the sign-up
            started in this browser. It holds a one-way hash, not your email address.
          </li>
          <li>
            Browser storage for a working copy of a Request you are preparing, your Creative profile
            set-up while you complete it (including any payment details you enter), and your light
            or dark choice on the home page. Payment details leave this storage when you finish
            setting up your profile, and drafts are removed when you sign out.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "how-long",
    title: "How long we keep it",
    body: (
      <ul>
        <li>Rate-limit and guest-start records, which hold network addresses: 1 day.</li>
        <li>Phone verification code records: 30 days.</li>
        <li>Guest sessions not used for 30 days are deleted with their drafts and files.</li>
        <li>
          Uploaded private files not attached to anything after 7 days are deleted. Files that fail
          the checks are deleted at once.
        </li>
        <li>Your saved card is deleted when paid capacity ends.</li>
        <li>Error reports: [error report retention period].</li>
        <li>
          Backups of the database and of uploaded files: up to 3 months. A deleted account or file
          stays in backups until they expire.
        </li>
        <li>
          <strong>Deleting your account:</strong> it is locked at once and anonymised after 30 days.
          Your email, phone, password, profile photo, links, payment details, drafts, notifications
          and saved card are removed. Your username stays reserved and your Services are kept
          offline. Shared Requests (including the payment instructions they showed), Projects,
          payment and billing records, terms acceptances and audit records are kept, so the other
          person keeps the record you agreed together. They are kept for [retention period for
          shared records].
        </li>
      </ul>
    ),
  },
  {
    id: "security",
    title: "How we protect it",
    body: (
      <p>
        Connections to Modgeto are encrypted. Access to private records is limited to the people
        involved and authorised Admins, and is checked on our servers for every request. Private
        files (Brief files, attachments and proof of payment) are checked and virus scanned before
        anyone can download them, and public images are checked to be real images before they are
        shown. No system is perfectly secure; if a breach affects you, we will tell you and the
        regulator as the law requires.
      </p>
    ),
  },
  {
    id: "your-rights",
    title: "Your rights",
    body: (
      <>
        <p>
          You can ask to see, correct, export or delete your personal data, object to or restrict
          how we use it, and withdraw consent where we rely on it. You can change most details and
          delete your account in your Account settings. For anything else, email {contact}.
        </p>
        <p>
          If you are not happy with our answer, you can complain to the Nigeria Data Protection
          Commission.
        </p>
      </>
    ),
  },
  {
    id: "age",
    title: "Age",
    body: <p>Modgeto is for people aged [minimum age] and over.</p>,
  },
  {
    id: "changes",
    title: "Changes to this notice",
    body: (
      <p>
        When this notice changes, we update the date at the top. If a change matters to how we use
        your data, we tell account holders in Modgeto or by email before it takes effect.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalDocument
      title="Privacy notice"
      summary="What Modgeto collects, why, who it is shared with, how long it is kept, and what you can ask us to do with it."
      sections={sections}
    />
  );
}

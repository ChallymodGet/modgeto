/**
 * Admin Platform Settings (D-045): read-only. Shows platform rules that are
 * set elsewhere, with where each comes from. No switches and no editable
 * values; an editable setting needs its own decision first.
 */
import { ArrowRight } from "lucide-react";
import { PageContainer, PageHeader, Panel } from "@/components/layout/page";
import { Callout } from "@/components/ui/callout";
import { ButtonLink } from "@/components/ui/button";
import { FactList } from "@/components/ui/fact-list";
import {
  EMAIL_LINK_EXPIRY_HOURS,
  OTP_EXPIRY_MINUTES,
  OTP_LENGTH,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  PHONE_SEND_LIMITS,
} from "@/features/auth/policy";
import { MAX_CAPACITY, MIN_CAPACITY, PAST_DUE_GRACE_DAYS } from "@/lib/domain";
import { MARKET_WORDS } from "./subscriptions-model";

export function AdminPlatformSettings({ showcase }: { showcase: boolean }) {
  return (
    <PageContainer>
      <PageHeader
        title="Platform settings"
        description="Rules the platform runs on, and where each one is decided."
      />
      <div className="flex flex-col gap-6">
        <Callout>
          Read-only. These values come from approved product decisions, so changing one starts with
          a new decision.
        </Callout>

        <Panel
          id="verification"
          headingLevel="h2"
          title="Phone and email verification"
          description="Every Creative and Client verifies both (AUTH-004, D-041, D-053)."
        >
          <FactList
            rows={[
              ["Code length", `${OTP_LENGTH} digits`],
              ["Code expires after", `${OTP_EXPIRY_MINUTES} minutes`],
              ["Wrong attempts per code", String(OTP_MAX_ATTEMPTS)],
              ["Wait before a new code", `${OTP_RESEND_COOLDOWN_SECONDS} seconds`],
              ["Email links expire after", `${EMAIL_LINK_EXPIRY_HOURS} hours`],
              ["Phone format", "International (E.164)"],
              [
                "Codes per phone number",
                `${PHONE_SEND_LIMITS.perPhoneHour} an hour, ${PHONE_SEND_LIMITS.perPhoneDay} a day`,
              ],
              ["Codes per account", `${PHONE_SEND_LIMITS.perAccountDay} a day`],
              ["Codes per network address", `${PHONE_SEND_LIMITS.perIpHour} an hour`],
            ]}
          />
        </Panel>

        <Panel
          id="subscriptions"
          headingLevel="h2"
          title="Subscriptions"
          description="Creative billing for Published-Service capacity (D-001, D-014, D-015)."
        >
          <FactList
            rows={[
              ["Capacity", `${MIN_CAPACITY} to ${MAX_CAPACITY} Published Services`],
              ["Always free", "1 Published Service"],
              ["Markets", `${MARKET_WORDS.NG}, ${MARKET_WORDS.INTL}`],
              ["Past-due grace period", `${PAST_DUE_GRACE_DAYS} days`],
            ]}
          />
          <p className="text-body-sm text-foreground-secondary">
            A Creative&apos;s market is set once, at their first upgrade, from their billing
            country. Increases start straight away; decreases wait for the end of the billing
            period.
          </p>
          <ButtonLink
            href="/admin/subscriptions/capacity-pricing"
            variant="secondary"
            className="self-start"
          >
            See capacity pricing
            <ArrowRight aria-hidden="true" />
          </ButtonLink>
        </Panel>

        <Panel
          id="services"
          headingLevel="h2"
          title="Service categories"
          description="The categories Creatives choose from when they build a Service."
        >
          <ButtonLink href="/admin/services/categories" variant="secondary" className="self-start">
            Manage categories
            <ArrowRight aria-hidden="true" />
          </ButtonLink>
        </Panel>

        <Panel
          id="preview"
          headingLevel="h2"
          title="Launch switch"
          description="What this environment serves besides the prelaunch page (D-040, D-073)."
        >
          <FactList
            rows={[
              ["The product", "Open (PRODUCT_LAUNCHED, or a preview with ENABLE_DEV_ROUTES)"],
              [
                "Component showcase",
                showcase
                  ? "Served (ENABLE_DEV_ROUTES). Leave this off in Production."
                  : "Not served",
              ],
            ]}
          />
        </Panel>
      </div>
    </PageContainer>
  );
}

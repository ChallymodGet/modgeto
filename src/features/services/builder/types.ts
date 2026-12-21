import type { PublishBlocker } from "@/lib/domain";
import type { CreativeProfile, PaymentMethod, Service, ServiceCategory } from "@/types";

export type Update = (fn: (s: Service) => Service) => void;

export type BuilderContext = {
  creative: CreativeProfile;
  categories: ServiceCategory[];
  paymentMethods: PaymentMethod[];
  /** Slugs of the Creative's other Services. */
  takenSlugs: string[];
  siteHost: string;
};

export type SectionProps = {
  service: Service;
  update: Update;
  /** Problems in this section only. */
  blockers: PublishBlocker[];
  ctx: BuilderContext;
};

"use client";

/** Basics (SRV-016): name, link, descriptions, category and cover. */
import { Input as InputPrimitive } from "@base-ui/react/input";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Panel } from "@/components/layout/page";
import { validateUsername } from "@/lib/domain";
import { slugify, uniqueSlug } from "../builder-model";
import { codeError } from "./blockers";
import { ImageField } from "@/features/files/image-field";
import type { SectionProps } from "./types";

export function BasicsSection({ service, update, blockers, ctx }: SectionProps) {
  const live = service.lifecycle !== "DRAFT" && service.lifecycle !== "ARCHIVED";
  const autoSlug = (name: string) => uniqueSlug(slugify(name), ctx.takenSlugs);
  const slugProblem = !service.slug
    ? null
    : ctx.takenSlugs.includes(service.slug)
      ? "You already use this link for another Service."
      : validateUsername(service.slug) === "CHARACTERS" || service.slug.length > 60
        ? "Use lowercase letters, numbers and hyphens."
        : null;
  const categories = ctx.categories
    .filter((c) => c.active)
    .map((c) => ({ value: c.id, label: c.name }));

  return (
    <Panel title="About this Service">
      <FormField label="Service name" required error={codeError(blockers, "NAME_REQUIRED")}>
        <Input
          value={service.name}
          maxLength={80}
          placeholder="For example, Brand Identity"
          onChange={(e) => {
            const name = e.target.value;
            update((s) => ({
              ...s,
              name,
              // Follow the name until the Creative edits the link, and never once it's live.
              slug: !live && (!s.slug || s.slug === autoSlug(s.name)) ? autoSlug(name) : s.slug,
            }));
          }}
        />
      </FormField>
      <FormField
        label="Link"
        description={
          live
            ? "If you change it, the old link keeps working for 12 months."
            : "Fills in from the name. You can change it until you publish."
        }
        error={slugProblem}
      >
        <div className="flex min-w-0 items-stretch overflow-hidden rounded-md border border-border-control bg-surface has-[input:focus-visible]:border-primary has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-primary/20">
          <span className="flex shrink-0 items-center border-r border-border bg-surface-subtle px-3 text-body-sm text-foreground-secondary">
            <span className="hidden sm:inline">{ctx.siteHost}</span>/{ctx.creative.username}/
          </span>
          {/* Base UI's Input registers with the field, so the "Link" label and
              description reach the control. */}
          <InputPrimitive
            value={service.slug}
            maxLength={60}
            autoCapitalize="none"
            spellCheck={false}
            className="h-11 min-w-0 flex-1 bg-transparent px-3 text-body text-foreground outline-none md:h-10"
            onChange={(e) =>
              update((s) => ({ ...s, slug: e.target.value.toLowerCase().replace(/\s+/g, "-") }))
            }
          />
        </div>
      </FormField>
      <FormField
        label="Short description"
        required
        description="One sentence on what the Client gets. Shown on your profile and Service cards."
        error={codeError(blockers, "DESCRIPTION_REQUIRED")}
      >
        <Textarea
          rows={2}
          maxLength={160}
          showCount
          value={service.shortDescription}
          onChange={(e) => update((s) => ({ ...s, shortDescription: e.target.value }))}
        />
      </FormField>
      <FormField label="Category" required error={codeError(blockers, "CATEGORY_REQUIRED")}>
        <OptionSelect
          items={categories}
          value={service.categoryId}
          placeholder="Choose a category"
          triggerClassName="sm:max-w-sm"
          onValueChange={(categoryId) => update((s) => ({ ...s, categoryId }))}
        />
      </FormField>
      <FormField
        label="Detailed description"
        optional
        description="How you work, what's included and who it's for."
      >
        <Textarea
          rows={6}
          maxLength={3000}
          value={service.detailedDescription ?? ""}
          onChange={(e) => update((s) => ({ ...s, detailedDescription: e.target.value || null }))}
        />
      </FormField>
      <ImageField
        kind="SERVICE_COVER"
        label="Cover image"
        description="A wide image of your work, at least 1600 × 1000 pixels. JPG, PNG, WebP or GIF."
        value={service.cover}
        onChange={(cover) => update((s) => ({ ...s, cover }))}
      />
    </Panel>
  );
}

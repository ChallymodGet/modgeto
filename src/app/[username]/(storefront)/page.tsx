import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ViewBeacon } from "@/features/analytics/view-beacon";
import { CreativePublicProfile } from "@/features/creative-profile/public-profile";
import { followMovedLink, loadPublicProfile } from "@/features/creative-profile/queries";

export async function generateMetadata({ params }: PageProps<"/[username]">): Promise<Metadata> {
  const { username } = await params;
  const data = await loadPublicProfile(username);
  if (!data) return { title: "Page not found" };
  const { creative } = data;
  return {
    title: `${creative.displayName}, ${creative.professionalTitle}`,
    description: creative.introduction,
    openGraph: {
      title: `${creative.displayName} on Modgeto`,
      description: creative.introduction,
      type: "profile",
    },
  };
}

/**
 * Blocking on purpose (D-072): the server finds the Creative before it answers,
 * so an unknown username is a real 404 and an old one a real redirect, which
 * link previews and search engines need.
 */
export const instant = false;

export default async function CreativeProfilePage({ params }: PageProps<"/[username]">) {
  const { username } = await params;
  const data = await loadPublicProfile(username);
  if (!data) {
    // An old username keeps working for 12 months (D-047).
    await followMovedLink(username);
    notFound();
  }
  return (
    <>
      <CreativePublicProfile creative={data.creative} services={data.services} />
      <ViewBeacon kind="profile" id={data.creative.userId} />
    </>
  );
}

import type { Metadata } from "next";
import { ProjectsRoute } from "@/app/app/_components/project-routes";

export const metadata: Metadata = { title: "Projects" };

export default function Page() {
  return <ProjectsRoute actor="CREATIVE" />;
}

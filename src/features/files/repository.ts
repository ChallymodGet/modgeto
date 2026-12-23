import type { FileSummary } from "@/types";

/** Private file details for Request and Project screens (D-061). */
export interface FileRepository {
  /**
   * Names, sizes and scan state of the files the viewer may see, by id. Files
   * they may not see are simply missing.
   */
  describe(ids: readonly string[]): Promise<Record<string, FileSummary>>;
}

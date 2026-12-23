import { describe, expect, it } from "vitest";
import type { RequestDetail } from "@/types";
import { requestFileIds } from "./file-ids";

describe("files a Request shows (D-061)", () => {
  it("collects Brief files the Client saw, attachments and proof of payment once each", () => {
    const brief = {
      brief: {
        sections: [
          {
            id: "s1",
            title: "Files",
            questions: [
              { id: "q-file", type: "MULTIPLE_FILE", label: "Logo", required: false },
              { id: "q-hidden", type: "FILE", label: "Old logo", required: false },
              { id: "q-name", type: "SHORT_TEXT", label: "Name", required: false },
            ],
          },
        ],
      },
      answers: { "q-file": ["b1", "b2"], "q-hidden": ["h1"], "q-name": "b9" },
      visibleQuestionIds: ["q-file", "q-name"],
    };
    const detail = {
      request: { snapshot: { brief } },
      responses: [{ attachmentIds: ["a1", "b1"] }],
      declarations: [{ evidenceAssetId: "e1" }, { evidenceAssetId: null }],
    } as unknown as RequestDetail;
    expect(requestFileIds(detail).sort()).toEqual(["a1", "b1", "b2", "e1"]);
  });
});

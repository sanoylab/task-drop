import { describe, expect, it } from "vitest";
import { clientImpactEnum, workItemStatusEnum, workItemTypeEnum } from "@/db/schema";
import { CLIENT_IMPACT_LABELS, WORK_ITEM_STATUS_LABELS, WORK_ITEM_TYPE_LABELS } from "./labels";

// Guards against a future enum value being added without a matching label
// (a silent `undefined` in the UI is easy to miss otherwise).
describe("work item labels", () => {
  it("has a status label for every workItemStatusEnum value", () => {
    for (const value of workItemStatusEnum.enumValues) {
      expect(WORK_ITEM_STATUS_LABELS[value]).toBeTruthy();
    }
  });

  it("has a type label for every workItemTypeEnum value", () => {
    for (const value of workItemTypeEnum.enumValues) {
      expect(WORK_ITEM_TYPE_LABELS[value]).toBeTruthy();
    }
  });

  it("has a client impact label for every clientImpactEnum value", () => {
    for (const value of clientImpactEnum.enumValues) {
      expect(CLIENT_IMPACT_LABELS[value]).toBeTruthy();
    }
  });
});

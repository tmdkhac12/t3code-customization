import { describe, expect, it } from "vite-plus/test";

import {
  buildPendingUserInputAnswers,
  clearPendingUserInputSelectedOptions,
  isPendingUserInputOptionSelected,
  resolvePendingUserInputAnswer,
  setPendingUserInputCustomAnswer,
  togglePendingUserInputOptionSelection,
} from "./pendingUserInput.ts";

const singleSelectQuestion = {
  id: "scope",
  header: "Scope",
  question: "What should the plan target first?",
  options: [
    { label: "Orchestration-first", description: "Focus on orchestration first" },
    { label: "Node.js", description: "Reuse TypeScript" },
  ],
  multiSelect: false,
} as const;

const nativeChoiceQuestion = {
  id: "result",
  header: "Result",
  question: "Which result should be used?",
  options: [
    { value: " first\t", label: "Result", description: "First result" },
    { value: "second", label: "Result", description: "Second result" },
  ],
  allowCustomAnswer: false,
  multiSelect: false,
} as const;

describe("resolvePendingUserInputAnswer", () => {
  it("prefers a custom answer over selected options", () => {
    expect(
      resolvePendingUserInputAnswer(singleSelectQuestion, {
        selectedOptionValues: ["Orchestration-first"],
        customAnswer: "Keep the existing envelope for one release",
      }),
    ).toBe("Keep the existing envelope for one release");
  });

  it("lets an optional text question stay blank", () => {
    const textQuestion = { id: "notes", options: [] };
    expect(resolvePendingUserInputAnswer({ ...textQuestion, required: false }, undefined)).toBe("");
    expect(
      resolvePendingUserInputAnswer({ ...textQuestion, required: false }, { customAnswer: " " }),
    ).toBe("");
    expect(resolvePendingUserInputAnswer(textQuestion, { customAnswer: " " })).toBeNull();
    expect(
      resolvePendingUserInputAnswer({ ...textQuestion, required: true }, { customAnswer: "" }),
    ).toBeNull();
  });
});

describe("togglePendingUserInputOptionSelection", () => {
  it("selects and removes options with the same label independently", () => {
    const question = { ...nativeChoiceQuestion, multiSelect: true };
    const firstSelected = togglePendingUserInputOptionSelection(question, undefined, " first\t");
    const bothSelected = togglePendingUserInputOptionSelection(question, firstSelected, "second");

    expect(buildPendingUserInputAnswers([question], { result: bothSelected })).toEqual({
      result: [" first\t", "second"],
    });

    const secondSelected = togglePendingUserInputOptionSelection(
      question,
      bothSelected,
      " first\t",
    );
    expect(buildPendingUserInputAnswers([question], { result: secondSelected })).toEqual({
      result: ["second"],
    });
  });

  it("submits raw option values and leaves the draft alone for an unknown option", () => {
    const first = togglePendingUserInputOptionSelection(
      nativeChoiceQuestion,
      undefined,
      " first\t",
    );
    expect(isPendingUserInputOptionSelected(nativeChoiceQuestion, first, " first\t")).toBe(true);
    expect(isPendingUserInputOptionSelected(nativeChoiceQuestion, first, "second")).toBe(false);
    expect(buildPendingUserInputAnswers([nativeChoiceQuestion], { result: first })).toEqual({
      result: " first\t",
    });
    expect(togglePendingUserInputOptionSelection(nativeChoiceQuestion, first, "Result")).toBe(
      first,
    );
  });
});

describe("setPendingUserInputCustomAnswer", () => {
  it("rejects arbitrary text when the provider only accepts offered options", () => {
    expect(setPendingUserInputCustomAnswer(nativeChoiceQuestion, undefined, "Other")).toEqual({});
    expect(
      buildPendingUserInputAnswers([nativeChoiceQuestion], { result: { customAnswer: "Other" } }),
    ).toBeNull();
    expect(
      buildPendingUserInputAnswers([nativeChoiceQuestion], {
        result: { selectedOptionValues: ["second"], customAnswer: "stale draft" },
      }),
    ).toEqual({ result: "second" });
  });
});

const compatQuestion = {
  id: "compat",
  header: "Compat",
  question: "How strict should compatibility be?",
  options: [{ label: "Keep current envelope", description: "Preserve current wire format" }],
  multiSelect: false,
} as const;

describe("buildPendingUserInputAnswers", () => {
  it("returns a canonical answer map for complete prompts", () => {
    expect(
      buildPendingUserInputAnswers([singleSelectQuestion, compatQuestion], {
        scope: { selectedOptionValues: ["Orchestration-first"] },
        compat: { customAnswer: "Keep the current envelope for one release window" },
      }),
    ).toEqual({
      scope: "Orchestration-first",
      compat: "Keep the current envelope for one release window",
    });
  });

  it("answers a multi-select question with no options checked as an empty list", () => {
    const extrasQuestion = {
      id: "extras",
      header: "Extras",
      question: "Which extras do you want?",
      options: [{ label: "Lint" }, { label: "Tests" }, { label: "CI" }],
      multiSelect: true,
    } as const;
    const uncheckedAgain = togglePendingUserInputOptionSelection(
      extrasQuestion,
      togglePendingUserInputOptionSelection(extrasQuestion, undefined, "Lint"),
      "Lint",
    );
    const scope = { selectedOptionValues: ["Node.js"] };

    expect(buildPendingUserInputAnswers([singleSelectQuestion, extrasQuestion], { scope })).toEqual(
      { scope: "Node.js", extras: [] },
    );
    expect(
      buildPendingUserInputAnswers([singleSelectQuestion, extrasQuestion], {
        scope,
        extras: uncheckedAgain,
      }),
    ).toEqual({ scope: "Node.js", extras: [] });
    expect(
      buildPendingUserInputAnswers([singleSelectQuestion, extrasQuestion], { extras: {} }),
    ).toBeNull();
    expect(
      buildPendingUserInputAnswers([singleSelectQuestion, { ...extrasQuestion, required: true }], {
        scope,
      }),
    ).toBeNull();
  });

  it("supports combining suggested options with an Other custom answer in multi-select", () => {
    const extrasQuestion = {
      id: "extras",
      header: "Extras",
      question: "Which extras do you want?",
      options: [{ label: "Lint" }, { label: "Tests" }, { label: "CI" }],
      multiSelect: true,
    } as const;

    const withLint = togglePendingUserInputOptionSelection(extrasQuestion, undefined, "Lint");
    const withLintAndOther = setPendingUserInputCustomAnswer(
      extrasQuestion,
      withLint,
      "Add release notes",
    );
    expect(withLintAndOther).toEqual({
      customAnswer: "Add release notes",
      selectedOptionValues: ["Lint"],
    });
    expect(isPendingUserInputOptionSelected(extrasQuestion, withLintAndOther, "Lint")).toBe(true);
    expect(resolvePendingUserInputAnswer(extrasQuestion, withLintAndOther)).toEqual([
      "Lint",
      "Add release notes",
    ]);

    const withTestsToo = togglePendingUserInputOptionSelection(
      extrasQuestion,
      withLintAndOther,
      "Tests",
    );
    expect(withTestsToo).toEqual({
      customAnswer: "Add release notes",
      selectedOptionValues: ["Lint", "Tests"],
    });
    expect(resolvePendingUserInputAnswer(extrasQuestion, withTestsToo)).toEqual([
      "Lint",
      "Tests",
      "Add release notes",
    ]);

    // Clearing Other keeps the checked suggested options intact.
    const withoutOther = setPendingUserInputCustomAnswer(extrasQuestion, withTestsToo, "");
    expect(withoutOther).toEqual({
      customAnswer: "",
      selectedOptionValues: ["Lint", "Tests"],
    });
    expect(resolvePendingUserInputAnswer(extrasQuestion, withoutOther)).toEqual(["Lint", "Tests"]);

    // Only Other typed (no suggested options checked) resolves to the custom text.
    const onlyOther = setPendingUserInputCustomAnswer(
      extrasQuestion,
      undefined,
      "Custom workflow only",
    );
    expect(resolvePendingUserInputAnswer(extrasQuestion, onlyOther)).toBe("Custom workflow only");
  });

  it("enforces required minSelections even when multi-select includes an Other custom answer", () => {
    const strictMulti = {
      id: "strict",
      header: "Strict",
      question: "Pick at least two",
      options: [{ label: "A" }, { label: "B" }, { label: "C" }],
      multiSelect: true,
      required: true,
      minSelections: 2,
    } as const;

    expect(
      resolvePendingUserInputAnswer(strictMulti, {
        selectedOptionValues: ["A"],
        customAnswer: "Extra detail",
      }),
    ).toBeNull();
    expect(
      resolvePendingUserInputAnswer(strictMulti, {
        selectedOptionValues: ["A", "B"],
        customAnswer: "Extra detail",
      }),
    ).toEqual(["A", "B", "Extra detail"]);
    expect(resolvePendingUserInputAnswer(strictMulti, { customAnswer: "Only custom" })).toBeNull();
  });
});

describe("clearPendingUserInputSelectedOptions", () => {
  it("clears selected options while keeping custom text for single-select Other", () => {
    const picked = togglePendingUserInputOptionSelection(
      singleSelectQuestion,
      undefined,
      "Orchestration-first",
    );
    const cleared = clearPendingUserInputSelectedOptions(singleSelectQuestion, picked);
    expect(cleared).toEqual({ customAnswer: "" });
    expect(
      isPendingUserInputOptionSelected(singleSelectQuestion, cleared, "Orchestration-first"),
    ).toBe(false);
    expect(resolvePendingUserInputAnswer(singleSelectQuestion, cleared)).toBeNull();

    const typed = setPendingUserInputCustomAnswer(singleSelectQuestion, cleared, "My own plan");
    expect(resolvePendingUserInputAnswer(singleSelectQuestion, typed)).toBe("My own plan");
  });

  it("preserves initialAnswer when draft has no explicit customAnswer yet", () => {
    const seededQuestion = {
      ...singleSelectQuestion,
      initialAnswer: "Suggested draft",
    } as const;
    expect(clearPendingUserInputSelectedOptions(seededQuestion, undefined)).toEqual({
      customAnswer: "Suggested draft",
    });
    expect(
      clearPendingUserInputSelectedOptions(seededQuestion, {
        selectedOptionValues: ["Node.js"],
      }),
    ).toEqual({
      customAnswer: "Suggested draft",
    });
  });

  it("leaves choice-only questions untouched", () => {
    const picked = togglePendingUserInputOptionSelection(nativeChoiceQuestion, undefined, "second");
    expect(clearPendingUserInputSelectedOptions(nativeChoiceQuestion, picked)).toBe(picked);
  });
});

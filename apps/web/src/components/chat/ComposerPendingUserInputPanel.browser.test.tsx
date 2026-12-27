import { EnvironmentId, RuntimeRequestId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { useState, type ReactNode } from "react";
import { expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import {
  clearPendingUserInputSelectedOptions,
  setPendingUserInputCustomAnswer,
  togglePendingUserInputOptionSelection,
  type PendingUserInputDraftAnswer,
} from "@t3tools/client-runtime/state/pending-user-input";
import { seedUserInputDraftAnswers } from "@t3tools/client-runtime/state/thread-requests";

import "~/index.css";

import { render } from "../../../test/render";
import type { PendingUserInput } from "../../session-logic";
import type { ChatComposerHandle } from "./ChatComposer";
import { ComposerPendingUserInputPanel } from "./ComposerPendingUserInputPanel";
import { useChatShortcuts } from "./useChatShortcuts";

const threadRef = { environmentId: EnvironmentId.make("env"), threadId: ThreadId.make("thread") };

const prompt: PendingUserInput = {
  requestId: RuntimeRequestId.make("question-shortcuts"),
  createdAt: "2026-10-31T00:00:00.000Z",
  dismissible: false,
  responseCapability: "live",
  questions: [
    {
      id: "question",
      header: "Rollout",
      question: "How should this ship?",
      options: [{ label: "Incremental", description: "One module at a time" }],
      multiSelect: true,
    },
  ],
};

function panel(onToggleOption: (questionId: string, optionValue: string) => boolean) {
  return (
    <ComposerPendingUserInputPanel
      pendingUserInputs={[prompt]}
      cwd={undefined}
      threadRef={threadRef}
      respondingRequestIds={[]}
      answers={{}}
      questionIndex={0}
      onToggleOption={onToggleOption}
      onAdvance={vi.fn()}
      onDismiss={vi.fn()}
    />
  );
}

it.each<{ focus: string; control: ReactNode; toggles: boolean }>([
  { focus: "a page button", control: <button type="button" aria-label="Focused" />, toggles: true },
  {
    focus: "a dialog",
    control: (
      <div role="dialog">
        <button type="button" aria-label="Focused" />
      </div>
    ),
    toggles: false,
  },
])(
  "digit shortcut with focus in $focus toggles an option: $toggles",
  async ({ control, toggles }) => {
    const onToggleOption = vi.fn(() => true);
    await using screen = await render(
      <>
        {control}
        {panel(onToggleOption)}
      </>,
    );
    await expect.element(screen.getByText("Incremental")).toBeVisible();
    screen.getByLabelText("Focused").element().focus();

    await userEvent.keyboard("1");

    expect(onToggleOption.mock.calls).toEqual(toggles ? [["question", "Incremental"]] : []);
  },
);

it("picks an option with Alt+1 from the answer box while keeping bare digits typing", async () => {
  const onToggleOption = vi.fn(() => true);
  await using screen = await render(
    <>
      <button type="button" aria-label="Outside" />
      <div contentEditable data-testid="composer-editor" role="textbox" aria-label="Answer" />
      {panel(onToggleOption)}
    </>,
  );
  const optionButton = screen.getByRole("button", { name: /Incremental/ });
  await expect.element(optionButton.getByText(/^1$/)).toBeVisible();

  screen.getByLabelText("Answer").element().focus();
  await expect.element(optionButton.getByText(/^(?:⌥|Alt\+)1$/)).toBeVisible();

  await userEvent.keyboard("{Alt>}1{/Alt}");
  expect(onToggleOption.mock.calls).toEqual([["question", "Incremental"]]);
  expect(screen.getByLabelText("Answer").element().textContent).toBe("");

  await userEvent.keyboard("{Meta>}1{/Meta}{Alt>}{Shift>}1{/Shift}{/Alt}1");
  expect(onToggleOption.mock.calls).toEqual([["question", "Incremental"]]);
  expect(screen.getByLabelText("Answer").element().textContent).toBe("1");

  screen.getByLabelText("Outside").element().focus();
  await expect.element(optionButton.getByText(/^1$/)).toBeVisible();
});

it.each<{ focus: string; html: string; nested?: boolean; typed: string; toggles: boolean }>([
  {
    focus: "a file editor",
    html: '<div data-focus contenteditable="true"></div>',
    typed: "1",
    toggles: false,
  },
])(
  "digit shortcut with focus in $focus inside a shadow root toggles an option: $toggles",
  async ({ html, nested, typed, toggles }) => {
    const onToggleOption = vi.fn(() => true);
    await using screen = await render(
      <>
        <div data-testid="shadow-host" />
        {panel(onToggleOption)}
      </>,
    );
    await expect.element(screen.getByText("Incremental")).toBeVisible();
    let root = screen.getByTestId("shadow-host").element().attachShadow({ mode: "open" });
    if (nested)
      root = root.appendChild(document.createElement("div")).attachShadow({ mode: "open" });
    root.innerHTML = html;
    const focused = root.querySelector<HTMLElement>("[data-focus]")!;
    focused.focus();

    await userEvent.keyboard("1");

    expect(onToggleOption.mock.calls).toEqual(toggles ? [["question", "Incremental"]] : []);
    expect("value" in focused ? focused.value : focused.textContent).toBe(typed);
  },
);

function PanelWithChatShortcuts({
  composerKeys,
  onToggleOption,
}: {
  composerKeys: string[];
  onToggleOption: (questionId: string, optionValue: string) => boolean;
}) {
  useChatShortcuts({
    enabled: true,
    keybindings: [],
    scriptKeybindings: [],
    getShortcutContext: () => ({
      terminalFocus: false,
      terminalOpen: false,
      previewFocus: false,
      previewOpen: false,
      isWeb: true,
      isDesktop: false,
      modelPickerOpen: false,
    }),
    threadFindActive: false,
    composerRef: {
      current: {
        insertTextAtEnd: (key: string) => {
          composerKeys.push(key);
          return true;
        },
      } as Partial<ChatComposerHandle> as ChatComposerHandle,
    },
    branchToolbarRef: { current: null },
    closeThreadFind: () => {},
    commands: {},
    fallback: () => undefined,
  });
  return (
    <>
      <div tabIndex={0} aria-label="Timeline">
        Timeline
      </div>
      {panel(onToggleOption)}
    </>
  );
}

it("lets active option digits answer the question before type-to-focus types into the composer", async () => {
  const composerKeys: string[] = [];
  const onToggleOption = vi.fn(() => true);
  await using screen = await render(
    <PanelWithChatShortcuts composerKeys={composerKeys} onToggleOption={onToggleOption} />,
  );
  await expect.element(screen.getByText("Incremental")).toBeVisible();

  await userEvent.click(screen.getByLabelText("Timeline"));
  // Option 1 is Incremental, option 2 is Other; digit 3 and letters fall through to the composer.
  await userEvent.keyboard("13a");

  expect(onToggleOption.mock.calls).toEqual([["question", "Incremental"]]);
  expect(composerKeys).toEqual(["3", "a"]);

  await userEvent.click(screen.getByTitle("Hide the question and its options"));
  await userEvent.click(screen.getByLabelText("Timeline"));
  await userEvent.keyboard("1");

  expect(onToggleOption.mock.calls).toEqual([["question", "Incremental"]]);
  expect(composerKeys).toEqual(["3", "a", "1"]);
});

it("shows the next question from the top after the previous one was scrolled", async () => {
  const tallQuestion = (index: number) => ({
    id: `tall-${index}`,
    header: `Topic ${index + 1}`,
    question: `Question ${index + 1} text`,
    options: Array.from({ length: 12 }, (_, option) => ({
      label: `Option ${index + 1}.${option + 1}`,
      description: "A description long enough to make the card taller than its scroll area.",
    })),
    multiSelect: false,
  });
  const tallPrompt: PendingUserInput = { ...prompt, questions: [tallQuestion(0), tallQuestion(1)] };
  const tallPanel = (questionIndex: number) => (
    <div style={{ height: 400 }}>
      <ComposerPendingUserInputPanel
        pendingUserInputs={[tallPrompt]}
        cwd={undefined}
        threadRef={threadRef}
        respondingRequestIds={[]}
        answers={{}}
        questionIndex={questionIndex}
        onToggleOption={vi.fn(() => true)}
        onAdvance={vi.fn()}
        onDismiss={vi.fn()}
      />
    </div>
  );
  await using screen = await render(tallPanel(0));
  await expect.element(screen.getByText("Question 1 text")).toBeVisible();
  const viewport = document.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]')!;
  expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight);
  viewport.scrollTop = viewport.scrollHeight;
  expect(viewport.scrollTop).toBeGreaterThan(0);

  await screen.rerender(tallPanel(1));
  await expect.element(screen.getByText("Question 2 text")).toBeInTheDocument();

  const current = document.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]')!;
  expect(current.scrollTop).toBe(0);
});

function StatefulQuestionHarness({
  customPrompt,
  onAdvance,
}: {
  customPrompt: PendingUserInput;
  onAdvance: (answers: Record<string, PendingUserInputDraftAnswer>) => void;
}) {
  const [answers, setAnswers] = useState<Record<string, PendingUserInputDraftAnswer>>({});
  const [questionIndex, setQuestionIndex] = useState(0);
  const seededAnswers = seedUserInputDraftAnswers(customPrompt.questions, answers);

  return (
    <>
      <button type="button" aria-label="Outside" />
      <ComposerPendingUserInputPanel
        pendingUserInputs={[customPrompt]}
        cwd={undefined}
        threadRef={threadRef}
        respondingRequestIds={[]}
        answers={seededAnswers}
        questionIndex={questionIndex}
        onToggleOption={(questionId, optionValue) => {
          const question = customPrompt.questions.find((entry) => entry.id === questionId);
          if (!question) return false;
          setAnswers((existing) => ({
            ...existing,
            [questionId]: togglePendingUserInputOptionSelection(
              question,
              existing[questionId],
              optionValue,
            ),
          }));
          return true;
        }}
        onChangeCustomAnswer={(questionId, value) => {
          const question = customPrompt.questions.find((entry) => entry.id === questionId);
          if (!question) return;
          setAnswers((existing) => ({
            ...existing,
            [questionId]: setPendingUserInputCustomAnswer(question, existing[questionId], value),
          }));
        }}
        onSelectOtherOption={(questionId) => {
          const question = customPrompt.questions.find((entry) => entry.id === questionId);
          if (!question) return;
          setAnswers((existing) => {
            const currentDraft = existing[questionId];
            if (
              !currentDraft?.selectedOptionValues ||
              currentDraft.selectedOptionValues.length === 0
            ) {
              return existing;
            }
            return {
              ...existing,
              [questionId]: clearPendingUserInputSelectedOptions(question, currentDraft),
            };
          });
        }}
        onPrevious={() => setQuestionIndex((index) => Math.max(index - 1, 0))}
        onSelectQuestionIndex={setQuestionIndex}
        onAdvance={() => {
          if (questionIndex < customPrompt.questions.length - 1) {
            setQuestionIndex((index) => index + 1);
          } else {
            onAdvance(seededAnswers);
          }
        }}
        onDismiss={vi.fn()}
      />
    </>
  );
}

it("renders an Other radio row with inline input in single-select and submits custom text on Enter", async () => {
  const singlePrompt: PendingUserInput = {
    ...prompt,
    requestId: RuntimeRequestId.make("single-other"),
    questions: [
      {
        id: "deploy",
        header: "Deploy",
        question: "How should we deploy?",
        options: [
          { label: "Canary", description: "10% traffic first" },
          { label: "Blue/Green", description: "Swap full environments" },
        ],
        multiSelect: false,
      },
    ],
  };
  const onAdvance = vi.fn();
  await using screen = await render(
    <StatefulQuestionHarness customPrompt={singlePrompt} onAdvance={onAdvance} />,
  );

  // Digit shortcut 3 activates Other (2 suggested options + Other = 3) and focuses inline input without auto-advancing.
  screen.getByLabelText("Outside").element().focus();
  await userEvent.keyboard("3");

  const otherButton = screen.getByRole("button", { name: /^Other$/ });
  const otherInput = screen.getByRole("textbox", { name: "Other answer" });
  await expect.element(otherButton).toHaveAttribute("aria-pressed", "true");
  await expect.element(otherInput).toHaveFocus();
  expect(onAdvance).not.toHaveBeenCalled();

  await userEvent.type(otherInput, "Feature flag rollout");
  expect(onAdvance).not.toHaveBeenCalled();

  await userEvent.keyboard("{Enter}");
  expect(onAdvance).toHaveBeenCalledTimes(1);
  expect(onAdvance).toHaveBeenCalledWith({
    deploy: { customAnswer: "Feature flag rollout" },
  });
});

it("allows combining suggested checkboxes with Other in multi-select and clearing Other independently", async () => {
  const multiPrompt: PendingUserInput = {
    ...prompt,
    requestId: RuntimeRequestId.make("multi-other"),
    questions: [
      {
        id: "checks",
        header: "Checks",
        question: "Which checks should run?",
        options: [
          { label: "Lint", description: "Run linter" },
          { label: "Tests", description: "Run test suite" },
        ],
        multiSelect: true,
      },
    ],
  };
  const onAdvance = vi.fn();
  await using screen = await render(
    <StatefulQuestionHarness customPrompt={multiPrompt} onAdvance={onAdvance} />,
  );

  await userEvent.click(screen.getByRole("button", { name: /Lint/ }));
  const otherButton = screen.getByRole("button", { name: /^Other$/ });
  const otherInput = screen.getByRole("textbox", { name: "Other answer" });

  await userEvent.click(otherButton);
  await expect.element(otherButton).toHaveAttribute("aria-pressed", "true");
  await expect.element(otherInput).toHaveFocus();
  await userEvent.type(otherInput, "Typecheck");

  // Suggested checkbox stays checked alongside Other.
  await expect
    .element(screen.getByRole("button", { name: /Lint/ }))
    .toHaveAttribute("aria-pressed", "true");
  await expect.element(otherInput).toHaveValue("Typecheck");

  await userEvent.click(screen.getByRole("button", { name: /^Submit$/ }));
  expect(onAdvance).toHaveBeenLastCalledWith({
    checks: {
      selectedOptionValues: ["Lint"],
      customAnswer: "Typecheck",
    },
  });

  // Clicking the Other checkbox/label toggle clears custom text while keeping Lint checked.
  await userEvent.click(otherButton);
  await expect.element(otherButton).toHaveAttribute("aria-pressed", "false");
  await expect.element(otherInput).toHaveValue("");
  await expect
    .element(screen.getByRole("button", { name: /Lint/ }))
    .toHaveAttribute("aria-pressed", "true");
});

it("omits the Other row when allowCustomAnswer is false", async () => {
  const choiceOnlyPrompt: PendingUserInput = {
    ...prompt,
    requestId: RuntimeRequestId.make("choice-only"),
    questions: [
      {
        id: "confirm",
        header: "Confirm",
        question: "Proceed?",
        options: [
          { label: "Yes", description: "Continue" },
          { label: "No", description: "Cancel" },
        ],
        allowCustomAnswer: false,
        multiSelect: false,
      },
    ],
  };
  await using screen = await render(
    <StatefulQuestionHarness customPrompt={choiceOnlyPrompt} onAdvance={vi.fn()} />,
  );

  await expect.element(screen.getByRole("button", { name: /Yes/ })).toBeVisible();
  expect(document.querySelector("[data-pending-user-input-other-row]")).toBeNull();
  expect(document.querySelector("[data-pending-user-input-other-input]")).toBeNull();
});

it("supports multi-question step tabs and Previous / Next / Submit footer buttons", async () => {
  const multiStepPrompt: PendingUserInput = {
    ...prompt,
    requestId: RuntimeRequestId.make("multi-step"),
    questions: [
      {
        id: "q1",
        header: "Target",
        question: "Which target?",
        options: [{ label: "Web", description: "Web client" }],
        multiSelect: true,
      },
      {
        id: "q2",
        header: "Notes",
        question: "Any release notes?",
        options: [],
        multiSelect: false,
      },
    ],
  };
  const onAdvance = vi.fn();
  await using screen = await render(
    <StatefulQuestionHarness customPrompt={multiStepPrompt} onAdvance={onAdvance} />,
  );

  const tab1 = screen.getByRole("tab", { name: "Target" });
  const tab2 = screen.getByRole("tab", { name: "Notes" });
  await expect.element(tab1).toHaveAttribute("aria-selected", "true");
  await expect.element(tab2).toHaveAttribute("aria-selected", "false");

  // Pick Web on step 1, then click Next.
  await userEvent.click(screen.getByRole("button", { name: /Web/ }));
  await expect.element(tab1).toHaveAttribute("data-answered", "true");
  await userEvent.click(screen.getByRole("button", { name: /^Next$/ }));

  await expect.element(tab2).toHaveAttribute("aria-selected", "true");
  await expect.element(screen.getByText("Any release notes?")).toBeVisible();

  // Free-text question renders inline input directly inside the panel body.
  const freeTextInput = screen.getByRole("textbox", { name: "Your answer" });
  const submitButton = screen.getByRole("button", { name: "Submit answers" });
  await expect.element(submitButton).toBeDisabled();

  await userEvent.type(freeTextInput, "Ship on Monday");
  await expect.element(submitButton).toBeEnabled();

  // Navigate back with Previous, then jump forward using step tab 2 and submit.
  await userEvent.click(screen.getByRole("button", { name: "Previous" }));
  await expect.element(tab1).toHaveAttribute("aria-selected", "true");

  await userEvent.click(tab2);
  await expect.element(tab2).toHaveAttribute("aria-selected", "true");

  await userEvent.click(submitButton);
  expect(onAdvance).toHaveBeenCalledWith({
    q1: { customAnswer: "", selectedOptionValues: ["Web"] },
    q2: { customAnswer: "Ship on Monday" },
  });
});

it("types digits inside the inline Other input without triggering option shortcuts", async () => {
  const onToggleOption = vi.fn(() => true);
  const onAdvance = vi.fn();
  const singlePrompt: PendingUserInput = {
    ...prompt,
    requestId: RuntimeRequestId.make("digits-in-other"),
    questions: [
      {
        id: "port",
        header: "Port",
        question: "Which port should the server listen on?",
        options: [
          { label: "3000", description: "Default web port" },
          { label: "8080", description: "Alternate port" },
        ],
        multiSelect: false,
      },
    ],
  };

  function ControlledInputHarness() {
    const [answers, setAnswers] = useState<Record<string, PendingUserInputDraftAnswer>>({});
    return (
      <ComposerPendingUserInputPanel
        pendingUserInputs={[singlePrompt]}
        cwd={undefined}
        threadRef={threadRef}
        respondingRequestIds={[]}
        answers={answers}
        questionIndex={0}
        onToggleOption={onToggleOption}
        onChangeCustomAnswer={(questionId, value) =>
          setAnswers((existing) => ({ ...existing, [questionId]: { customAnswer: value } }))
        }
        onAdvance={onAdvance}
        onDismiss={vi.fn()}
      />
    );
  }

  await using screen = await render(<ControlledInputHarness />);
  const otherInput = screen.getByRole("textbox", { name: "Other answer" });
  await userEvent.click(otherInput);
  await userEvent.type(otherInput, "123");

  expect(onToggleOption).not.toHaveBeenCalled();
  await expect.element(otherInput).toHaveValue("123");
});

it("unchecks Other when clicking a suggested option after activating blank Other", async () => {
  const singlePrompt: PendingUserInput = {
    ...prompt,
    requestId: RuntimeRequestId.make("blank-other-then-option"),
    questions: [
      {
        id: "deploy",
        header: "Deploy",
        question: "How should we deploy?",
        options: [
          { label: "Canary", description: "10% traffic first" },
          { label: "Blue/Green", description: "Swap full environments" },
        ],
        multiSelect: false,
      },
    ],
  };
  await using screen = await render(
    <StatefulQuestionHarness customPrompt={singlePrompt} onAdvance={vi.fn()} />,
  );

  const otherButton = screen.getByRole("button", { name: /^Other$/ });
  const canaryButton = screen.getByRole("button", { name: /Canary/ });

  await userEvent.click(otherButton);
  await expect.element(otherButton).toHaveAttribute("aria-pressed", "true");
  await expect.element(canaryButton).toHaveAttribute("aria-pressed", "false");

  await userEvent.click(canaryButton);
  await expect.element(otherButton).toHaveAttribute("aria-pressed", "false");
  await expect.element(canaryButton).toHaveAttribute("aria-pressed", "true");
});

it("resets blank Other selection when switching to another question", async () => {
  const twoQuestionPrompt: PendingUserInput = {
    ...prompt,
    requestId: RuntimeRequestId.make("reset-other-on-switch"),
    questions: [
      {
        id: "q1",
        header: "First",
        question: "First question?",
        options: [{ label: "Alpha", description: "Option A" }],
        multiSelect: false,
      },
      {
        id: "q2",
        header: "Second",
        question: "Second question?",
        options: [{ label: "Beta", description: "Option B" }],
        multiSelect: false,
      },
    ],
  };
  await using screen = await render(
    <StatefulQuestionHarness customPrompt={twoQuestionPrompt} onAdvance={vi.fn()} />,
  );

  await userEvent.click(screen.getByRole("button", { name: /^Other$/ }));
  await expect
    .element(screen.getByRole("button", { name: /^Other$/ }))
    .toHaveAttribute("aria-pressed", "true");

  await userEvent.click(screen.getByRole("tab", { name: "Second" }));
  await expect
    .element(screen.getByRole("button", { name: /^Other$/ }))
    .toHaveAttribute("aria-pressed", "false");

  // Returning to Question 1 also keeps blank Other unchecked.
  await userEvent.click(screen.getByRole("tab", { name: "First" }));
  await expect
    .element(screen.getByRole("button", { name: /^Other$/ }))
    .toHaveAttribute("aria-pressed", "false");
});

it("preserves initialAnswer when focusing the inline Other input", async () => {
  const seededPrompt: PendingUserInput = {
    ...prompt,
    requestId: RuntimeRequestId.make("seeded-other"),
    questions: [
      {
        id: "summary",
        header: "Summary",
        question: "Confirm or edit the summary",
        options: [{ label: "Use default", description: "Keep generated summary" }],
        initialAnswer: "Initial suggested answer",
        multiSelect: false,
      },
    ],
  };
  await using screen = await render(
    <StatefulQuestionHarness customPrompt={seededPrompt} onAdvance={vi.fn()} />,
  );

  const otherInput = screen.getByRole("textbox", { name: "Other answer" });
  await expect.element(otherInput).toHaveValue("Initial suggested answer");

  await userEvent.click(otherInput);
  await expect.element(otherInput).toHaveValue("Initial suggested answer");
  await expect
    .element(screen.getByRole("button", { name: /^Other$/ }))
    .toHaveAttribute("aria-pressed", "true");
});

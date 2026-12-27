import type { RuntimeRequestId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { markdownFieldsDirection, markdownProseDirection, textDirection } from "~/textDirection";
import { useGT } from "gt-react";
import { CheckIcon, ChevronLeftIcon } from "lucide-react";
import {
  memo,
  use,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { flushSync } from "react-dom";
import { BackgroundThreadContext } from "./backgroundThread";
import { useStableCallback } from "~/hooks/useStableCallback";
import { type PendingUserInput } from "../../session-logic";
import {
  resolvePendingUserInputAnswer,
  type PendingUserInputDraftAnswer,
} from "@t3tools/client-runtime/state/pending-user-input";
import { derivePendingUserInputProgress } from "../../pendingUserInput";
import { Button } from "../ui/button";
import { CheckboxMark } from "../ui/checkbox";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "../ui/collapsible";
import { Kbd } from "../ui/kbd";
import { cn, isMacPlatform } from "~/lib/utils";
import { isEditableFocused } from "~/lib/editableFocus";
import { useOwnerWindow } from "~/lib/ownerWindow";
import { isInSideChatPane } from "~/lib/sideChatPane";
import { ComposerBanner } from "./ComposerBanner";
import ChatMarkdown from "../ChatMarkdown";

interface PendingUserInputPanelProps {
  pendingUserInputs: PendingUserInput[];
  cwd: string | undefined;
  threadRef: ScopedThreadRef;
  disabled?: boolean;
  submitDisabled?: boolean;
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  respondingRequestIds: RuntimeRequestId[];
  answers: Record<string, PendingUserInputDraftAnswer>;
  questionIndex: number;
  /** False when the option could not be taken; the panel then neither selects nor advances. */
  onToggleOption: (questionId: string, optionValue: string) => boolean;
  onChangeCustomAnswer?: (questionId: string, value: string) => void;
  onSelectOtherOption?: (questionId: string) => void;
  onPrevious?: () => void;
  onSelectQuestionIndex?: (questionIndex: number) => void;
  onAdvance: () => void;
  onDismiss: (requestId: RuntimeRequestId) => void;
}

export const ComposerPendingUserInputPanel = memo(function ComposerPendingUserInputPanel({
  pendingUserInputs,
  cwd,
  threadRef,
  disabled = false,
  submitDisabled = false,
  collapsed,
  onCollapsedChange,
  respondingRequestIds,
  answers,
  questionIndex,
  onToggleOption,
  onChangeCustomAnswer,
  onSelectOtherOption,
  onPrevious,
  onSelectQuestionIndex,
  onAdvance,
  onDismiss,
}: PendingUserInputPanelProps) {
  if (pendingUserInputs.length === 0) return null;
  const activePrompt = pendingUserInputs[0];
  if (!activePrompt) return null;

  return (
    <ComposerPendingUserInputCard
      key={activePrompt.requestId}
      prompt={activePrompt}
      cwd={cwd}
      threadRef={threadRef}
      disabled={disabled}
      submitDisabled={submitDisabled}
      collapsed={collapsed}
      onCollapsedChange={onCollapsedChange}
      isResponding={respondingRequestIds.includes(activePrompt.requestId)}
      answers={answers}
      questionIndex={questionIndex}
      onToggleOption={onToggleOption}
      onChangeCustomAnswer={onChangeCustomAnswer}
      onSelectOtherOption={onSelectOtherOption}
      onPrevious={onPrevious}
      onSelectQuestionIndex={onSelectQuestionIndex}
      onAdvance={onAdvance}
      onDismiss={onDismiss}
    />
  );
});

function hasExplicitQuestionAnswer(
  question: PendingUserInput["questions"][number],
  draft: PendingUserInputDraftAnswer | undefined,
): boolean {
  const resolved = resolvePendingUserInputAnswer(question, draft);
  if (resolved === null) return false;
  if (Array.isArray(resolved) && resolved.length === 0) {
    return false;
  }
  if (resolved === "" && (draft?.attachmentCount ?? 0) === 0 && question.required === false) {
    return false;
  }
  return true;
}

const ComposerPendingUserInputCard = memo(function ComposerPendingUserInputCard({
  prompt,
  cwd,
  threadRef,
  disabled,
  submitDisabled,
  collapsed,
  onCollapsedChange,
  isResponding,
  answers,
  questionIndex,
  onToggleOption,
  onChangeCustomAnswer,
  onSelectOtherOption,
  onPrevious,
  onSelectQuestionIndex,
  onAdvance,
  onDismiss,
}: {
  prompt: PendingUserInput;
  cwd: string | undefined;
  threadRef: ScopedThreadRef;
  disabled: boolean;
  submitDisabled: boolean;
  collapsed: boolean | undefined;
  onCollapsedChange: ((collapsed: boolean) => void) | undefined;
  isResponding: boolean;
  answers: Record<string, PendingUserInputDraftAnswer>;
  questionIndex: number;
  onToggleOption: (questionId: string, optionValue: string) => boolean;
  onChangeCustomAnswer: ((questionId: string, value: string) => void) | undefined;
  onSelectOtherOption: ((questionId: string) => void) | undefined;
  onPrevious: (() => void) | undefined;
  onSelectQuestionIndex: ((questionIndex: number) => void) | undefined;
  onAdvance: () => void;
  onDismiss: (requestId: RuntimeRequestId) => void;
}) {
  const gt = useGT();
  // Message-mode requests remain answerable after their provider turn ends.
  const canRespond = prompt.responseCapability !== "not_resumable";
  const responseDisabled = disabled || isResponding || !canRespond;
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const optionsRef = useRef<HTMLDivElement>(null);
  const otherInputRef = useRef<HTMLTextAreaElement>(null);
  const questionTextId = useId();
  const advance = useStableCallback(onAdvance);
  const [optimisticSingleSelect, setOptimisticSingleSelect] = useState<{
    questionId: string;
    optionValue: string;
  } | null>(null);
  const [otherSelectedQuestionId, setOtherSelectedQuestionId] = useState<string | null>(null);
  const [collapsedQuestionId, setCollapsedQuestionId] = useState<string | null>(null);
  // Keep question identity stable for its shortcut listener.
  const progress = derivePendingUserInputProgress(prompt.questions, answers, questionIndex);
  const activeQuestion = progress.activeQuestion;
  const allowCustomAnswer = activeQuestion?.allowCustomAnswer !== false;
  const hasOtherRow =
    activeQuestion !== null && allowCustomAnswer && activeQuestion.options.length > 0;
  const otherShortcutDigit =
    hasOtherRow && activeQuestion.options.length < 9 ? activeQuestion.options.length + 1 : null;
  const customAnswerActive = progress.customAnswer.trim().length > 0;
  const isOtherActive =
    allowCustomAnswer && (customAnswerActive || otherSelectedQuestionId === activeQuestion?.id);
  // Read before later hooks to preserve the question's compiler cache.
  const draftSelectedOptions = activeQuestion?.options.map((option) => {
    const optionValue = option.value ?? option.label;
    if (activeQuestion.multiSelect) {
      return progress.selectedOptionValues.includes(optionValue);
    }
    return !isOtherActive && progress.selectedOptionValues.includes(optionValue);
  });
  const isCollapsed =
    collapsed !== undefined
      ? collapsed
      : collapsedQuestionId !== null && collapsedQuestionId === activeQuestion?.id;

  if (
    optimisticSingleSelect &&
    activeQuestion &&
    !activeQuestion.multiSelect &&
    (optimisticSingleSelect.questionId !== activeQuestion.id ||
      (!customAnswerActive &&
        progress.selectedOptionValues.includes(optimisticSingleSelect.optionValue)))
  ) {
    setOptimisticSingleSelect(null);
  }
  if (otherSelectedQuestionId !== null && otherSelectedQuestionId !== activeQuestion?.id) {
    setOtherSelectedQuestionId(null);
  }

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clears the auto-advance timer when the question changes, input is disabled, or the panel unmounts
  useEffect(() => {
    const clearAutoAdvance = () => {
      if (autoAdvanceTimerRef.current !== null) {
        window.clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
    };
    if (disabled || activeQuestion?.id === undefined) clearAutoAdvance();
    return clearAutoAdvance;
  }, [activeQuestion?.id, disabled]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- typing replaces the picked option, so it stops that option's auto-advance timer
  useEffect(() => {
    if (progress.customAnswer.length === 0 || autoAdvanceTimerRef.current === null) return;
    window.clearTimeout(autoAdvanceTimerRef.current);
    autoAdvanceTimerRef.current = null;
  }, [progress.customAnswer]);

  // The panel's own window: a thread pop-out has its own keys and focus.
  const ownerDocument = useOwnerWindow().document;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- resizes the custom answer textarea height to fit its content as text changes
  useEffect(() => {
    const textarea = otherInputRef.current;
    if (!textarea || isCollapsed || activeQuestion?.id === undefined) return;
    textarea.style.height = "auto";
    if (progress.customAnswer.length > 0) {
      const borderHeight = textarea.offsetHeight - textarea.clientHeight;
      const contentHeight = textarea.scrollHeight + borderHeight;
      textarea.style.height = `${Math.min(contentHeight, 144)}px`;
      textarea.style.overflowY = contentHeight > 144 ? "auto" : "hidden";
      if (ownerDocument.activeElement === textarea) {
        textarea.scrollIntoView({ block: "nearest" });
      }
    } else {
      textarea.style.overflowY = "hidden";
    }
  }, [activeQuestion?.id, isCollapsed, ownerDocument, progress.customAnswer]);

  const clearAutoAdvanceTimer = () => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  };

  const activateOtherOption = (questionId: string, focusInput: boolean) => {
    if (responseDisabled) return;
    clearAutoAdvanceTimer();
    setOptimisticSingleSelect(null);
    setOtherSelectedQuestionId(questionId);
    if (!activeQuestion?.multiSelect) {
      onSelectOtherOption?.(questionId);
    }
    if (focusInput) {
      otherInputRef.current?.focus();
    }
  };

  const handleOtherRowToggle = (questionId: string) => {
    if (responseDisabled) return;
    if (activeQuestion?.multiSelect && isOtherActive) {
      setOtherSelectedQuestionId(null);
      onChangeCustomAnswer?.(questionId, "");
      return;
    }
    activateOtherOption(questionId, true);
  };

  const handleOptionSelection = (questionId: string, optionValue: string) => {
    if (responseDisabled) return;
    if (activeQuestion?.multiSelect) {
      onToggleOption(questionId, optionValue);
      return;
    }
    if (!onToggleOption(questionId, optionValue)) return;
    setOtherSelectedQuestionId(null);
    setOptimisticSingleSelect({ questionId, optionValue });
    clearAutoAdvanceTimer();
    autoAdvanceTimerRef.current = window.setTimeout(() => {
      autoAdvanceTimerRef.current = null;
      const hadFocus = optionsRef.current?.contains(ownerDocument.activeElement) ?? false;
      flushSync(advance);
      // The next question's options replace the focused one, so focus would fall to <body>.
      const options = optionsRef.current;
      if (!hadFocus || !options || options.contains(ownerDocument.activeElement)) return;
      (
        options.querySelector<HTMLElement>('[aria-pressed="true"]') ??
        options.querySelector<HTMLElement>("button")
      )?.focus();
    }, 200);
  };

  const selectOptionFromShortcut = useEffectEvent(handleOptionSelection);
  const selectOtherFromShortcut = useEffectEvent((questionId: string) => {
    activateOtherOption(questionId, true);
  });
  const backgroundThread = use(BackgroundThreadContext);
  const shortcutOptionCount =
    activeQuestion && !responseDisabled && !isCollapsed && !backgroundThread
      ? Math.min(activeQuestion.options.length + (hasOtherRow ? 1 : 0), 9)
      : 0;
  const answerBoxFocused = useSyncExternalStore(
    (onChange) => subscribeToDocumentFocus(ownerDocument, onChange),
    () => isComposerEditorElement(ownerDocument.activeElement),
  );
  const shortcutBadgePrefix =
    shortcutOptionCount > 0 && answerBoxFocused
      ? isMacPlatform(navigator.platform)
        ? "⌥"
        : "Alt+"
      : "";

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes a document keydown listener for digit shortcuts while a question is answerable
  useEffect(() => {
    if (!activeQuestion || shortcutOptionCount === 0) return;
    const handler = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target;
      if (isInSideChatPane(target)) return;
      // Focus starts in the answer box, where a bare digit types, so a modifier selects there.
      let digit: number;
      if (isComposerEditorElement(target)) {
        digit = answerBoxShortcutDigit(event);
      } else {
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        if (isEditableFocused(target)) return;
        if (
          target instanceof HTMLElement &&
          target.closest(
            '[role="dialog"], [aria-modal="true"], [role="menu"], [role="combobox"], [data-slot$="popup"]',
          )
        ) {
          return;
        }
        digit = Number.parseInt(event.key, 10);
      }
      if (Number.isNaN(digit) || digit < 1 || digit > 9) return;
      const optionIndex = digit - 1;
      if (hasOtherRow && optionIndex === activeQuestion.options.length) {
        event.preventDefault();
        if (event.repeat) return;
        selectOtherFromShortcut(activeQuestion.id);
        return;
      }
      if (optionIndex >= activeQuestion.options.length) return;
      const option = activeQuestion.options[optionIndex];
      if (!option) return;
      event.preventDefault();
      if (event.repeat) return;
      selectOptionFromShortcut(activeQuestion.id, option.value ?? option.label);
    };
    ownerDocument.addEventListener("keydown", handler);
    return () => ownerDocument.removeEventListener("keydown", handler);
  }, [activeQuestion, hasOtherRow, shortcutOptionCount, ownerDocument]);

  if (!activeQuestion) {
    return null;
  }

  const promptDirection = markdownFieldsDirection(
    prompt.questions.flatMap((question) => [
      question.header,
      question.question,
      ...question.options.flatMap((option) => [option.label, option.description ?? ""]),
    ]),
  );
  const questionTextAlign = promptDirection === "rtl" ? "text-right" : "text-left";
  const canNavigateBack =
    progress.questionIndex > 0 && (onPrevious !== undefined || onSelectQuestionIndex !== undefined);
  const primaryActionDisabled =
    responseDisabled ||
    submitDisabled ||
    (progress.isLastQuestion ? !progress.isComplete : !progress.canAdvance);
  const handleInlineInputKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      event.keyCode !== 229
    ) {
      event.preventDefault();
      if (!primaryActionDisabled) {
        clearAutoAdvanceTimer();
        onAdvance();
      }
    }
  };

  return (
    <Collapsible
      dir={promptDirection}
      open={!isCollapsed}
      data-pending-user-input-options={shortcutOptionCount > 0 ? shortcutOptionCount : undefined}
      onOpenChange={(open) => {
        if (collapsed !== undefined) {
          onCollapsedChange?.(!open);
        } else {
          setCollapsedQuestionId(open ? null : activeQuestion.id);
          onCollapsedChange?.(!open);
        }
      }}
    >
      <CollapsibleTrigger
        render={<ComposerBanner.Row render={<button type="button" />} />}
        title={
          isCollapsed
            ? gt`Show the question and its options`
            : gt`Hide the question and its options`
        }
        data-pending-user-input-toggle={isCollapsed ? "collapsed" : "expanded"}
        className="px-4 py-1.5"
      >
        <ComposerBanner.Content>
          <span
            className={cn(
              "min-w-0 text-muted-foreground",
              isCollapsed ? "max-w-1/2 truncate" : "wrap-anywhere",
            )}
            dir={textDirection(activeQuestion.header)}
          >
            {activeQuestion.header}
          </span>
          {isCollapsed ? (
            <>
              <ComposerBanner.Separator />
              <span
                className={cn("min-w-0 flex-1 truncate text-secondary-label", questionTextAlign)}
                dir={markdownProseDirection(activeQuestion.question)}
              >
                {activeQuestion.question}
              </span>
            </>
          ) : null}
        </ComposerBanner.Content>
        <ComposerBanner.Actions className="gap-0">
          {prompt.questions.length > 1 ? (
            <ComposerBanner.Count>
              {progress.questionIndex + 1}/{prompt.questions.length}
            </ComposerBanner.Count>
          ) : null}
          <ComposerBanner.ToggleIcon expanded={!isCollapsed} />
          {prompt.dismissible ? (
            <ComposerBanner.Dismiss
              render={<span role="button" tabIndex={0} />}
              aria-label={gt`Dismiss question without answering`}
              title={gt`Dismiss question without answering`}
              disabled={isResponding}
              data-pending-user-input-dismiss
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onDismiss(prompt.requestId);
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                event.stopPropagation();
                onDismiss(prompt.requestId);
              }}
            />
          ) : null}
        </ComposerBanner.Actions>
      </CollapsibleTrigger>
      <CollapsiblePanel>
        {prompt.questions.length > 1 ? (
          <div
            role="tablist"
            aria-label={gt`Questions`}
            data-pending-user-input-steps
            className="flex flex-wrap items-center gap-1 border-b border-border/40 px-4 pt-0.5 pb-1.5"
          >
            {prompt.questions.map((question, idx) => {
              const isCurrent = idx === progress.questionIndex;
              const isAnswered = hasExplicitQuestionAnswer(question, answers[question.id]);
              return (
                <button
                  key={question.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  data-pending-user-input-step={idx}
                  data-answered={isAnswered ? "true" : undefined}
                  disabled={disabled || isResponding}
                  onClick={() => {
                    clearAutoAdvanceTimer();
                    onSelectQuestionIndex?.(idx);
                  }}
                  className={cn(
                    "inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-medium outline-none transition-colors focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary/40",
                    isCurrent
                      ? "border-primary/40 bg-primary/12 text-foreground"
                      : isAnswered
                        ? "border-border/60 bg-muted/40 text-foreground/80 hover:bg-muted/70"
                        : "border-transparent bg-transparent text-muted-foreground hover:bg-muted/40 hover:text-foreground/80",
                    disabled || isResponding ? "cursor-not-allowed opacity-50" : "cursor-pointer",
                  )}
                >
                  {isAnswered ? (
                    <CheckIcon className="size-3 shrink-0 text-primary" aria-hidden="true" />
                  ) : null}
                  <span className="truncate" dir={textDirection(question.header)}>
                    {question.header}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}
        {/* A new question starts at the top, not at the previous question's scroll offset. */}
        <ComposerBanner.Scroll key={activeQuestion.id}>
          <ComposerBanner.Body className="ps-6 pe-4 pb-1 wrap-anywhere sm:ps-5.5">
            <div id={questionTextId}>
              <ChatMarkdown
                text={activeQuestion.question}
                cwd={cwd}
                threadRef={threadRef}
                lineBreaks
                className={cn("pt-0.5 text-foreground/85", questionTextAlign)}
              />
            </div>
            {/* Rows span the header row's width so the radios align with the question text and the shortcut column sits under the dismiss button. */}
            {activeQuestion.options.length > 0 ? (
              <div
                ref={optionsRef}
                role="group"
                aria-labelledby={questionTextId}
                className="-ms-2 mt-1.5 sm:-ms-1.5"
              >
                {activeQuestion.options.map((option, index) => {
                  const optionValue = option.value ?? option.label;
                  const isOptimisticallySelected =
                    optimisticSingleSelect?.questionId === activeQuestion.id &&
                    optimisticSingleSelect.optionValue === optionValue;
                  const isSelected =
                    isOptimisticallySelected || draftSelectedOptions?.[index] === true;
                  const className = cn(
                    questionTextAlign,
                    "group flex w-full items-start gap-2.5 rounded-md bg-transparent py-1.5 ps-2 sm:ps-1.5 outline-none transition-colors duration-150 focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary/25",
                    isSelected ? "text-foreground" : "text-foreground/70 hover:bg-muted/30",
                    responseDisabled && "opacity-50 cursor-not-allowed",
                    !responseDisabled && "cursor-pointer",
                  );
                  // The h-5 slots match the label's line box, so the indicator and shortcut stay on its first line.
                  const content = (
                    <>
                      <span className="pointer-events-none flex h-5 shrink-0 items-center">
                        {activeQuestion.multiSelect ? (
                          <CheckboxMark checked={isSelected} />
                        ) : (
                          <OptionRadio checked={isSelected} />
                        )}
                      </span>
                      <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                        <span className="text-sm font-medium" dir={textDirection(option.label)}>
                          {option.label}
                        </span>
                        {option.description && option.description !== option.label ? (
                          <span
                            className="text-secondary-label text-2xs"
                            dir={textDirection(option.description)}
                          >
                            {option.description}
                          </span>
                        ) : null}
                      </div>
                      {index < 9 ? (
                        <span className="flex h-5 min-w-7 shrink-0 items-center justify-end sm:min-w-6">
                          <Kbd>{`${shortcutBadgePrefix}${index + 1}`}</Kbd>
                        </span>
                      ) : null}
                    </>
                  );
                  // The preview sits outside the button: it can hold links, and a click on a single-select option advances.
                  return (
                    <div key={`${activeQuestion.id}:${optionValue}`}>
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        disabled={responseDisabled}
                        onClick={() => {
                          handleOptionSelection(activeQuestion.id, optionValue);
                        }}
                        className={className}
                      >
                        {content}
                      </button>
                      {option.preview ? (
                        <ChatMarkdown
                          text={option.preview}
                          cwd={cwd}
                          threadRef={threadRef}
                          lineBreaks
                          className="ps-9 pe-2 pb-1.5 text-xs text-foreground/70 sm:ps-8"
                        />
                      ) : null}
                    </div>
                  );
                })}
                {hasOtherRow ? (
                  <div
                    data-pending-user-input-other-row
                    className={cn(
                      questionTextAlign,
                      "group flex w-full flex-col gap-1.5 rounded-md bg-transparent py-1.5 ps-2 transition-colors duration-150 sm:ps-1.5",
                      isOtherActive ? "text-foreground" : "text-foreground/70 hover:bg-muted/30",
                      responseDisabled && "opacity-50 cursor-not-allowed",
                    )}
                  >
                    <div className="flex w-full items-center gap-2.5">
                      <button
                        type="button"
                        aria-pressed={isOtherActive}
                        disabled={responseDisabled}
                        onClick={() => {
                          handleOtherRowToggle(activeQuestion.id);
                        }}
                        className={cn(
                          "flex h-5 min-w-0 flex-1 items-center gap-2.5 rounded-sm bg-transparent outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary/25",
                          responseDisabled ? "cursor-not-allowed" : "cursor-pointer",
                        )}
                      >
                        <span className="pointer-events-none flex h-5 shrink-0 items-center">
                          {activeQuestion.multiSelect ? (
                            <CheckboxMark checked={isOtherActive} />
                          ) : (
                            <OptionRadio checked={isOtherActive} />
                          )}
                        </span>
                        <span className="text-sm font-medium">
                          {gt({ context: "option label for custom user answer" })`Other`}
                        </span>
                      </button>
                      {otherShortcutDigit !== null ? (
                        <span className="flex h-5 min-w-7 shrink-0 items-center justify-end sm:min-w-6">
                          <Kbd>{`${shortcutBadgePrefix}${otherShortcutDigit}`}</Kbd>
                        </span>
                      ) : null}
                    </div>
                    <div className="ps-7 pe-1 sm:ps-6.5">
                      <textarea
                        ref={otherInputRef}
                        rows={1}
                        dir="auto"
                        data-pending-user-input-other-input
                        disabled={responseDisabled}
                        value={progress.customAnswer}
                        placeholder={gt`Type your own answer...`}
                        aria-label={gt`Other answer`}
                        onFocus={() => {
                          activateOtherOption(activeQuestion.id, false);
                        }}
                        onChange={(event) => {
                          if (responseDisabled) return;
                          clearAutoAdvanceTimer();
                          setOptimisticSingleSelect(null);
                          setOtherSelectedQuestionId(activeQuestion.id);
                          onChangeCustomAnswer?.(activeQuestion.id, event.target.value);
                        }}
                        onKeyDown={handleInlineInputKeyDown}
                        className={cn(
                          "block max-h-36 w-full resize-none overflow-y-auto rounded-md border bg-background/60 px-2.5 py-1.5 text-sm leading-5 text-foreground placeholder:text-muted-foreground/70 outline-none transition-colors",
                          isOtherActive
                            ? "border-primary/45 focus:border-primary/70 focus:ring-1 focus:ring-inset focus:ring-primary/25"
                            : "border-border/60 hover:border-border focus:border-primary/70 focus:ring-1 focus:ring-inset focus:ring-primary/25",
                          responseDisabled && "cursor-not-allowed",
                        )}
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            ) : allowCustomAnswer ? (
              <div className="mt-2 pb-1">
                <textarea
                  ref={otherInputRef}
                  rows={1}
                  dir="auto"
                  data-pending-user-input-other-input
                  disabled={responseDisabled}
                  value={progress.customAnswer}
                  placeholder={gt`Type your answer...`}
                  aria-label={gt`Your answer`}
                  onChange={(event) => {
                    if (responseDisabled) return;
                    onChangeCustomAnswer?.(activeQuestion.id, event.target.value);
                  }}
                  onKeyDown={handleInlineInputKeyDown}
                  className={cn(
                    "block max-h-36 w-full resize-none overflow-y-auto rounded-md border border-border/60 bg-background/60 px-2.5 py-1.5 text-sm leading-5 text-foreground placeholder:text-muted-foreground/70 outline-none transition-colors hover:border-border focus:border-primary/70 focus:ring-1 focus:ring-inset focus:ring-primary/25",
                    responseDisabled && "opacity-50 cursor-not-allowed",
                  )}
                />
              </div>
            ) : null}
          </ComposerBanner.Body>
        </ComposerBanner.Scroll>
        <div
          data-pending-user-input-footer
          className="flex items-center justify-between gap-2 border-t border-border/40 px-4 pt-1.5 pb-1"
        >
          <div>
            {canNavigateBack ? (
              <Button
                size="xs"
                variant="ghost"
                disabled={responseDisabled}
                onClick={() => {
                  clearAutoAdvanceTimer();
                  if (onPrevious) {
                    onPrevious();
                  } else {
                    onSelectQuestionIndex?.(Math.max(progress.questionIndex - 1, 0));
                  }
                }}
              >
                <ChevronLeftIcon aria-hidden="true" />
                {gt({ context: "button that goes to the previous question" })`Previous`}
              </Button>
            ) : null}
          </div>
          <Button
            size="xs"
            variant="default"
            disabled={primaryActionDisabled}
            data-pending-user-input-advance
            onClick={() => {
              clearAutoAdvanceTimer();
              onAdvance();
            }}
          >
            {isResponding
              ? gt`Submitting...`
              : progress.isLastQuestion
                ? prompt.questions.length > 1
                  ? gt`Submit answers`
                  : gt({ context: "verb, submits answers" })`Submit`
                : gt({ context: "button that goes to the next question" })`Next`}
          </Button>
        </div>
      </CollapsiblePanel>
    </Collapsible>
  );
});

// Drawn with ui/radio-group's look instead of using its Radio: Radio only checks inside a
// RadioGroup, whose arrow keys select options and would trip the single-select auto-advance.
function OptionRadio({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-flex size-4.5 shrink-0 items-center justify-center rounded-full border border-foreground/55 bg-background not-dark:bg-clip-padding sm:size-4 dark:bg-input/32",
        checked ? "shadow-none" : "shadow-xs/5",
      )}
    >
      {checked ? (
        <span className="-inset-px absolute flex items-center justify-center rounded-full bg-primary before:size-2 before:rounded-full before:bg-primary-foreground sm:before:size-1.5 forced-colors:bg-[Highlight]" />
      ) : null}
    </span>
  );
}

function isComposerEditorElement(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    !isInSideChatPane(target) &&
    target.closest('[data-testid="composer-editor"]') !== null
  );
}

function subscribeToDocumentFocus(doc: Document, onChange: () => void) {
  doc.addEventListener("focusin", onChange);
  doc.addEventListener("focusout", onChange);
  return () => {
    doc.removeEventListener("focusin", onChange);
    doc.removeEventListener("focusout", onChange);
  };
}

// Option+digit, plus Control+digit on macOS; the digit comes from event.code. Numpad is excluded
// (Alt+numpad enters character codes on Windows). On macOS, Option+digit that types printable
// ASCII (UK `#`, German `[`) keeps typing; AZERTY Alt+Digit1 reports `&` off macOS and still picks.
function answerBoxShortcutDigit(event: globalThis.KeyboardEvent): number {
  if (event.metaKey || event.shiftKey) return Number.NaN;
  const isMac = isMacPlatform(navigator.platform);
  const optionDigit = event.altKey && !event.ctrlKey;
  const controlDigit = event.ctrlKey && !event.altKey && isMac;
  if (!optionDigit && !controlDigit) return Number.NaN;
  if (optionDigit && isMac && /^[!-/:-~]$/.test(event.key)) return Number.NaN;
  const match = /^Digit([1-9])$/.exec(event.code);
  return match ? Number(match[1]) : Number.NaN;
}

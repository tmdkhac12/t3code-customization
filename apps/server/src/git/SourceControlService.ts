import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";

import {
  GitCommandError,
  type VcsCommitInput,
  type VcsCommitResult,
  type VcsDiscardFilesInput,
  type VcsFetchInput,
  type VcsGetCommitFilesInput,
  type VcsGetCommitFilesResult,
  type VcsGetCommitGraphInput,
  type VcsGetCommitGraphResult,
  type VcsGetFileDiffInput,
  type VcsGetFileDiffResult,
  type VcsGetSourceControlStateInput,
  type VcsGetSourceControlStateResult,
  type VcsMutationOkResult,
  type VcsStageFilesInput,
  type VcsUnstageFilesInput,
} from "@t3tools/contracts/git";
import type { VcsError } from "@t3tools/contracts/vcs";

import * as ServerConfig from "../config.ts";
import * as GitVcsDriver from "../vcs/GitVcsDriver.ts";
import * as VcsDriverRegistry from "../vcs/VcsDriverRegistry.ts";
import * as KnownWorkspaces from "../workspace/KnownWorkspaces.ts";
import { withGitActionLease, withGitCheckoutLease } from "../workspace/workspaceLease.ts";
import { isFilesystemRoot } from "../worktreesDirectory.ts";

const detectionDetail = (cause: VcsError, fallback: string) =>
  cause._tag === "VcsRepositoryDetectionError" ? cause.detail : fallback;

export class SourceControlService extends Context.Service<
  SourceControlService,
  {
    readonly getSourceControlState: (
      input: VcsGetSourceControlStateInput,
    ) => Effect.Effect<VcsGetSourceControlStateResult, GitCommandError>;
    readonly getCommitGraph: (
      input: VcsGetCommitGraphInput,
    ) => Effect.Effect<VcsGetCommitGraphResult, GitCommandError>;
    readonly getCommitFiles: (
      input: VcsGetCommitFilesInput,
    ) => Effect.Effect<VcsGetCommitFilesResult, GitCommandError>;
    readonly getFileDiff: (
      input: VcsGetFileDiffInput,
    ) => Effect.Effect<VcsGetFileDiffResult, GitCommandError>;
    readonly stageFiles: (
      input: VcsStageFilesInput,
    ) => Effect.Effect<VcsMutationOkResult, GitCommandError>;
    readonly unstageFiles: (
      input: VcsUnstageFilesInput,
    ) => Effect.Effect<VcsMutationOkResult, GitCommandError>;
    readonly discardFiles: (
      input: VcsDiscardFilesInput,
    ) => Effect.Effect<VcsMutationOkResult, GitCommandError>;
    readonly fetch: (input: VcsFetchInput) => Effect.Effect<VcsMutationOkResult, GitCommandError>;
    readonly commit: (input: VcsCommitInput) => Effect.Effect<VcsCommitResult, GitCommandError>;
  }
>()("t3/git/SourceControlService") {}

const make = Effect.gen(function* () {
  const config = yield* ServerConfig.ServerConfig;
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const registry = yield* VcsDriverRegistry.VcsDriverRegistry;
  const git = yield* GitVcsDriver.GitVcsDriver;
  const knownWorkspaces = yield* KnownWorkspaces.KnownWorkspaces;

  const checkoutRoot = (rootPath: string) =>
    fileSystem.realPath(rootPath).pipe(Effect.orElseSucceed(() => rootPath));
  const withCheckoutLease = <A, E, R>(rootPath: string, effect: Effect.Effect<A, E, R>) =>
    checkoutRoot(rootPath).pipe(Effect.flatMap((cwd) => withGitCheckoutLease(cwd, effect)));

  const canonicalizePath = (operation: string, value: string) => {
    const resolvedPath = path.resolve(value);
    return fileSystem.realPath(resolvedPath).pipe(
      Effect.catchTags({
        PlatformError: (cause) =>
          cause.reason._tag === "NotFound"
            ? Effect.succeed(resolvedPath)
            : Effect.fail(
                new GitCommandError({
                  operation,
                  command: "workspace-boundary",
                  cwd: resolvedPath,
                  detail: "Failed to resolve a path while validating the workspace boundary.",
                  cause,
                }),
              ),
      }),
    );
  };

  const assertReadWorkspaceBound = Effect.fn("SourceControlService.assertReadWorkspaceBound")(
    function* (operation: string, targetPath: string) {
      const [candidate, workspaceRoot] = yield* Effect.all([
        canonicalizePath(operation, targetPath),
        canonicalizePath(operation, config.cwd),
      ]);
      if (
        (!isFilesystemRoot(workspaceRoot, path) &&
          KnownWorkspaces.isWithinRoot(path, candidate, workspaceRoot)) ||
        (yield* knownWorkspaces.contains(candidate))
      ) {
        return;
      }
      return yield* new GitCommandError({
        operation,
        command: "workspace-boundary",
        cwd: targetPath,
        detail: "Source control path must stay within a known workspace.",
      });
    },
  );

  const assertWriteWorkspaceBound = Effect.fn("SourceControlService.assertWriteWorkspaceBound")(
    function* (operation: string, targetPath: string) {
      yield* knownWorkspaces.assertContains(targetPath).pipe(
        Effect.mapError(
          (cause) =>
            new GitCommandError({
              operation,
              command: "workspace-boundary",
              cwd: targetPath,
              detail: "Source control path must stay within a known workspace.",
              cause,
            }),
        ),
      );
    },
  );

  const detectRepo = Effect.fn("SourceControlService.detectRepo")(function* (
    operation: string,
    cwd: string,
  ) {
    return yield* registry.detect({ cwd }).pipe(
      Effect.mapError(
        (cause) =>
          new GitCommandError({
            operation,
            command: "vcs-route",
            cwd,
            detail: detectionDetail(cause, "Failed to detect a VCS repository."),
            cause,
          }),
      ),
    );
  });

  const resolveRepo = Effect.fn("SourceControlService.resolveRepo")(function* (
    operation: string,
    cwd: string,
  ) {
    return yield* registry.resolve({ cwd }).pipe(
      Effect.mapError(
        (cause) =>
          new GitCommandError({
            operation,
            command: "vcs-route",
            cwd,
            detail: detectionDetail(cause, "Failed to resolve the VCS driver."),
            cause,
          }),
      ),
    );
  });

  return SourceControlService.of({
    getSourceControlState: Effect.fn("SourceControlService.getSourceControlState")(
      function* (input) {
        yield* assertReadWorkspaceBound("SourceControlService.getSourceControlState", input.cwd);
        const handle = yield* detectRepo("SourceControlService.getSourceControlState", input.cwd);
        if (!handle) {
          return {
            isGitRepo: false,
            branch: null,
            upstream: null,
            headSha: null,
            aheadCount: 0,
            behindCount: 0,
            isDetached: false,
            staged: [],
            unstaged: [],
            conflicts: [],
          };
        }
        yield* assertReadWorkspaceBound(
          "SourceControlService.getSourceControlState",
          handle.repository.rootPath,
        );
        return yield* git.getSourceControlState(input);
      },
    ),
    getCommitGraph: Effect.fn("SourceControlService.getCommitGraph")(function* (input) {
      yield* assertReadWorkspaceBound("SourceControlService.getCommitGraph", input.cwd);
      const handle = yield* detectRepo("SourceControlService.getCommitGraph", input.cwd);
      if (!handle) {
        return {
          headSha: null,
          currentBranch: null,
          commits: [],
          hasMore: false,
        };
      }
      yield* assertReadWorkspaceBound(
        "SourceControlService.getCommitGraph",
        handle.repository.rootPath,
      );
      return yield* git.getCommitGraph(input);
    }),
    getCommitFiles: Effect.fn("SourceControlService.getCommitFiles")(function* (input) {
      yield* assertReadWorkspaceBound("SourceControlService.getCommitFiles", input.cwd);
      const handle = yield* resolveRepo("SourceControlService.getCommitFiles", input.cwd);
      yield* assertReadWorkspaceBound(
        "SourceControlService.getCommitFiles",
        handle.repository.rootPath,
      );
      return yield* git.getCommitFiles(input);
    }),
    getFileDiff: Effect.fn("SourceControlService.getFileDiff")(function* (input) {
      yield* assertReadWorkspaceBound("SourceControlService.getFileDiff", input.cwd);
      const handle = yield* resolveRepo("SourceControlService.getFileDiff", input.cwd);
      yield* assertReadWorkspaceBound(
        "SourceControlService.getFileDiff",
        handle.repository.rootPath,
      );
      return yield* git.getFileDiff(input);
    }),
    stageFiles: Effect.fn("SourceControlService.stageFiles")(function* (input) {
      yield* assertWriteWorkspaceBound("SourceControlService.stageFiles", input.cwd);
      const handle = yield* resolveRepo("SourceControlService.stageFiles", input.cwd);
      yield* assertWriteWorkspaceBound(
        "SourceControlService.stageFiles",
        handle.repository.rootPath,
      );
      return yield* withCheckoutLease(handle.repository.rootPath, git.stageFiles(input));
    }),
    unstageFiles: Effect.fn("SourceControlService.unstageFiles")(function* (input) {
      yield* assertWriteWorkspaceBound("SourceControlService.unstageFiles", input.cwd);
      const handle = yield* resolveRepo("SourceControlService.unstageFiles", input.cwd);
      yield* assertWriteWorkspaceBound(
        "SourceControlService.unstageFiles",
        handle.repository.rootPath,
      );
      return yield* withCheckoutLease(handle.repository.rootPath, git.unstageFiles(input));
    }),
    discardFiles: Effect.fn("SourceControlService.discardFiles")(function* (input) {
      yield* assertWriteWorkspaceBound("SourceControlService.discardFiles", input.cwd);
      const handle = yield* resolveRepo("SourceControlService.discardFiles", input.cwd);
      yield* assertWriteWorkspaceBound(
        "SourceControlService.discardFiles",
        handle.repository.rootPath,
      );
      return yield* withCheckoutLease(handle.repository.rootPath, git.discardFiles(input));
    }),
    fetch: Effect.fn("SourceControlService.fetch")(function* (input) {
      yield* assertWriteWorkspaceBound("SourceControlService.fetch", input.cwd);
      const handle = yield* resolveRepo("SourceControlService.fetch", input.cwd);
      yield* assertWriteWorkspaceBound("SourceControlService.fetch", handle.repository.rootPath);
      const root = yield* checkoutRoot(handle.repository.rootPath);
      return yield* withGitActionLease(root, () => git.fetch(input));
    }),
    commit: Effect.fn("SourceControlService.commit")(function* (input) {
      yield* assertWriteWorkspaceBound("SourceControlService.commit", input.cwd);
      const handle = yield* resolveRepo("SourceControlService.commit", input.cwd);
      yield* assertWriteWorkspaceBound("SourceControlService.commit", handle.repository.rootPath);
      const root = yield* checkoutRoot(handle.repository.rootPath);
      return yield* withGitActionLease(root, (withLocalChanges) =>
        git.sourceControlCommit(input, { withLocalChanges }),
      );
    }),
  });
});

export const layer = Layer.effect(SourceControlService, make);

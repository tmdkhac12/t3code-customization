import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import * as Effect from "effect/Effect";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";

import {
  createAtomCommandScheduler,
  createEnvironmentRpcCommand,
  createEnvironmentRpcQueryAtomFamily,
  createEnvironmentRpcSubscriptionAtomFamily,
} from "./runtime.ts";
import type { EnvironmentRegistry } from "../connection/registry.ts";
import * as Persistence from "../platform/persistence.ts";
import { vcsCommandConcurrency, vcsCommandScheduler } from "./vcsCommandScheduler.ts";
import { invalidateCachedVcsRefs } from "./vcsRefInvalidation.ts";

const sourceControlRevisionAtom = Atom.family((_key: string) => Atom.make(0).pipe(Atom.keepAlive));

const sourceControlRevisionKey = (environmentId: EnvironmentId, cwd: string) =>
  `${environmentId.length}:${environmentId}${cwd}`;

const invalidateSourceControlState = (
  registry: AtomRegistry.AtomRegistry,
  target: { readonly environmentId: EnvironmentId; readonly cwd: string },
) => {
  registry.update(
    sourceControlRevisionAtom(sourceControlRevisionKey(target.environmentId, target.cwd)),
    (revision) => revision + 1,
  );
};

export function createSourceControlEnvironmentAtoms<R, E>(
  runtime: Atom.AtomRuntime<EnvironmentRegistry | Persistence.EnvironmentCacheStore | R, E>,
) {
  const commandScheduler = createAtomCommandScheduler();
  const bumpRevision = (
    target: { readonly environmentId: EnvironmentId; readonly input: { readonly cwd: string } },
    registry: AtomRegistry.AtomRegistry,
  ) =>
    Effect.sync(() => {
      invalidateSourceControlState(registry, {
        environmentId: target.environmentId,
        cwd: target.input.cwd,
      });
    });
  const bumpRevisionAndRefs = (
    target: { readonly environmentId: EnvironmentId; readonly input: { readonly cwd: string } },
    registry: AtomRegistry.AtomRegistry,
  ) =>
    bumpRevision(target, registry).pipe(
      Effect.andThen(
        invalidateCachedVcsRefs(registry, {
          environmentId: target.environmentId,
          cwd: target.input.cwd,
        }),
      ),
    );

  return {
    discovery: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:server:source-control-discovery",
      tag: WS_METHODS.serverDiscoverSourceControl,
    }),
    appAccess: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:source-control:app-access",
      tag: WS_METHODS.sourceControlAppAccess,
    }),
    // One check, as after cloning, where no view keeps the query mounted.
    checkAppAccess: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:source-control:check-app-access",
      tag: WS_METHODS.sourceControlAppAccess,
    }),
    checkStarred: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:source-control:check-starred",
      tag: WS_METHODS.sourceControlStarred,
    }),
    star: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:source-control:star",
      tag: WS_METHODS.sourceControlStar,
    }),
    repository: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:source-control:repository",
      tag: WS_METHODS.sourceControlLookupRepository,
    }),
    // Creation resolves its host when it runs, so a reopened dialog must not show an older one.
    publishHost: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:source-control:publish-host",
      tag: WS_METHODS.sourceControlPublishHost,
      staleTimeMs: 0,
      idleTtlMs: 0,
    }),
    // Clone-backed project creation. The RPC returns once the project exists
    // and the clone runs in the background; `projectClones` carries progress.
    startProjectClone: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:source-control:project-clone-start",
      tag: WS_METHODS.projectCloneStart,
      scheduler: commandScheduler,
      concurrency: {
        mode: "serial",
        key: ({ environmentId }) => environmentId,
      },
    }),
    // Cancel and retry share the start queue so a double click cannot race
    // two actions against the same clone.
    cancelProjectClone: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:source-control:project-clone-cancel",
      tag: WS_METHODS.projectCloneCancel,
      scheduler: commandScheduler,
      concurrency: {
        mode: "serial",
        key: ({ environmentId }) => environmentId,
      },
    }),
    retryProjectClone: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:source-control:project-clone-retry",
      tag: WS_METHODS.projectCloneRetry,
      scheduler: commandScheduler,
      concurrency: {
        mode: "serial",
        key: ({ environmentId }) => environmentId,
      },
    }),
    // Unscheduled: a pending sign-in waits on the user for minutes and must not hold up clones.
    startSignIn: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:source-control:sign-in-start",
      tag: WS_METHODS.sourceControlSignInStart,
    }),
    waitForSignIn: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:source-control:sign-in-wait",
      tag: WS_METHODS.sourceControlSignInWait,
    }),
    cancelSignIn: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:source-control:sign-in-cancel",
      tag: WS_METHODS.sourceControlSignInCancel,
    }),
    projectClones: createEnvironmentRpcSubscriptionAtomFamily(runtime, {
      label: "environment-data:source-control:project-clones",
      tag: WS_METHODS.subscribeProjectClones,
    }),
    publishRepository: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:source-control:publish-repository",
      tag: WS_METHODS.sourceControlPublishRepository,
      scheduler: vcsCommandScheduler,
      concurrency: vcsCommandConcurrency,
      onSettled: bumpRevisionAndRefs,
    }),
    state: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:source-control:vcs-state",
      tag: WS_METHODS.vcsGetSourceControlState,
      staleTimeMs: 2_000,
      refreshTrigger: ({ environmentId, input }) =>
        sourceControlRevisionAtom(sourceControlRevisionKey(environmentId, input.cwd)),
    }),
    commitGraph: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:source-control:commit-graph",
      tag: WS_METHODS.vcsGetCommitGraph,
      staleTimeMs: 5_000,
      refreshTrigger: ({ environmentId, input }) =>
        sourceControlRevisionAtom(sourceControlRevisionKey(environmentId, input.cwd)),
    }),
    readCommitGraph: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:source-control:read-commit-graph",
      tag: WS_METHODS.vcsGetCommitGraph,
    }),
    commitFiles: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:source-control:commit-files",
      tag: WS_METHODS.vcsGetCommitFiles,
      staleTimeMs: 5 * 60_000,
    }),
    fileDiff: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:source-control:file-diff",
      tag: WS_METHODS.vcsGetFileDiff,
      staleTimeMs: 2_000,
      refreshTrigger: ({ environmentId, input }) =>
        input.scope === "commit"
          ? undefined
          : sourceControlRevisionAtom(sourceControlRevisionKey(environmentId, input.cwd)),
    }),
    stageFiles: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:source-control:stage-files",
      tag: WS_METHODS.vcsStageFiles,
      scheduler: vcsCommandScheduler,
      concurrency: vcsCommandConcurrency,
      onSettled: bumpRevision,
    }),
    unstageFiles: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:source-control:unstage-files",
      tag: WS_METHODS.vcsUnstageFiles,
      scheduler: vcsCommandScheduler,
      concurrency: vcsCommandConcurrency,
      onSettled: bumpRevision,
    }),
    discardFiles: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:source-control:discard-files",
      tag: WS_METHODS.vcsDiscardFiles,
      scheduler: vcsCommandScheduler,
      concurrency: vcsCommandConcurrency,
      onSettled: bumpRevision,
    }),
    fetch: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:source-control:fetch",
      tag: WS_METHODS.vcsFetch,
      scheduler: vcsCommandScheduler,
      concurrency: vcsCommandConcurrency,
      onSettled: bumpRevisionAndRefs,
    }),
    commit: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:source-control:commit",
      tag: WS_METHODS.vcsCommit,
      scheduler: vcsCommandScheduler,
      concurrency: vcsCommandConcurrency,
      onSettled: bumpRevisionAndRefs,
    }),
    invalidate: invalidateSourceControlState,
  };
}

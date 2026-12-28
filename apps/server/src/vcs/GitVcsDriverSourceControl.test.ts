import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";

import { symlinksSupported } from "@t3tools/shared/testing/symlinks";
import * as ServerConfig from "../config.ts";
import * as SourceControlService from "../git/SourceControlService.ts";
import * as KnownWorkspaces from "../workspace/KnownWorkspaces.ts";
import * as GitVcsDriver from "./GitVcsDriver.ts";
import * as VcsDriverRegistry from "./VcsDriverRegistry.ts";
import * as VcsProcess from "./VcsProcess.ts";

const makeTestLayer = (
  workspaceRoot: string,
  options?: {
    readonly serverCwd?: string;
    readonly knownRoots?: ReadonlyArray<string>;
  },
) => {
  const baseServices = Layer.mergeAll(NodeServices.layer, NodeCrypto.layer);
  const configLayer = ServerConfig.layerTest(options?.serverCwd ?? workspaceRoot, {
    prefix: "t3-source-control-test-",
  }).pipe(Layer.provide(baseServices));
  const knownRoots = options?.knownRoots ?? [workspaceRoot];
  const knownWorkspacesLayer = Layer.effect(
    KnownWorkspaces.KnownWorkspaces,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const resolveReal = (value: string) => {
        const resolved = path.resolve(value);
        return fs.realPath(resolved).pipe(Effect.orElseSucceed(() => resolved));
      };
      const contains = (candidate: string) =>
        Effect.gen(function* () {
          const realCandidate = yield* resolveReal(candidate);
          for (const root of knownRoots) {
            const realRoot = yield* resolveReal(root);
            if (KnownWorkspaces.isWithinRoot(path, realCandidate, realRoot)) {
              return true;
            }
          }
          return false;
        });
      return KnownWorkspaces.KnownWorkspaces.of({
        contains,
        assertContains: (cwd) =>
          Effect.gen(function* () {
            const realCwd = yield* fs
              .realPath(path.resolve(cwd))
              .pipe(
                Effect.mapError(
                  (cause) => new KnownWorkspaces.UnknownWorkspaceError({ cwd, cause }),
                ),
              );
            if (!(yield* contains(realCwd))) {
              return yield* new KnownWorkspaces.UnknownWorkspaceError({ cwd });
            }
          }),
      });
    }),
  ).pipe(Layer.provide(baseServices));

  const driverLayer = GitVcsDriver.layer.pipe(
    Layer.provideMerge(VcsProcess.layer),
    Layer.provideMerge(configLayer),
    Layer.provideMerge(baseServices),
  );
  const registryLayer = VcsDriverRegistry.layer.pipe(Layer.provideMerge(driverLayer));
  return SourceControlService.layer.pipe(
    Layer.provideMerge(knownWorkspacesLayer),
    Layer.provideMerge(registryLayer),
  );
};

const runGit = (driver: GitVcsDriver.GitVcsDriver["Service"], cwd: string, args: string[]) =>
  driver
    .execute({
      operation: "test.sourceControl.git",
      cwd,
      args: ["-c", "user.email=dev@example.com", "-c", "user.name=Dev User", ...args],
    })
    .pipe(Effect.map((result) => result.stdout.trim()));

const initTestRepo = (driver: GitVcsDriver.GitVcsDriver["Service"], cwd: string) =>
  Effect.gen(function* () {
    yield* runGit(driver, cwd, ["init", "-b", "main"]);
    yield* runGit(driver, cwd, ["config", "user.email", "dev@example.com"]);
    yield* runGit(driver, cwd, ["config", "user.name", "Dev User"]);
  });

it.layer(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer))(
  "GitVcsDriver source control",
  (it) => {
    it.effect("handles non-git directories and unborn HEAD cleanly", () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const tempDir = yield* fs.makeTempDirectoryScoped({ prefix: "t3-sc-unborn-" });

        yield* Effect.gen(function* () {
          const driver = yield* GitVcsDriver.GitVcsDriver;
          const service = yield* SourceControlService.SourceControlService;

          const nonRepoState = yield* service.getSourceControlState({ cwd: tempDir });
          assert.isFalse(nonRepoState.isGitRepo);
          assert.deepStrictEqual(nonRepoState.staged, []);
          assert.deepStrictEqual(nonRepoState.unstaged, []);
          assert.deepStrictEqual(nonRepoState.conflicts, []);

          const nonRepoGraph = yield* service.getCommitGraph({ cwd: tempDir });
          assert.isNull(nonRepoGraph.headSha);
          assert.deepStrictEqual(nonRepoGraph.commits, []);
          assert.isFalse(nonRepoGraph.hasMore);

          // Also prime the driver's null cache directly before running git init externally.
          const directNonRepoState = yield* driver.getSourceControlState({ cwd: tempDir });
          assert.isFalse(directNonRepoState.isGitRepo);

          yield* initTestRepo(driver, tempDir);
          yield* fs.writeFileString(path.join(tempDir, "staged.txt"), "hello\nworld\n");
          yield* fs.writeFileString(path.join(tempDir, "untracked.txt"), "new\n");
          yield* service.stageFiles({ cwd: tempDir, paths: ["staged.txt"] });

          const unbornState = yield* service.getSourceControlState({ cwd: tempDir });
          assert.isTrue(unbornState.isGitRepo);
          assert.strictEqual(unbornState.branch, "main");
          assert.isNull(unbornState.headSha);
          assert.isFalse(unbornState.isDetached);
          assert.deepStrictEqual(
            unbornState.staged.map((entry) => ({
              path: entry.path,
              status: entry.status,
              insertions: entry.insertions,
              deletions: entry.deletions,
            })),
            [{ path: "staged.txt", status: "added", insertions: 2, deletions: 0 }],
          );
          assert.deepStrictEqual(
            unbornState.unstaged.map((entry) => ({ path: entry.path, status: entry.status })),
            [{ path: "untracked.txt", status: "untracked" }],
          );

          const unbornGraph = yield* service.getCommitGraph({ cwd: tempDir });
          assert.isNull(unbornGraph.headSha);
          assert.strictEqual(unbornGraph.currentBranch, "main");
          assert.deepStrictEqual(unbornGraph.commits, []);
          assert.isFalse(unbornGraph.hasMore);

          // Amending on an unborn HEAD fails cleanly.
          const unbornAmendError = yield* service
            .commit({ cwd: tempDir, message: "Cannot amend unborn", amend: true })
            .pipe(Effect.flip);
          assert.strictEqual(unbornAmendError._tag, "GitCommandError");
          assert.strictEqual(unbornAmendError.reason, "ref_not_found");

          // Unstage on unborn HEAD must use git rm --cached cleanly.
          yield* service.unstageFiles({ cwd: tempDir, paths: ["staged.txt"] });
          const afterUnstage = yield* service.getSourceControlState({ cwd: tempDir });
          assert.deepStrictEqual(afterUnstage.staged, []);
          assert.isTrue(afterUnstage.unstaged.some((entry) => entry.path === "staged.txt"));

          // Committing with nothing staged fails cleanly.
          const nothingStagedError = yield* service
            .commit({ cwd: tempDir, message: "Empty commit" })
            .pipe(Effect.flip);
          assert.strictEqual(nothingStagedError._tag, "GitCommandError");
        }).pipe(Effect.provide(makeTestLayer(tempDir)));
      }).pipe(Effect.scoped),
    );

    it.effect(
      "reads commit graph, decorations, non-ASCII refs, commit files (root, regular, merge), and diffs",
      () =>
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const path = yield* Path.Path;
          const repoDir = yield* fs.makeTempDirectoryScoped({ prefix: "t3-sc-graph-" });

          yield* Effect.gen(function* () {
            const driver = yield* GitVcsDriver.GitVcsDriver;
            const service = yield* SourceControlService.SourceControlService;

            yield* initTestRepo(driver, repoDir);
            yield* fs.writeFileString(path.join(repoDir, "a.txt"), "line1\nline2\n");
            yield* service.stageFiles({ cwd: repoDir, all: true });
            const rootCommit = yield* service.commit({
              cwd: repoDir,
              message: "Initial root commit\n\nBody line with UTF-8 café",
            });
            yield* runGit(driver, repoDir, ["tag", "v1.0.0"]);

            const unicodeBranch = "feature/café-日本語";
            yield* runGit(driver, repoDir, ["checkout", "-b", unicodeBranch]);
            yield* fs.writeFileString(path.join(repoDir, "feature.txt"), "feat\n");
            const featCommit = yield* service.commit({
              cwd: repoDir,
              message: "Add feature file",
              stageAllIfNoneStaged: true,
            });

            yield* runGit(driver, repoDir, ["checkout", "main"]);
            yield* fs.writeFileString(path.join(repoDir, "a.txt"), "line1\nline2-edited\n");
            const mainCommit = yield* service.commit({
              cwd: repoDir,
              message: "Update a.txt on main",
              stageAllIfNoneStaged: true,
            });

            yield* runGit(driver, repoDir, [
              "merge",
              "--no-ff",
              unicodeBranch,
              "-m",
              "Merge feature",
            ]);
            const mergeSha = yield* runGit(driver, repoDir, ["rev-parse", "HEAD"]);

            const graphPage1 = yield* service.getCommitGraph({
              cwd: repoDir,
              limit: 2,
              skip: 0,
              scope: "all",
            });
            assert.strictEqual(graphPage1.headSha, mergeSha);
            assert.strictEqual(graphPage1.currentBranch, "main");
            assert.strictEqual(graphPage1.commits.length, 2);
            assert.isTrue(graphPage1.hasMore);
            assert.strictEqual(graphPage1.commits[0]!.sha, mergeSha);
            assert.strictEqual(graphPage1.commits[0]!.parents.length, 2);
            assert.isTrue(
              graphPage1.commits[0]!.refs.some(
                (ref) => ref.name === "main" && ref.kind === "local" && ref.isCurrent === true,
              ),
            );

            const graphPage2 = yield* service.getCommitGraph({
              cwd: repoDir,
              limit: 10,
              skip: 2,
              scope: "all",
            });
            assert.isFalse(graphPage2.hasMore);
            const rootEntry = graphPage2.commits.find((c) => c.sha === rootCommit.commitSha);
            assert.isDefined(rootEntry);
            assert.strictEqual(rootEntry!.body, "Body line with UTF-8 café");
            assert.isTrue(
              rootEntry!.refs.some((ref) => ref.name === "v1.0.0" && ref.kind === "tag"),
            );

            const rootFiles = yield* service.getCommitFiles({
              cwd: repoDir,
              commitSha: rootCommit.commitSha,
            });
            assert.deepStrictEqual(rootFiles.files, [
              { path: "a.txt", status: "added", insertions: 2, deletions: 0 },
            ]);

            const mainFiles = yield* service.getCommitFiles({
              cwd: repoDir,
              commitSha: mainCommit.commitSha,
            });
            assert.deepStrictEqual(mainFiles.files, [
              { path: "a.txt", status: "modified", insertions: 1, deletions: 1 },
            ]);

            // First-parent merge diff reports the branch's added file without duplicates.
            const mergeFiles = yield* service.getCommitFiles({
              cwd: repoDir,
              commitSha: mergeSha,
            });
            assert.deepStrictEqual(mergeFiles.files, [
              { path: "feature.txt", status: "added", insertions: 1, deletions: 0 },
            ]);

            const commitDiff = yield* service.getFileDiff({
              cwd: repoDir,
              path: "a.txt",
              scope: "commit",
              commitSha: mainCommit.commitSha,
            });
            assert.isFalse(commitDiff.isBinary);
            assert.isFalse(commitDiff.truncated);
            assert.include(commitDiff.patch, "+line2-edited");
            assert.include(commitDiff.patch, "-line2");

            // Full-file context: editing one line in the middle includes distant unchanged lines.
            const longLines = Array.from({ length: 20 }, (_, i) => `row-${i + 1}`);
            yield* fs.writeFileString(path.join(repoDir, "long.txt"), `${longLines.join("\n")}\n`);
            yield* service.stageFiles({ cwd: repoDir, paths: ["long.txt"] });
            yield* service.commit({ cwd: repoDir, message: "Add long file" });

            const editedLongLines = longLines.map((line, i) => (i === 9 ? "row-10-changed" : line));
            yield* fs.writeFileString(
              path.join(repoDir, "long.txt"),
              `${editedLongLines.join("\n")}\n`,
            );
            const unstagedFullDiff = yield* service.getFileDiff({
              cwd: repoDir,
              path: "long.txt",
              scope: "unstaged",
            });
            assert.include(unstagedFullDiff.patch, " row-1\n");
            assert.include(unstagedFullDiff.patch, "-row-10\n+row-10-changed\n");
            assert.include(unstagedFullDiff.patch, " row-20\n");

            yield* service.stageFiles({ cwd: repoDir, paths: ["long.txt"] });
            const stagedFullDiff = yield* service.getFileDiff({
              cwd: repoDir,
              path: "long.txt",
              scope: "staged",
            });
            assert.include(stagedFullDiff.patch, " row-1\n");
            assert.include(stagedFullDiff.patch, "-row-10\n+row-10-changed\n");
            assert.include(stagedFullDiff.patch, " row-20\n");

            const longCommit = yield* service.commit({
              cwd: repoDir,
              message: "Edit middle of long file",
            });
            const commitFullDiff = yield* service.getFileDiff({
              cwd: repoDir,
              path: "long.txt",
              scope: "commit",
              commitSha: longCommit.commitSha,
            });
            assert.include(commitFullDiff.patch, " row-1\n");
            assert.include(commitFullDiff.patch, "-row-10\n+row-10-changed\n");
            assert.include(commitFullDiff.patch, " row-20\n");

            yield* fs.writeFileString(path.join(repoDir, "notes.txt"), "alpha\nbeta\n");
            const untrackedDiff = yield* service.getFileDiff({
              cwd: repoDir,
              path: "notes.txt",
              scope: "untracked",
            });
            assert.isFalse(untrackedDiff.isBinary);
            assert.isFalse(untrackedDiff.truncated);
            assert.include(untrackedDiff.patch, "--- /dev/null");
            assert.include(untrackedDiff.patch, "+++ b/notes.txt");
            assert.include(untrackedDiff.patch, "+alpha\n+beta\n");

            yield* fs.writeFile(
              path.join(repoDir, "bin.dat"),
              new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]),
            );
            const binaryDiff = yield* service.getFileDiff({
              cwd: repoDir,
              path: "bin.dat",
              scope: "untracked",
            });
            assert.isTrue(binaryDiff.isBinary);
            assert.strictEqual(binaryDiff.patch, "");

            yield* fs.writeFileString(
              path.join(repoDir, "huge.txt"),
              `${"x".repeat(1024)}\n`.repeat(600),
            );
            const hugeDiff = yield* service.getFileDiff({
              cwd: repoDir,
              path: "huge.txt",
              scope: "untracked",
            });
            assert.isFalse(hugeDiff.isBinary);
            assert.isTrue(hugeDiff.truncated);
            assert.isAtMost(Buffer.byteLength(hugeDiff.patch, "utf8"), 512 * 1024);

            for (const badRevision of ["--exec=evil", "main..feature", "HEAD@{1}", "bad ref"]) {
              const badRev = yield* service
                .getCommitFiles({ cwd: repoDir, commitSha: badRevision })
                .pipe(Effect.flip);
              assert.strictEqual(badRev._tag, "GitCommandError");
            }

            const branchGraph = yield* service.getCommitGraph({
              cwd: repoDir,
              scope: "branch",
              ref: unicodeBranch,
            });
            assert.isTrue(branchGraph.commits.some((c) => c.sha === featCommit.commitSha));
          }).pipe(Effect.provide(makeTestLayer(repoDir)));
        }).pipe(Effect.scoped),
    );

    it.effect(
      "supports stage, unstage, discard, amend, fetch, push, literal pathspecs, and blocks path/workspace escapes",
      () =>
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const path = yield* Path.Path;
          const workspace = yield* fs.makeTempDirectoryScoped({ prefix: "t3-sc-mut-" });
          const repoDir = path.join(workspace, "repo");
          const remoteDir = path.join(workspace, "remote.git");
          const outsideFile = path.join(workspace, "outside.txt");
          yield* fs.makeDirectory(repoDir, { recursive: true });
          yield* fs.makeDirectory(remoteDir, { recursive: true });
          yield* fs.writeFileString(outsideFile, "do-not-touch\n");

          yield* Effect.gen(function* () {
            const driver = yield* GitVcsDriver.GitVcsDriver;
            const service = yield* SourceControlService.SourceControlService;

            yield* runGit(driver, remoteDir, ["init", "--bare", "-b", "main"]);
            yield* initTestRepo(driver, repoDir);
            yield* runGit(driver, repoDir, ["remote", "add", "origin", remoteDir]);
            yield* fs.writeFileString(path.join(repoDir, ".gitignore"), "secret.env\n");
            yield* fs.writeFileString(path.join(repoDir, "tracked.txt"), "v1\n");
            const first = yield* service.commit({
              cwd: repoDir,
              message: "First commit",
              stageAllIfNoneStaged: true,
              push: true,
            });
            assert.isTrue(first.pushed);

            // Amend with stageAllIfNoneStaged must NOT stage unstaged files.
            yield* fs.writeFileString(path.join(repoDir, "keep-unstaged.txt"), "stay unstaged\n");
            const amended = yield* service.commit({
              cwd: repoDir,
              message: "First commit amended",
              amend: true,
              stageAllIfNoneStaged: true,
            });
            assert.notStrictEqual(amended.commitSha, first.commitSha);
            assert.isFalse(amended.pushed);
            const afterAmendState = yield* service.getSourceControlState({ cwd: repoDir });
            assert.isTrue(
              afterAmendState.unstaged.some((entry) => entry.path === "keep-unstaged.txt"),
            );
            assert.deepStrictEqual(afterAmendState.staged, []);

            // Literal pathspec prevents glob staging.
            const globStageErr = yield* service
              .stageFiles({ cwd: repoDir, paths: ["*.txt"] })
              .pipe(Effect.flip);
            assert.strictEqual(globStageErr._tag, "GitCommandError");
            const afterGlobState = yield* service.getSourceControlState({ cwd: repoDir });
            assert.deepStrictEqual(afterGlobState.staged, []);

            // Clean up keep-unstaged.txt via discardFiles.
            yield* service.discardFiles({
              cwd: repoDir,
              files: [{ path: "keep-unstaged.txt", untracked: true }],
            });
            assert.isFalse(yield* fs.exists(path.join(repoDir, "keep-unstaged.txt")));

            const fetchResult = yield* service.fetch({ cwd: repoDir, all: true, prune: true });
            assert.deepStrictEqual(fetchResult, { ok: true });

            // Unstage all works cleanly with `--`.
            yield* fs.writeFileString(path.join(repoDir, "tracked.txt"), "dirty\n");
            yield* service.stageFiles({ cwd: repoDir, paths: ["tracked.txt"] });
            yield* service.unstageFiles({ cwd: repoDir, all: true });
            const afterUnstageAll = yield* service.getSourceControlState({ cwd: repoDir });
            assert.deepStrictEqual(afterUnstageAll.staged, []);
            assert.isTrue(afterUnstageAll.unstaged.some((entry) => entry.path === "tracked.txt"));

            // Discard tracked + untracked works, while refusing untracked: true on tracked/ignored files.
            yield* fs.writeFileString(path.join(repoDir, "temp-untracked.txt"), "bye\n");
            yield* fs.writeFileString(path.join(repoDir, "secret.env"), "TOKEN=123\n");
            const trackedAsUntrackedErr = yield* service
              .discardFiles({
                cwd: repoDir,
                files: [{ path: "tracked.txt", untracked: true }],
              })
              .pipe(Effect.flip);
            assert.strictEqual(trackedAsUntrackedErr._tag, "GitCommandError");
            assert.isTrue(yield* fs.exists(path.join(repoDir, "tracked.txt")));

            const ignoredAsUntrackedErr = yield* service
              .discardFiles({
                cwd: repoDir,
                files: [{ path: "secret.env", untracked: true }],
              })
              .pipe(Effect.flip);
            assert.strictEqual(ignoredAsUntrackedErr._tag, "GitCommandError");
            assert.isTrue(yield* fs.exists(path.join(repoDir, "secret.env")));

            yield* service.discardFiles({
              cwd: repoDir,
              files: [
                { path: "tracked.txt", untracked: false },
                { path: "temp-untracked.txt", untracked: true },
              ],
            });
            assert.strictEqual(yield* fs.readFileString(path.join(repoDir, "tracked.txt")), "v1\n");
            assert.isFalse(yield* fs.exists(path.join(repoDir, "temp-untracked.txt")));

            // Path traversal and .git bypass regressions.
            yield* fs.makeDirectory(path.join(repoDir, "sub", ".git"), { recursive: true });
            yield* fs.writeFileString(path.join(repoDir, "sub", ".git", "config"), "nested\n");

            for (const badPath of [
              "../outside.txt",
              ".git/HEAD",
              "./.git",
              "./.git/config",
              "sub/.git/config",
              ".git./HEAD",
              ".git /HEAD",
              "C:foo.txt",
            ]) {
              const discardErr = yield* service
                .discardFiles({
                  cwd: repoDir,
                  files: [{ path: badPath, untracked: true }],
                })
                .pipe(Effect.flip);
              assert.strictEqual(discardErr._tag, "GitCommandError", `discard blocked ${badPath}`);

              const diffErr = yield* service
                .getFileDiff({
                  cwd: repoDir,
                  path: badPath,
                  scope: "untracked",
                })
                .pipe(Effect.flip);
              assert.strictEqual(diffErr._tag, "GitCommandError", `diff blocked ${badPath}`);
            }
            assert.isTrue(yield* fs.exists(outsideFile));
            assert.isTrue(yield* fs.exists(path.join(repoDir, ".git", "HEAD")));
            assert.isTrue(yield* fs.exists(path.join(repoDir, "sub", ".git", "config")));

            if (symlinksSupported) {
              const escapingLink = path.join(repoDir, "escape-link.txt");
              yield* fs.symlink(outsideFile, escapingLink);
              const symlinkDiffError = yield* service
                .getFileDiff({
                  cwd: repoDir,
                  path: "escape-link.txt",
                  scope: "untracked",
                })
                .pipe(Effect.flip);
              assert.strictEqual(symlinkDiffError._tag, "GitCommandError");
              // Discarding the symlink removes the link itself and leaves outsideFile untouched.
              yield* service.discardFiles({
                cwd: repoDir,
                files: [{ path: "escape-link.txt", untracked: true }],
              });
              assert.isTrue(yield* fs.exists(outsideFile));

              // Symlink pointing into .git/config must be rejected on untracked diff.
              const gitConfigLink = path.join(repoDir, "git-config-link.txt");
              yield* fs.symlink(path.join(repoDir, ".git", "config"), gitConfigLink);
              const gitConfigLinkErr = yield* service
                .getFileDiff({
                  cwd: repoDir,
                  path: "git-config-link.txt",
                  scope: "untracked",
                })
                .pipe(Effect.flip);
              assert.strictEqual(gitConfigLinkErr._tag, "GitCommandError");
              yield* fs.remove(gitConfigLink);

              // Symlink to a directory inside the repo returns an empty diff instead of EISDIR.
              const innerDir = path.join(repoDir, "inner-dir");
              yield* fs.makeDirectory(innerDir, { recursive: true });
              const dirLink = path.join(repoDir, "dir-link");
              yield* fs.symlink(innerDir, dirLink);
              const dirLinkDiff = yield* service.getFileDiff({
                cwd: repoDir,
                path: "dir-link",
                scope: "untracked",
              });
              assert.deepStrictEqual(dirLinkDiff, {
                path: "dir-link",
                patch: "",
                isBinary: false,
                truncated: false,
              });
              yield* fs.remove(dirLink);
            }

            // SourceControlService rejects paths outside KnownWorkspaces / ServerConfig.cwd.
            const outsideDir = yield* fs.makeTempDirectoryScoped({ prefix: "t3-sc-outside-" });
            const readBoundaryError = yield* service
              .getSourceControlState({ cwd: outsideDir })
              .pipe(Effect.flip);
            assert.strictEqual(readBoundaryError._tag, "GitCommandError");

            const writeBoundaryError = yield* service
              .stageFiles({ cwd: outsideDir, all: true })
              .pipe(Effect.flip);
            assert.strictEqual(writeBoundaryError._tag, "GitCommandError");
          }).pipe(Effect.provide(makeTestLayer(workspace)));
        }).pipe(Effect.scoped),
    );

    it.effect(
      "enforces workspace boundaries for subdirectory workspaces inside an outer repo and root server cwd",
      () =>
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const path = yield* Path.Path;
          const outerRepo = yield* fs.makeTempDirectoryScoped({ prefix: "t3-sc-outer-" });
          const subWorkspace = path.join(outerRepo, "packages", "sub");
          yield* fs.makeDirectory(subWorkspace, { recursive: true });

          // Initialize outer git repo first.
          yield* Effect.gen(function* () {
            const driver = yield* GitVcsDriver.GitVcsDriver;
            yield* initTestRepo(driver, outerRepo);
            yield* fs.writeFileString(path.join(outerRepo, "root.txt"), "outer\n");
            yield* fs.writeFileString(path.join(subWorkspace, "sub.txt"), "inner\n");
          }).pipe(Effect.provide(makeTestLayer(outerRepo)));

          // When only subWorkspace is a known workspace, operations must NOT touch outerRepo.
          yield* Effect.gen(function* () {
            const service = yield* SourceControlService.SourceControlService;

            const outerReadErr = yield* service
              .getSourceControlState({ cwd: subWorkspace })
              .pipe(Effect.flip);
            assert.strictEqual(outerReadErr._tag, "GitCommandError");

            const outerWriteErr = yield* service
              .stageFiles({ cwd: subWorkspace, all: true })
              .pipe(Effect.flip);
            assert.strictEqual(outerWriteErr._tag, "GitCommandError");
          }).pipe(Effect.provide(makeTestLayer(subWorkspace)));

          // When ServerConfig.cwd is filesystem root ("/"), fallback must NOT grant access to unknown paths.
          const filesystemRoot = path.parse(outerRepo).root;
          yield* Effect.gen(function* () {
            const service = yield* SourceControlService.SourceControlService;
            const rootFallbackErr = yield* service
              .getSourceControlState({ cwd: outerRepo })
              .pipe(Effect.flip);
            assert.strictEqual(rootFallbackErr._tag, "GitCommandError");
          }).pipe(
            Effect.provide(
              makeTestLayer(outerRepo, {
                serverCwd: filesystemRoot,
                knownRoots: [],
              }),
            ),
          );
        }).pipe(Effect.scoped),
    );
  },
);

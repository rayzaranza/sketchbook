# AGENTS.md

## Project

Sketchbook is a personal creative coding environment for studying The Nature of Code and building independent experiments. Keep the infrastructure small so writing sketches remains the main activity.

The project uses Astro (static output), p5.js 2 in global mode, TypeScript, native CSS, Vite, pnpm and Biome. Development normally runs in WSL2 Ubuntu with VS Code. Use the versions and scripts declared in the repository.

## Architecture and conventions

- Sketches live under `src/sketches/` and use the `.sketch.ts` extension. Use `lab/` for free experiments and preserve the existing Nature of Code chapter structure.
- Sketch modules export lifecycle functions such as `setup()` and `draw()`. Keep canvas mounting and shared infrastructure outside individual sketches.
- Preserve automatic sketch discovery, lazy loading of sketch modules, static routes, and catalog updates when files are added or removed during development.
- Reuse `src/scripts/controls.ts`, `sketch-state.ts` and `mount-sketch.ts`. Preserve control identity, individual resets, Restart and Reset all semantics. Restore saved values during setup and persist changes only after setup succeeds.
- Keep local authoring (create, open in VS Code, delete, and save previews) in `integrations/local-authoring/`, available only on the local development server. These operations must not be available in static builds or `astro preview`.
- Share media capture logic between exports and previews where practical. Full-quality exports are browser downloads; generated gallery previews are stored under `public/previews/` and associated with sketch slugs.
- The Home must not mount or unnecessarily load p5. Keep animated previews lightweight, load them on demand, pause them offscreen and respect reduced motion.

## Implementation

- Prefer small, explicit changes, existing abstractions and native platform APIs. Avoid new dependencies, frameworks and speculative abstractions without a concrete need.
- Follow the existing TypeScript, Astro, CSS and Biome conventions. Reuse design tokens and native semantic elements; preserve keyboard access, accessible names and visible focus.
- Do not change the artistic behavior of existing sketches unless the task requires it. Do not rewrite user experiments, regenerate their previews or remove their assets as incidental cleanup.
- Keep filesystem operations narrowly scoped. Validate request origin, host, method, payload and authorized paths; prevent traversal, symlink escapes, unintended overwrites and destructive races. Never expose generic file or command execution endpoints. Require explicit confirmation for destructive actions in the UI.
- Release capture resources and handle failures without destroying existing previews or persisted parameters.

## Validation

Use the existing project commands:

```sh
pnpm dev
pnpm check
pnpm lint
pnpm test
pnpm build
pnpm preview
```

Run the relevant checks after changes. Use `node:test` for small regression tests and browser tests when available for DOM, p5, HMR, media and authoring behavior. Test destructive operations only against isolated temporary fixtures. Verify both development and production for changes that affect their boundary.

Report what was actually tested, failures, limitations and any remaining manual checks. Remove only temporary files and processes created for the task.

## Git and scope

- Inspect `git status` and the existing diff before editing. Preserve unrelated tracked and untracked work, including user sketches and generated previews.
- Stage files deliberately. Do not use broad staging or destructive Git commands to clean the workspace.
- Use concise Conventional Commit messages. Commit, push or open a pull request only when explicitly authorized. Never merge or deploy without separate authorization.
- Do not modify global configuration, credentials or other projects. Respect the current sandbox and permission settings.
- Keep the README accurate when commands, workflows or behavior change. Keep task-specific plans and temporary implementation notes out of this file.

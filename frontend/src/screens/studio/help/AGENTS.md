# AGENTS.md: Help and the tour

`frontend/AGENTS.md` holds the rules for the whole app; this file adds the rules for this part.

- Help (`src/screens/studio/help/`): a tour that starts by itself on a first visit
  (remembered in the browser as `studio.tour-seen`) and a Help dialog. The Help button
  is a menu (the owner, 2026-11-13): "Take the tour", "Ask the Agent" (opens the Agent
  with the cursor in the message box) and "Help topics" (the dialog). Both read their
  words from `help/steps.ts`; never write the same text twice. What a word means (the
  dialog's Words list) is `src/data/help-words.json`, the Agent's file, held equal by a
  test: the Agent answers "what is a section" with the same meaning. Change both copies. An area is found by its
  `data-tour` name; a step that needs a panel open says so with `needs`. A feature that lands gets a step there and a `data-tour` name on
  its area; a step covers only what works. `help.test.tsx` fails when a step's area
  is gone, so run it after moving things. Tests run with the tour seen
  (`src/test/setup.ts`); README screenshots are taken with `studio.tour-seen` set.

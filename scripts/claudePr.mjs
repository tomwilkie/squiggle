#!/usr/bin/env node
/**
 * What the pull request carrying a branch `@claude` pushed should say.
 *
 * `claude-code-action` cannot open one itself: nothing in the tool set it runs
 * with reaches the pull request API, so it pushes the branch and leaves a
 * "Create PR" link in its comment for somebody to click. CLAUDE.md asks for
 * the pull request as part of finishing the work rather than as a separate
 * decision, so `.github/workflows/claude.yml` opens it, and this turns the
 * branch's head commit into the title and body it opens with.
 *
 * The commit message is the source, rather than anything scraped back out of
 * Claude's comment: a commit here already says what changed and why and names
 * the checks that were run, which is what the body wants, and it is the one
 * description that cannot drift from the branch it describes.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** GitHub rejects a longer pull request title outright. */
const TITLE_LIMIT = 256;

/**
 * The trailers a commit here ends on, which say nothing in a pull request body.
 *
 * Named rather than matched as "a word, a colon, a space": the commits this
 * reads end on lines like `Ran: lint, format:check, typecheck, test`, and a
 * general rule swallows the one part of the message a reviewer most wants.
 */
const TRAILER = /^(?:co-authored-by|signed-off-by|claude-session):\s/i;

/**
 * The issue a branch was opened for, when its name says so.
 *
 * The action names a branch it opens from an issue `claude/issue-13-<stamp>`.
 * One opened from a pull request comment is named for the pull request
 * instead, and then there is no issue to close — hence the null rather than a
 * guess.
 *
 * @param {string} branch
 * @returns {number | null}
 */
export function issueNumber(branch) {
  const match = /(?:^|\/)issue-(\d+)-/.exec(branch);
  return match ? Number(match[1]) : null;
}

/**
 * @param {string} message the whole commit message
 * @returns {string}
 */
export function prTitle(message) {
  const subject = message.trim().split('\n')[0].trim();
  if (!subject) throw new Error('the branch head has no commit subject to take a title from');
  return subject.length > TITLE_LIMIT ? `${subject.slice(0, TITLE_LIMIT - 1)}…` : subject;
}

/**
 * @param {object} args
 * @param {string} args.message the whole commit message
 * @param {string} args.branch
 * @param {string} [args.runUrl] the job that produced the branch
 * @returns {string}
 */
export function prBody({ message, branch, runUrl }) {
  const lines = message.trim().split('\n').slice(1);
  while (lines.length && (!lines.at(-1).trim() || TRAILER.test(lines.at(-1)))) lines.pop();

  const issue = issueNumber(branch);
  const footer = ['Opened for the branch `' + branch + '` that @claude pushed'];
  if (runUrl) footer.push(` — [job run](${runUrl})`);

  return [
    lines.join('\n').trim() || `See \`${branch}\`.`,
    issue ? `Closes #${issue}.` : null,
    '---',
    `${footer.join('')}. 🤖 Generated with [Claude Code](https://claude.com/claude-code)`,
  ]
    .filter((part) => part !== null)
    .join('\n\n');
}

/**
 * The two as a step's outputs, which is how the workflow gets them to `gh`
 * without interpolating a commit message into a shell command.
 *
 * @param {object} args
 * @param {string} args.title
 * @param {string} args.body
 * @param {string} [args.delimiter]
 * @returns {string}
 */
export function outputLines({ title, body, delimiter = `BODY_${randomUUID()}` }) {
  if (title.includes('\n')) throw new Error('a pull request title cannot span lines');
  if (body.split('\n').includes(delimiter)) {
    throw new Error('the body contains the line meant to terminate it');
  }
  return `title=${title}\nbody<<${delimiter}\n${body}\n${delimiter}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const branch = process.env.BRANCH;
  if (!branch) throw new Error('BRANCH is not set');
  const message = readFileSync(0, 'utf8');
  process.stdout.write(
    outputLines({
      title: prTitle(message),
      body: prBody({ message, branch, runUrl: process.env.RUN_URL }),
    }),
  );
}

import { describe, expect, it } from 'vitest';
import { issueNumber, outputLines, prBody, prTitle } from './claudePr.mjs';

const BRANCH = 'claude/issue-13-20260916-0902';

/** A commit as this repository writes them, trailers and all. */
const MESSAGE = [
  "Count a word's tile-start once, not once per route (#13)",
  '',
  'The counts summed to more than the words left to find.',
  '',
  'Ran: lint, format:check, typecheck, test (163 passed), build.',
  '',
  'Co-authored-by: Tom Wilkie <444037+tomwilkie@users.noreply.github.com>',
  'Claude-Session: https://claude.ai/code/session_01',
].join('\n');

describe('the issue a branch belongs to', () => {
  it('reads the number the action put in the branch name', () => {
    expect(issueNumber(BRANCH)).toBe(13);
    expect(issueNumber('claude/issue-7-20260101-0000')).toBe(7);
  });

  it('says nothing rather than guessing when the name carries no issue', () => {
    expect(issueNumber('claude/pr-20-20260916-0902')).toBeNull();
    expect(issueNumber('main')).toBeNull();
    // A branch merely mentioning an issue is not one opened for it.
    expect(issueNumber('fix-issue-13')).toBeNull();
  });
});

describe('the title', () => {
  it('is the commit subject', () => {
    expect(prTitle(MESSAGE)).toBe("Count a word's tile-start once, not once per route (#13)");
  });

  it('fits in what GitHub will accept', () => {
    const title = prTitle('x'.repeat(400));
    expect(title.length).toBeLessThanOrEqual(256);
    expect(title.endsWith('…')).toBe(true);
  });

  it('says so rather than opening something untitled', () => {
    expect(() => prTitle('   \n\n  ')).toThrow(/no commit subject/);
  });
});

describe('the body', () => {
  it('is what the commit said, without repeating the subject', () => {
    const body = prBody({ message: MESSAGE, branch: BRANCH });
    expect(body).toContain('The counts summed to more than the words left to find.');
    expect(body).not.toContain('tile-start once, not once per route');
  });

  /* The checks a commit names are the thing a reviewer looks for first, and
     "Ran:" reads exactly like a git trailer — this is why the trailers are
     named rather than matched by shape. */
  it('keeps the line naming the checks that were run', () => {
    expect(prBody({ message: MESSAGE, branch: BRANCH })).toContain(
      'Ran: lint, format:check, typecheck, test (163 passed), build.',
    );
  });

  it('drops the trailers git puts at the end', () => {
    const body = prBody({ message: MESSAGE, branch: BRANCH });
    expect(body).not.toContain('Co-authored-by');
    expect(body).not.toContain('Claude-Session');
  });

  it('closes the issue the branch was opened for', () => {
    expect(prBody({ message: MESSAGE, branch: BRANCH })).toContain('Closes #13.');
  });

  it('closes nothing when the branch names no issue', () => {
    expect(prBody({ message: MESSAGE, branch: 'claude/pr-20-1' })).not.toContain('Closes');
  });

  it('still says something when the commit was a subject alone', () => {
    const body = prBody({ message: 'Just the one line', branch: BRANCH });
    expect(body).toContain(`See \`${BRANCH}\``);
    expect(body).toContain('Closes #13.');
  });

  it('links the job when it is given one', () => {
    expect(prBody({ message: MESSAGE, branch: BRANCH, runUrl: 'https://runs/1' })).toContain(
      '[job run](https://runs/1)',
    );
    expect(prBody({ message: MESSAGE, branch: BRANCH })).not.toContain('job run');
  });
});

describe('handing the two to the workflow', () => {
  it('writes them as a step output, body last so it can span lines', () => {
    expect(outputLines({ title: 'A title', body: 'one\ntwo', delimiter: 'END' })).toBe(
      'title=A title\nbody<<END\none\ntwo\nEND\n',
    );
  });

  /* A body that contains its own terminator would end the value early and
     leave the rest parsed as further outputs — which is how a commit message
     would get to set a step output of its own choosing. */
  it('refuses a body that would close itself off early', () => {
    expect(() => outputLines({ title: 'A', body: 'x\nEND\ny', delimiter: 'END' })).toThrow(
      /terminate/,
    );
  });

  it('refuses a title that would spill into the next output', () => {
    expect(() => outputLines({ title: 'A\nB', body: '', delimiter: 'END' })).toThrow(/span lines/);
  });

  it('picks a delimiter no commit message will contain', () => {
    const lines = outputLines({ title: 'A', body: 'b' }).split('\n');
    expect(lines[1]).toMatch(/^body<<BODY_[0-9a-f-]{36}$/);
  });
});

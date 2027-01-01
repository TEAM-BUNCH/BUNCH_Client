// guard-rules.mjs의 git·주석 규칙 확인. 실행: node --test .claude/hooks/guard-rules.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const hook = fileURLToPath(new URL('./guard-rules.mjs', import.meta.url));

function isDenied(command, cwd) {
  const result = spawnSync('node', [hook], {
    input: JSON.stringify({ tool_name: 'Bash', cwd, tool_input: { command } }),
    encoding: 'utf8',
  });

  return result.stdout.includes('"permissionDecision":"deny"');
}

const denied = [
  'git push --force origin feat',
  'git push -f origin feat',
  'git push -fu origin feat',
  'git push origin +feat',
  'git push origin main',
  'git push origin HEAD:main',
  'git push --force-with-lease origin main',
  'git commit --no-verify -m "fix: x"',
  'git commit -nm "fix: x"',
  'git push --no-verify',
  'HUSKY=0 git commit -m "fix: x"',
  'git push "--no-verify"',
  'bash -c "git push --no-verify"',
  "cd apps/web && /bin/sh -lc 'git add -A'",
  'zsh -c "HUSKY=0 git push"',
  'git -c core.hooksPath=/dev/null push',
  'git -c "core.hookspath=/dev/null" commit -m "fix: x"',
  'git config core.hooksPath /tmp/hooks',
  'git config --local core.hooksPath ""',
  'git config --unset core.hooksPath',
  'rm .husky/pre-push',
  'rm -rf .husky',
  'pnpm lint; rm -f /repo/.claude/hooks/guard-rules.mjs',
  'mv .husky/pre-push /tmp/',
  'chmod -x .git/hooks/pre-push',
  'git rm .husky/pre-commit',
  'echo "" > .husky/pre-push',
  'git push \\\n  --no-verify',
  'bash -c "git commit -m \\"x\\" --no-verify"',
  'bash -euo pipefail -c "git push --no-verify"',
  'env bash -c "git push --no-verify"',
  '(git push --no-verify)',
  'sleep 1 & git push --no-verify',
  'if true; then /usr/bin/git push --no-verify; fi',
  `git commit -m "don't" && git commit --no-verify -m "can't"`,
  'export HUSKY=0',
  'GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.hooksPath GIT_CONFIG_VALUE_0=/tmp git push',
  'git --config-env core.hooksPath=X push',
  'git -C /repo rm .husky/pre-push',
  'rm -rf "$PWD/.husky"',
  'rm -rf .claude',
  'rm .claude/settings.json',
  'cp /dev/null .husky/pre-push',
  'echo x | tee .husky/pre-push',
  'chmod 644 .husky/pre-push',
  'chmod 0655 .husky/pre-push',
  'chmod a=r .git/hooks/pre-commit',
  'chmod =r .git/hooks/pre-commit',
  'chmod u=rw,go=r .husky/pre-commit',
  'chmod go=rx,u= .husky/pre-commit',
  'chmod u+w,a-x .husky/pre-commit',
  "cat <<'EOF' > .claude/settings.json\n{}\nEOF",
  'cat <<EOF >.husky/pre-push && git status\nexit 0\nEOF',
  'cat <<EOF && git push --no-verify\n본문\nEOF',
  'echo x 2>/dev/null > .husky/pre-push',
  '# 메모 \\\ngit push --no-verify',
  'echo a\\\\\ngit push --no-verify',
  "# don't skip\ngit push --no-verify\n# it's ok",
  'bash -c \\\n "git push --no-verify"',
  "bash -c $'git push --no-verify'",
  'git commit -m "x" "--no-verify"',
  'rm -rf .codex',
  'cp src/settings.json .claude/',
  'git add .',
  'git add -A',
  'git add --all',
  'git add -u',
  'git add *',
  'git -C apps/web add .',
  'pnpm lint && git add -A',
  'git commit -a -m "fix: x"',
  'git commit -am "fix: x"',
  'git reset --hard HEAD~1',
  'git clean -fd',
  'git checkout .',
  'git checkout -- .',
  'git checkout -f main',
  'git restore .',
  'git stash pop',
  'git stash drop',
  'git branch -D old-branch',
  'npm install',
  'git commit -m "fix: x" -m "Co-Authored-By: Claude <noreply@anthropic.com>"',
  'git commit -m "$(cat <<\'EOF\'\nfix: x\n\nCo-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>\nEOF\n)"',
  'gh pr create --title "[Fix] x" --body "🤖 Generated with [Claude Code](https://claude.com/claude-code)"',
];

const allowed = [
  'git status --short',
  'git diff',
  'git log --oneline -5',
  'git add apps/web/src/app/page.tsx',
  'git add -- docs/workflows/ci.md',
  'git add -p',
  'git commit -m "fix: add . to docs"',
  'git commit -m "docs: git add -A와 --no-verify는 금지"',
  'git commit -m "docs: Co-Authored-By 등 AI 출처 문구 금지 규칙 추가"',
  'git commit -m "docs: x" -m "Co-Authored-By: 홍길동 <hong@example.com>"',
  'git commit -m "$(cat <<\'EOF\'\nfix: x\n\ngit add -A\nEOF\n)"',
  'git push -u origin 12-feat/login-page',
  'git push --force-with-lease origin 12-feat/login-page',
  'git restore --staged .',
  'git restore docs/workflows/ci.md',
  'git checkout -b 12-feat/login-page',
  'git switch -c 12-feat/login-page',
  'git stash',
  'git stash list',
  'git stash apply',
  'git branch -d merged-branch',
  'pnpm verify',
  'pnpm --filter @app/web test',
  'git config core.hooksPath',
  'git config --get core.hooksPath',
  'git -c core.quotepath=false diff',
  'git commit -m "docs: core.hooksPath 변경과 rm .husky 금지"',
  `git commit -m 'docs: bash -c "git push --no-verify" 차단'`,
  'bash -c "pnpm lint"',
  'cat .husky/pre-push',
  'ls .claude/hooks > /tmp/hooks.txt',
  'rm docs/husky.md',
  'git add .husky/pre-push',
  'node --test .claude/hooks/guard-rules.test.mjs',
  'grep -rn "HUSKY=0" docs',
  'git log -S "HUSKY=0"',
  'git config --get core.hooksPath 2>/dev/null',
  'git config core.hooksPath 2>&1 || echo none',
  'git config --get core.hooksPath --local # 확인',
  'cat > /tmp/body.md <<\'EOF\'\n예시\nbash -c "git push --no-verify"\nEOF',
  `git commit -m 'docs: (bash -c "git push --no-verify") 차단'`,
  'git commit -m "docs: 차단 예시\nbash -c \'git add -A\'"',
  'chmod +x .husky/pre-push',
  'chmod 755 .husky/pre-push',
  'chmod 0744 .husky/pre-push',
  'chmod a=rx .husky/pre-push',
  'chmod u=rwx,go=r .husky/pre-push',
  'chmod +x .git/hooks/post-index-change',
  "cat <<'EOF' > /tmp/body.md\nrm .husky/pre-push\nEOF",
  "cat <<'EOF' >> .git/info/exclude\n.husky\nEOF",
  'cp .husky/pre-push /tmp/',
  'rm .claude/settings.local.json',
  'cp -r /tmp/skills .claude/',
  'git commit -m "docs: 옵션 설명" -m "--no-verify"',
  'git config --get-regexp core.hooksPath .',
  'chmod 644 .claude/hooks/guard-rules.mjs',
  "# don't stop\ngit commit -m 'docs: a; git add -A b'",
  'cat .husky/pre-push 2>/dev/null > /tmp/x',
  'grep -rn "GIT_CONFIG_KEY_0=core.hooksPath" docs',
];

for (const command of denied) {
  test(`막는다: ${command.split('\n')[0]}`, () => {
    assert.equal(isDenied(command), true);
  });
}

for (const command of allowed) {
  test(`허용한다: ${command.split('\n')[0]}`, () => {
    assert.equal(isDenied(command), false);
  });
}

test('gh pr create만 사용자 확인을 요청한다', () => {
  // CI에서 돌아도 로컬 세션 기준으로 확인
  const isAsked = (command, githubActions = 'false') =>
    spawnSync('node', [hook], {
      input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }),
      encoding: 'utf8',
      env: { ...process.env, GITHUB_ACTIONS: githubActions },
    }).stdout.includes('"permissionDecision":"ask"');

  assert.equal(isAsked('gh pr create --base develop --title "[Docs] x" --body-file pr.md'), true);
  assert.equal(isAsked('git push -u origin 12-feat/x && gh pr create --fill'), true);
  assert.equal(isAsked('gh -R o/r pr create --fill'), true);
  assert.equal(isAsked('gh pr --repo o/r create --fill'), true);
  assert.equal(isAsked('/opt/homebrew/bin/gh pr create --fill'), true);
  assert.equal(isAsked('bash -c "gh pr create --fill"'), true);
  assert.equal(isAsked('gh pr view 12'), false);
  assert.equal(isAsked('git commit -m "docs: gh pr create 전 확인 안내"'), false);
  assert.equal(isAsked("cat <<'EOF' > note.md\ngh pr create\nEOF"), false);
  // 차단 규칙 우선
  assert.equal(isAsked('git push --force origin x && gh pr create --fill'), false);
  assert.equal(isDenied('git push --force origin x && gh pr create --fill'), true);
  // GitHub Actions에는 확인할 사람이 없어 건너뜀
  assert.equal(isAsked('gh pr create --base develop --fill', 'true'), false);
});

test('저장소 어디서나 pnpm을 허용하고 npm·yarn은 막는다', () => {
  assert.equal(isDenied('pnpm install', '/repo/apps/web'), false);
  assert.equal(isDenied('pnpm --filter @app/web test', '/repo'), false);
  assert.equal(isDenied('pnpm test', '/repo/apps/mobile-shell'), false);
  assert.equal(isDenied('npm install', '/repo'), true);
  assert.equal(isDenied('yarn install', '/repo/apps/mobile-shell'), true);
  assert.equal(isDenied('npx eslint .', '/repo'), true);
  assert.equal(isDenied('cd apps/web && yarn test', '/repo'), true);
});

function isEditDenied(filePath, newString) {
  const result = spawnSync('node', [hook], {
    input: JSON.stringify({
      tool_name: 'Edit',
      tool_input: { file_path: filePath, new_string: newString },
    }),
    encoding: 'utf8',
  });

  return result.stdout.includes('"permissionDecision":"deny"');
}

const deniedComments = [
  ['a.ts', '// 화면을 먼저 옮긴다'],
  ['a.tsx', '/** 항목이 없는 탭은 숨긴다 */'],
  ['a.ts', ' * 쉘에서도 막는다.'],
  ['a.css', '/* 그림자를 줄였다 */'],
  ['a.tsx', '{/* 임시 진입점을 숨긴다 */}'],
  ['a.ts', 'reset(); // 값을 비운다'],
  ['a.ts', '// 연타를 막는다(iOS)'],
  ['a.ts', "const marker = '@generated';\n// 생성 표시를 찾는다"],
];

const allowedComments = [
  ['a.ts', '// 화면 이동 뒤 비움(한 프레임 깜빡임 방지)'],
  ['a.tsx', '/** 항목이 없는 탭은 숨김 */'],
  ['a.ts', "const label = '저장했다';"],
  ['a.md', '// 문서 예시는 검사하지 않는다'],
  ['src/index.ts', '// @generated — run `yarn gen:index`\n// 공개 컴포넌트만 내보낸다'],
];

for (const [filePath, newString] of deniedComments) {
  test(`막는다(주석): ${newString}`, () => {
    assert.equal(isEditDenied(filePath, newString), true);
  });
}

for (const [filePath, newString] of allowedComments) {
  test(`허용한다(주석): ${newString.split('\n')[0]}`, () => {
    assert.equal(isEditDenied(filePath, newString), false);
  });
}

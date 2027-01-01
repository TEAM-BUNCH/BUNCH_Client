import { readFileSync } from 'node:fs';

let payload;

try {
  payload = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  process.exit(0);
}

const toolName = payload.tool_name ?? '';
const toolInput = payload.tool_input ?? {};
const filePath = toolInput.file_path ?? '';
const content = toolInput.new_string ?? toolInput.content ?? toolInput.command ?? '';
const isCodeFile = /\.(ts|tsx|js|jsx)$/.test(filePath);
const isTestFile = /\.(test|spec)\.(ts|tsx|js|jsx)$/.test(filePath);
const isGeneratedFile = /(^|\/)generated\//.test(filePath);

function deny(reason) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: reason,
      },
    }),
  );
  process.exit(0);
}

if (isCodeFile && !isTestFile && content.includes('console.log')) {
  deny('디버그 로그를 제거하고 구조화된 오류 처리를 사용하세요.');
}

if (isCodeFile && !isGeneratedFile && /:\s*any([^A-Za-z]|$)|<any>|as any/.test(content)) {
  deny('명시적 any 대신 구체적인 타입 또는 unknown을 사용하세요.');
}

// docs/conventions/coding.md의 주석 명사형 끝맺음 조기 경고(생성기 출력 제외, 최종 검사는 oxlint bunch/comment-noun-ending)
// 줄 앞·JSX·코드 뒤 주석에서 한글 뒤 `다`로 끝나는 줄(괄호 덧붙임 포함) 차단. `바다` 같은 명사 오탐은 감수
const isCommentCheckableFile = /\.(ts|tsx|js|jsx|css)$/.test(filePath);
const sentenceFormComment =
  /(^\s*(\/\*+|\*|\{\/\*)|(^|\s)\/\/).*[가-힣]다\s*(\([^)]*\))?\.?\s*(\*\/\}?)?\s*$/;
const isGeneratedContent = /^\s*\/\/\s*@generated/m.test(content);

if (isCommentCheckableFile && !isGeneratedFile && !isGeneratedContent) {
  const offendingLine = content.split('\n').find((line) => sentenceFormComment.test(line));
  if (offendingLine) {
    deny(
      `주석은 명사형으로 끝내세요(예: ~처리, ~방지, ~적용, docs/conventions/coding.md). 문장형으로 끝난 줄: "${offendingLine.trim()}"`,
    );
  }
}

// 저장소 전체(웹·패키지·모바일 쉘)가 pnpm 하나를 씀(docs/decisions 참고). 다른 패키지 매니저 명령은 lockfile을 어긋나게 해 막음
if (toolName === 'Bash' && /(^|[\s;&|(])(npm|npx|yarn)\s/.test(content)) {
  deny(
    '이 프로젝트는 pnpm만 사용합니다. npm, npx, yarn 대신 pnpm을 사용하세요(`pnpm --filter <패키지> <스크립트>`, `pnpm exec`, `pnpm dlx`).',
  );
}

// ── git 위험 명령 ────────────────────────────────────────────────────────────
// 요청 범위 밖 변경의 커밋 혼입, 이력 덮어쓰기, 커밋·푸시 hook 우회 방지.
// 사람이 터미널에서 직접 실행하는 건 허용. 막힌 이유는 agent에게 전달하고 agent가 사용자 확인.
// 따옴표 안 문자열(커밋 메시지 등)과 heredoc 본문은 명령이 아니므로 걷어낸 뒤 명령 단위로 검사.
// ponytail: 셸 문법 전체를 읽지 않아 변수·eval·`$(…)`·스크립트 파일로 감싼 명령은 검사 불가. 방어의 한 겹이고 최종 관문은 CI.
const HEREDOC = /<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n[ \t]*\2(?=\n|$)/g;
const SHELL_C = /(?:^|[\s/(;&|])(?:ba|z|da|k)?sh\s(?:[^;&|\n]*\s)?-\w*c\s+$/;

// 첫 값은 따옴표를 걷어낸 명령, 나머지는 `bash -c "git push --no-verify"`처럼 셸에 통째로 넘긴 안쪽 명령
function shellScripts(command) {
  const inner = [];
  // 주석·이스케이프·따옴표를 왼쪽부터 한 번에 읽어야 주석 속 아포스트로피나 `\\` 뒤 줄바꿈에 어긋나지 않음
  const text = command
    // 선언 줄의 나머지(`> 파일`, `&& 명령`)는 실행되므로 남김
    .replace(HEREDOC, '$3')
    .replace(
      /(?<=^|\s)#[^\n]*|\\[\s\S]|\$?'([^']*)'|\$?"((?:\\[\s\S]|[^"\\])*)"/g,
      (match, single, double, offset, source) => {
        if (match[0] === '#') return '';
        if (match === '\\\n') return ' ';
        const value = single ?? double?.replace(/\\(["\\$`])/g, '$1');
        if (value === undefined) return match;
        const before = source.slice(Math.max(0, offset - 200), offset).replace(/\\\n/g, ' ');
        if (SHELL_C.test(before)) {
          inner.push(value);
          return '""';
        }
        // 커밋 메시지 값은 `--no-verify` 같은 글자여도 옵션이 아님
        if (/\s(?:-[a-z]*m|--message)[\s=]*$/.test(before)) return '""';
        // 공백·특수문자 없는 따옴표("--no-verify")는 셸에서 따옴표가 없는 것과 같아 값만 남김. 검색어 "HUSKY=0"은 제외
        return /^(?!HUSKY=|GIT_CONFIG_)[\w./:=@+,$-]+$/.test(value) ? value : '""';
      },
    );

  return [text, ...inner.flatMap(shellScripts)];
}

const commandSegments = (command) =>
  shellScripts(command).flatMap((script) =>
    script.split(/&&|\|\||(?<!>)\||[;\n]|(?<![<>&])&(?![>&])/),
  );

// 명령 앞의 환경 변수·괄호·`env` 같은 접두어와 리다이렉션을 뺀 단어 목록
function commandWords(segment) {
  const words = segment
    .replace(/(?:\d+|&)?[<>]+[&|]?\s*[^\s<>]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  while (
    words.length > 0 &&
    /^(?:[({!]+|\w+=.*|env|command|exec|nohup|sudo|time|if|then|else|do)$/.test(words[0])
  ) {
    words.shift();
  }
  if (words.length === 0) return words;

  words[0] = words[0].replace(/^[({!]+/, '').replace(/^.*\//, '');
  words.push(words.pop().replace(/[)}]+$/, ''));
  return words;
}

function gitCommands(command) {
  const commands = [];

  for (const segment of commandSegments(command)) {
    const words = commandWords(segment);
    if (words[0] !== 'git') continue;

    let index = 1;

    while (index < words.length && words[index].startsWith('-')) {
      index += ['-C', '-c', '--git-dir', '--work-tree', '--config-env'].includes(words[index])
        ? 2
        : 1;
    }

    if (index < words.length) {
      commands.push({
        sub: words[index],
        args: words.slice(index + 1),
        options: words.slice(1, index),
      });
    }
  }

  return commands;
}

// git hook·agent hook 파일과 hook 등록 설정. 폴더째 지정한 경우 포함
const HOOK_PATH =
  /(?:^|[\s/>])(?:\.husky|\.claude\/hooks|\.git\/hooks)(?=[/*\s]|$)|(?:^|[\s/>])(?:\.claude\/?|\.codex\/?|\.claude\/settings\.json|\.codex\/hooks\.json)(?=\s|$)/;

// 소유자 실행 권한이 빠지는 chmod 모드(`-x`, `a=r`, 644). `=X`와 `=g` 같은 복사는 권한이 남을 수 있어 제외
const REMOVES_EXECUTE =
  /^[0-7]?[0246][0-7]{2}$|(?:^|,)(?:[ugoa]*-\w*x|(?:[go]*[ua][ugoa]*)?=(?![^,]*[xXugo]))/;

function disablesHookFile(segment) {
  if (!HOOK_PATH.test(segment)) return false;
  // `>` 덮어쓰기(`>>` 덧붙이기 제외)
  const overwritten = [...segment.matchAll(/(?<!>)>\|?\s*([^\s<>&]+)/g)];
  if (overwritten.some(([, file]) => HOOK_PATH.test(file))) return true;

  const words = commandWords(segment);
  const args = words.slice(1);
  const target = (arg) => HOOK_PATH.test(arg);

  if (['rm', 'mv', 'unlink', 'truncate', 'tee'].includes(words[0])) return args.some(target);
  if (words[0] === 'cp') {
    const destination = args.at(-1) ?? '';
    // `cp -r skills .claude/`는 폴더 안에 더하는 것이라 hook·설정을 덮을 때만 해당
    return /\.(?:claude|codex)\/?$/.test(destination)
      ? args
          .slice(0, -1)
          .some((arg) => /(?:^|\/)(?:settings\.json|hooks(?:\.json)?|\.|\*)\/?$/.test(arg))
      : target(destination);
  }
  // git hook에서 실행 권한을 빼는 경우만. `+x`·755는 켜는 명령이고 agent hook은 node로 실행해 권한과 무관
  return (
    words[0] === 'chmod' &&
    args.some((arg) => /\.husky|\.git\/hooks/.test(arg)) &&
    args.some((arg) => REMOVES_EXECUTE.test(arg))
  );
}

// `-am`, `-fu`처럼 묶인 짧은 옵션 안의 문자 확인.
const hasShort = (args, letter) =>
  args.some((arg) => /^-[A-Za-z]+$/.test(arg) && arg.includes(letter));
const isMainRef = (arg) => /^\+?(?:[^:\s]+:)?(?:refs\/heads\/)?(?:main|master)$/.test(arg);

if (toolName === 'Bash') {
  const command = toolInput.command ?? '';

  const segments = commandSegments(command);

  if (
    segments.some((segment) =>
      /(^|\s|\()(HUSKY=0([\s)]|$)|GIT_CONFIG_KEY_\d+=core\.hookspath)/i.test(segment),
    )
  ) {
    deny('환경 변수로 git hook을 끄지 않습니다. hook이 실패하면 원인을 고치세요.');
  }

  // hook 파일이 사라지면 커밋·푸시 검사가 조용히 꺼짐. 편집 도구로 고치는 것은 PR에서 코드 오너가 확인하므로 허용
  if (
    segments.some(disablesHookFile) ||
    gitCommands(command).some(
      ({ sub, args }) => ['rm', 'mv'].includes(sub) && args.some((arg) => HOOK_PATH.test(arg)),
    )
  ) {
    deny(
      'git hook과 agent hook 파일을 명령으로 지우거나 옮기거나 덮어쓰지 않습니다. 커밋·푸시 검사가 꺼집니다. 고쳐야 하면 편집 도구로 필요한 줄만 바꾸세요.',
    );
  }

  // heredoc 본문까지 보려고 걷어내기 전 원문 검사.
  const writesMessage = /\bgit\s+(?:-\S+\s+)*commit\b|\bgh\s+pr\s+(?:create|edit)\b/.test(command);
  const aiAttribution =
    /co-authored-by:[^\n]*(?:claude|anthropic|copilot|codex|openai|chatgpt)|generated (?:with|by)[^\n]*(?:claude|codex|copilot|chatgpt)/i;

  if (writesMessage && aiAttribution.test(command)) {
    deny(
      '커밋 메시지와 PR 본문에 Co-Authored-By, Generated with 같은 AI 출처 문구를 넣지 않습니다(docs/conventions/commit.md).',
    );
  }

  for (const { sub, args, options } of gitCommands(command)) {
    const has = (...flags) => flags.some((flag) => args.includes(flag));
    const hooksPathIndex = args.findIndex((arg) => /^core\.hookspath$/i.test(arg));
    const readsConfig = ['get', '--get', '--get-all', '--get-regexp'].some((flag) =>
      args.slice(0, hooksPathIndex).includes(flag),
    );

    if (
      options.some((option) => /^(?:--config-env=)?core\.hookspath(?:=|$)/i.test(option)) ||
      (sub === 'config' &&
        hooksPathIndex > -1 &&
        !readsConfig &&
        // 값 없이 부르는 `git config core.hooksPath`는 읽기라 허용
        (args.slice(hooksPathIndex + 1).some((arg) => !arg.startsWith('-')) ||
          has('--unset', '--unset-all', 'unset')))
    ) {
      deny('core.hooksPath를 바꿔 git hook을 건너뛰지 않습니다. hook이 실패하면 원인을 고치세요.');
    }

    if (
      (sub === 'commit' || sub === 'push') &&
      (has('--no-verify') || (sub === 'commit' && hasShort(args, 'n')))
    ) {
      deny('--no-verify로 husky hook을 건너뛰지 않습니다. hook이 실패하면 원인을 고치세요.');
    }

    if (sub === 'push') {
      const forced =
        has('--force') || hasShort(args, 'f') || args.some((arg) => /^\+[^+]/.test(arg));

      if (forced && !args.some((arg) => arg.startsWith('--force-with-lease'))) {
        deny(
          '강제 푸시는 --force-with-lease로만 합니다. --force는 그사이 다른 사람이 올린 커밋을 말없이 지웁니다.',
        );
      }

      if (args.filter((arg) => !arg.startsWith('-')).some(isMainRef)) {
        deny(
          'main·master에는 직접 push하지 않습니다. 작업 브랜치에서 PR을 여세요(docs/conventions/git.md).',
        );
      }
    }

    if (
      sub === 'add' &&
      (args.some((arg) => ['.', './', '*', ':/', '--all', '--update'].includes(arg)) ||
        hasShort(args, 'A') ||
        hasShort(args, 'u'))
    ) {
      deny(
        'git add는 폴더·전체 단위(., -A, -u)로 하지 않습니다. 내가 바꾼 파일 경로를 하나씩 적어 add하세요. 요청 범위 밖 변경이 섞이지 않게 합니다.',
      );
    }

    if (sub === 'commit' && (has('--all') || hasShort(args, 'a'))) {
      deny(
        'git commit -a는 금지입니다. 추적 중인 수정 파일이 전부 담겨 요청 범위 밖 변경이 섞입니다. 파일 경로를 적어 git add한 뒤 -a 없이 커밋하세요.',
      );
    }

    if (
      (sub === 'reset' && has('--hard')) ||
      (sub === 'clean' && (has('--force') || hasShort(args, 'f'))) ||
      ((sub === 'checkout' || sub === 'switch') &&
        (has('--force', '--discard-changes') || hasShort(args, 'f'))) ||
      (sub === 'checkout' && args.includes('.')) ||
      (sub === 'restore' && args.includes('.') && !has('--staged') && !hasShort(args, 'S'))
    ) {
      deny(
        '커밋 안 된 변경을 되돌릴 수 없게 지우는 명령입니다. 지울 파일 경로를 직접 지정하거나, 사용자에게 먼저 확인받은 뒤 사용자가 직접 실행하게 하세요.',
      );
    }

    if (sub === 'stash' && ['pop', 'drop', 'clear'].includes(args[0])) {
      deny(
        'git stash pop·drop·clear는 막습니다. stash는 다른 작업과 함께 쓰이므로 git stash list로 항목을 확인한 뒤 git stash apply로 적용하고, 정리는 사용자에게 확인받으세요.',
      );
    }

    if (
      sub === 'branch' &&
      (has('--delete') || hasShort(args, 'D')) &&
      (has('--force') || hasShort(args, 'D'))
    ) {
      deny('git branch -D는 병합되지 않은 커밋을 잃을 수 있습니다. 사용자에게 먼저 확인받으세요.');
    }
  }

  // 스킬을 거치지 않은 PR 생성의 리뷰 누락 방지. 위 차단 규칙 뒤라 차단이 우선
  if (
    // GitHub Actions(AI 자동 작업)는 확인 창을 띄울 사람이 없어 ask가 곧 거부라 제외
    process.env.GITHUB_ACTIONS !== 'true' &&
    /(^|[\s;&|(])(\S*\/)?gh\s[^;&|\n]*\bpr\s[^;&|\n]*\bcreate\b/.test(
      shellScripts(command).join('\n'),
    )
  ) {
    console.log(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'ask',
          permissionDecisionReason:
            'PR을 올리기 전에 bunch-reviewer 리뷰를 거쳤는지 확인하세요. 거치지 않았으면 prepare-pull-request로 올립니다(docs/agent/bootstrap.md 「필수 호출 기준」).',
        },
      }),
    );
  }
}

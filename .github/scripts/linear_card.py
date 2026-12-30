"""GitHub 이슈를 리니어 카드로 잇는 스크립트(linear-card.yml).

환경변수:
  LINEAR_API_KEY — 리니어 개인 API 키(읽기, 이슈 생성·수정)
  ISSUE_ACTION — opened, closed, reopened 또는 pr_opened
  ISSUE_TITLE, ISSUE_NUMBER, ISSUE_BODY, ISSUE_URL, ISSUE_AUTHOR_ID — GitHub 이슈 값
  GH_TOKEN, GITHUB_REPOSITORY — 지금 이슈 상태와 열린 PR 조회(읽기)
  REPOSITORY_URL, BRANCH_NAME — pr_opened일 때 저장소 주소와 PR 브랜치(`42-feat/page-shell`)
"""

import hashlib
import json
import os
import re
from typing import Any, Callable, Dict, List, Optional
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import UUID

from parse_issue import VALID_TYPES, form_type, parse_form_field


API_URL = 'https://api.linear.app/graphql'
TEAM_KEY = 'BUN'
PART_LABEL = 'FE'
KIND_LABELS = {'feat': 'Feature', 'fix': 'Bug', 'hotfix': 'Bug'}
DEFAULT_KIND_LABEL = 'Improvement'
# 상위 카드에서 그대로 가져올 라벨 그룹(파트·종류는 이슈 기준으로 붙임)
INHERITED_GROUPS = {'스프린트', '트랙'}
# In Review도 started라 이름으로 고름
STARTED_STATE = 'In Progress'
NOT_STARTED_TYPES = {'triage', 'backlog', 'unstarted'}
CLOSED_TYPES = {'completed', 'canceled', 'duplicate'}
# 바꿀 상태마다 옮길 수 있는 지금 상태. 이미 그 단계이거나 더 나아간 카드는 되돌리지 않음
MOVABLE_TYPES = {
    'started': NOT_STARTED_TYPES,
    'unstarted': set(),
    'completed': NOT_STARTED_TYPES | {'started'},
    'canceled': NOT_STARTED_TYPES | {'started', 'completed'},
}

CARDS_QUERY = """
query Cards($url: String!) {
  attachmentsForURL(url: $url, first: 20) {
    nodes { issue { id identifier archivedAt state { type } team { key } } }
  }
}
"""
TEAM_QUERY = """
query Team($key: String!) {
  teams(filter: { key: { eq: $key } }, first: 1) {
    nodes { id states(first: 50) { nodes { id name type position } } }
  }
}
"""
LABELS_QUERY = """
query Labels($names: [String!]!) {
  issueLabels(filter: { name: { in: $names } }, first: 50) {
    nodes { id name isGroup team { key } }
  }
}
"""
USERS_QUERY = 'query Users { users(first: 100) { nodes { id gitHubUserId } } }'
PARENT_QUERY = """
query Parent($id: String!) {
  issue(id: $id) { id priority labels(first: 50) { nodes { id parent { name } } } }
}
"""
# issue(id:)는 없는 카드를 오류로 주어 다른 오류와 구분할 수 없으므로 목록에서 찾음
CARD_QUERY = """
query Card($id: ID!, $team: String!) {
  issues(filter: { id: { eq: $id }, team: { key: { eq: $team } } }, first: 1, includeArchived: true) {
    nodes { id identifier archivedAt state { type } }
  }
}
"""
CREATE_MUTATION = """
mutation Create($input: IssueCreateInput!) {
  issueCreate(input: $input) { success issue { id identifier } }
}
"""
ATTACH_MUTATION = """
mutation Attach($input: AttachmentCreateInput!) {
  attachmentCreate(input: $input) { success }
}
"""
UPDATE_MUTATION = """
mutation Update($id: String!, $input: IssueUpdateInput!) {
  issueUpdate(id: $id, input: $input) { success }
}
"""

Call = Callable[[str, Dict[str, Any]], Dict[str, Any]]
GitHub = Callable[[str], Any]


class LinearError(RuntimeError):
    pass


def call_linear(query: str, variables: Dict[str, Any]) -> Dict[str, Any]:
    request = Request(
        API_URL,
        data=json.dumps({'query': query, 'variables': variables}).encode(),
        headers={'Content-Type': 'application/json', 'Authorization': os.environ['LINEAR_API_KEY']},
    )
    try:
        with urlopen(request, timeout=30) as response:
            result = json.load(response)
    except HTTPError as error:
        # 리니어는 잘못된 요청에 4xx와 함께 GraphQL 오류 본문을 줌
        try:
            result = json.load(error)
        except ValueError:
            result = {}
        if not result.get('errors'):
            raise LinearError(f'HTTP {error.code}') from error
    if result.get('errors'):
        raise LinearError('; '.join(error.get('message', '') for error in result['errors']))
    return result['data']


def call_github(path: str) -> Any:
    request = Request(
        f"https://api.github.com/repos/{os.environ['GITHUB_REPOSITORY']}/{path}",
        headers={'Accept': 'application/vnd.github+json', 'Authorization': f"Bearer {os.environ['GH_TOKEN']}"},
    )
    with urlopen(request, timeout=30) as response:
        return json.load(response)


def card_title(issue_title: str) -> str:
    """`[작업] `과 `[Type] #번호 - ` 접두사를 떼고 `[FE]`를 붙인다. 직접 쓴 말머리(`[홈]` 등)는 남긴다."""
    prefixes = '|'.join(['작업', *sorted(VALID_TYPES)])
    subject = re.sub(rf'^\[(?:{prefixes})\]\s*(?:#\d+\s*-\s*)?', '', issue_title, flags=re.IGNORECASE).strip()
    return f'[{PART_LABEL}] {subject}' if subject else ''


def parent_identifier(body: str) -> str:
    """`BUN-14` 또는 카드 주소에서 카드 번호를 찾는다. 없거나 다른 값이면 ''."""
    value = parse_form_field(body, '리니어 상위 카드 (선택)')
    match = re.search(rf'(?<![A-Z0-9]){TEAM_KEY}-\d+', value.upper())
    if value and not match:
        print(f'::warning::리니어 상위 카드 칸에서 {TEAM_KEY}-번호를 찾지 못했습니다.')
    return match.group(0) if match else ''


def card_id(issue_url: str) -> str:
    """이슈 주소마다 같은 카드 ID(UUID v4 모양). 링크를 붙이다 실패해 다시 실행해도 같은 카드를 씀."""
    return str(UUID(bytes=hashlib.sha256(issue_url.encode()).digest()[:16], version=4))


def find_assignee(call: Call, author_id: str) -> Optional[str]:
    try:
        users = call(USERS_QUERY, {})['users']['nodes']
    except LinearError as error:
        print(f'::warning::리니어 사용자를 읽지 못해 담당자 없이 만듭니다: {error}')
        return None
    return next((user['id'] for user in users if author_id and user['gitHubUserId'] == author_id), None)


def find_unlinked_card(call: Call, issue_url: str) -> Optional[Dict[str, Any]]:
    cards = call(CARD_QUERY, {'id': card_id(issue_url), 'team': TEAM_KEY})['issues']['nodes']
    return cards[0] if cards else None


def find_cards(call: Call, issue_url: str) -> List[Dict[str, Any]]:
    nodes = call(CARDS_QUERY, {'url': issue_url})['attachmentsForURL']['nodes']
    cards = {node['issue']['id']: node['issue'] for node in nodes if node['issue']['team']['key'] == TEAM_KEY}
    return list(cards.values())


def find_team(call: Call) -> Dict[str, Any]:
    teams = call(TEAM_QUERY, {'key': TEAM_KEY})['teams']['nodes']
    if not teams:
        raise LinearError(f'리니어 팀 {TEAM_KEY}를 찾지 못했습니다.')
    return teams[0]


def state_id(team: Dict[str, Any], target: str) -> str:
    states = [
        state
        for state in team['states']['nodes']
        if state['type'] == target and (target != 'started' or state['name'] == STARTED_STATE)
    ]
    if not states:
        raise LinearError(f'리니어에 {target} 상태가 없습니다.')
    return min(states, key=lambda state: state['position'])['id']


def find_parent(call: Call, body: str) -> Optional[Dict[str, Any]]:
    identifier = parent_identifier(body)
    if not identifier:
        return None
    try:
        return call(PARENT_QUERY, {'id': identifier})['issue']
    except LinearError as error:
        # 상위 카드 번호를 잘못 적어도 카드는 만듦
        print(f'::warning::상위 카드 {identifier}를 찾지 못해 상위 없이 만듭니다: {error}')
        return None


def create_card(call: Call, env: Dict[str, str]) -> None:
    title = card_title(env['ISSUE_TITLE'])
    branch_type = form_type(env['ISSUE_BODY'])
    if not title or not branch_type:
        print('이슈 폼으로 만든 이슈가 아니라 카드를 만들지 않습니다.')
        return
    # 다시 실행해도 카드를 두 장 만들지 않음
    if find_cards(call, env['ISSUE_URL']):
        print('이미 연결된 카드가 있습니다.')
        return
    card = find_unlinked_card(call, env['ISSUE_URL'])
    if card and card['archivedAt']:
        print(f"::warning::{card['identifier']} 카드가 보관되었거나 삭제되어 새로 만들지 않습니다.")
        return
    card = card or issue_create(call, env, title, branch_type)
    link_card(call, env, card)
    print(f"{card['identifier']} 카드를 만들었습니다.")


def link_card(call: Call, env: Dict[str, str], card: Dict[str, Any]) -> None:
    # attachmentLinkGitHubIssue는 제목까지 맞추는 동기화로 이어질 수 있어 단순 링크로 붙임
    call(
        ATTACH_MUTATION,
        {
            'input': {
                'issueId': card['id'],
                'url': env['ISSUE_URL'],
                'title': f"GitHub 이슈 #{env['ISSUE_NUMBER']}",
            }
        },
    )


def issue_create(call: Call, env: Dict[str, str], title: str, branch_type: str) -> Dict[str, Any]:
    names = [PART_LABEL, KIND_LABELS.get(branch_type, DEFAULT_KIND_LABEL)]
    labels = {
        label['name']: label['id']
        for label in call(LABELS_QUERY, {'names': names})['issueLabels']['nodes']
        if not label['isGroup'] and (label['team'] or {'key': TEAM_KEY})['key'] == TEAM_KEY
    }
    for name in names:
        if name not in labels:
            print(f'::warning::리니어에 {name} 라벨이 없어 붙이지 않습니다.')

    team = find_team(call)
    card: Dict[str, Any] = {
        'id': card_id(env['ISSUE_URL']),
        'teamId': team['id'],
        # 이슈를 올렸으면 하기로 정한 일이라 Backlog 대신 Todo
        'stateId': state_id(team, 'unstarted'),
        'title': title,
        'description': f"GitHub 이슈: {env['ISSUE_URL']}",
        'labelIds': list(labels.values()),
    }
    assignee = find_assignee(call, env['ISSUE_AUTHOR_ID'])
    if assignee:
        card['assigneeId'] = assignee
    parent = find_parent(call, env['ISSUE_BODY'])
    if parent:
        card['parentId'] = parent['id']
        card['priority'] = parent['priority']
        card['labelIds'] += [
            label['id']
            for label in parent['labels']['nodes']
            if (label['parent'] or {}).get('name') in INHERITED_GROUPS
        ]

    return call(CREATE_MUTATION, {'input': card})['issueCreate']['issue']


def branch_issue_number(branch: str) -> str:
    """작업 브랜치 앞의 이슈 번호. 번호가 없으면(릴리스·자동 PR) ''."""
    match = re.match(r'(\d+)-[a-z]+/', branch)
    return match.group(1) if match else ''


def is_own_branch(pull: Dict[str, Any]) -> bool:
    # 지워진 fork는 repo가 null
    return (pull['head']['repo'] or {}).get('full_name') == pull['base']['repo']['full_name']


def linked_cards(call: Call, env: Dict[str, str]) -> List[Dict[str, Any]]:
    cards = find_cards(call, env['ISSUE_URL'])
    if not cards:
        # 카드는 만들었는데 링크를 붙이지 못한 경우
        unlinked = find_unlinked_card(call, env['ISSUE_URL'])
        if unlinked and not unlinked['archivedAt']:
            link_card(call, env, unlinked)
            cards = [unlinked]
    # 보관하거나 지운 카드는 옮기지 않음
    return [card for card in cards if not card['archivedAt']]


def current_target(github: GitHub, issue_number: str) -> str:
    """이벤트 값은 재실행하거나 실행이 겹치면 지난 값이라, 지금 GitHub 상태로 카드 상태를 정한다."""
    issue = github(f'issues/{issue_number}')
    if issue['state'] == 'closed':
        return 'canceled' if issue['state_reason'] in ('not_planned', 'duplicate') else 'completed'
    # ponytail: 최근에 연 PR 100개까지만 확인, 넘으면 페이지 조회 추가
    branches = [pull['head']['ref'] for pull in github('pulls?state=open&per_page=100') if is_own_branch(pull)]
    return 'started' if issue_number in map(branch_issue_number, branches) else 'unstarted'


def sync_state(call: Call, github: GitHub, env: Dict[str, str]) -> None:
    from_pull = env['ISSUE_ACTION'] == 'pr_opened'
    if from_pull:
        number = branch_issue_number(env['BRANCH_NAME'])
        env = {**env, 'ISSUE_NUMBER': number, 'ISSUE_URL': f"{env['REPOSITORY_URL']}/issues/{number}" if number else ''}
    if not env['ISSUE_URL'] or not linked_cards(call, env):
        print('상태를 바꿀 카드가 없습니다.')
        return
    # 이슈와 PR 실행이 겹칠 수 있어, 옮긴 뒤 GitHub 상태가 바뀌지 않았을 때 끝냄
    applied = ''
    while (target := current_target(github, env['ISSUE_NUMBER'])) != applied:
        # PR 실행은 이슈 작성자 권한을 확인하지 않으므로, 이미 닫힌 이슈의 상태는 이슈 실행에 맡김
        if from_pull and not applied and target in CLOSED_TYPES:
            print('이미 닫힌 이슈라 카드를 옮기지 않습니다.')
            return
        # 사람이 끝낸 카드는 두고, 이슈를 다시 열었을 때만 되돌림
        reopened = env['ISSUE_ACTION'] == 'reopened' or applied in CLOSED_TYPES
        move_cards(call, linked_cards(call, env), target, reopened)
        applied = target


def move_cards(call: Call, cards: List[Dict[str, Any]], target: str, reopened: bool) -> None:
    movable = MOVABLE_TYPES[target] | (CLOSED_TYPES if reopened and target not in CLOSED_TYPES else set())
    cards = [card for card in cards if card['state']['type'] in movable]
    if not cards:
        print(f'{target} 상태로 바꿀 카드가 없습니다.')
        return
    target_id = state_id(find_team(call), target)
    for card in cards:
        call(UPDATE_MUTATION, {'id': card['id'], 'input': {'stateId': target_id}})
        print(f"{card['identifier']} 카드를 {target} 상태로 바꿨습니다.")


def main() -> None:
    if not os.environ.get('LINEAR_API_KEY'):
        print('LINEAR_API_KEY가 없어 건너뜁니다.')
        return
    names = [f'ISSUE_{key}' for key in ('ACTION', 'TITLE', 'NUMBER', 'BODY', 'URL', 'AUTHOR_ID')]
    env = {name: os.environ.get(name, '') for name in [*names, 'REPOSITORY_URL', 'BRANCH_NAME']}
    if env['ISSUE_ACTION'] == 'opened':
        create_card(call_linear, env)
    sync_state(call_linear, call_github, env)


if __name__ == '__main__':
    main()

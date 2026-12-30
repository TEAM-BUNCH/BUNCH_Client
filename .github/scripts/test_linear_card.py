from contextlib import redirect_stdout
from io import BytesIO, StringIO
from pathlib import Path
import json
import os
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

import linear_card
from linear_card import LinearError, card_title, create_card, parent_identifier, sync_state

URL = 'https://github.com/TEAM-BUNCH/BUNCH_Client/issues/42'


def issue_body(option='Feature (feat) - 새 기능', parent='_No response_'):
    return f'### 작업 타입\n\n{option}\n\n### 브랜치 이름\n\nx\n\n### 리니어 상위 카드 (선택)\n\n{parent}\n\n### 📌 작업 설명\n\nBUN-99 참고\n'


class FakeLinear:
    def __init__(self, cards=(), parent_error=False, users_error=False, unlinked=None, labels=None, link_failures=0):
        self.cards = cards
        self.parent_error = parent_error
        self.users_error = users_error
        self.unlinked = unlinked
        self.labels = labels
        self.link_failures = link_failures
        self.sent = []

    def __call__(self, query, variables):
        if query == linear_card.CARDS_QUERY:
            self.queried_url = variables['url']
            return {'attachmentsForURL': {'nodes': [{'issue': card} for card in self.cards]}}
        if query == linear_card.TEAM_QUERY:
            states = [
                ('done2', 'completed', 5), ('done', 'completed', 3), ('cancel', 'canceled', 4), ('todo', 'unstarted', 1),
                ('In Review', 'started', 1), ('In Progress', 'started', 2),
            ]
            nodes = [{'id': id, 'name': id, 'type': type, 'position': position} for id, type, position in states]
            return {'teams': {'nodes': [{'id': 'team', 'states': {'nodes': nodes}}]}}
        if query == linear_card.LABELS_QUERY:
            nodes = self.labels if self.labels is not None else [{'id': f'label-{name}', 'name': name, 'isGroup': False, 'team': None} for name in variables['names']]
            return {'issueLabels': {'nodes': nodes}}
        if query == linear_card.CARD_QUERY:
            return {'issues': {'nodes': [self.unlinked] if self.unlinked else []}}
        if query == linear_card.USERS_QUERY:
            if self.users_error:
                raise LinearError('Forbidden')
            return {'users': {'nodes': [{'id': 'other', 'gitHubUserId': None}, {'id': 'me', 'gitHubUserId': '7'}]}}
        if query == linear_card.PARENT_QUERY:
            if self.parent_error:
                raise LinearError('Entity not found')
            labels = [('s0', '스프린트'), ('track', '트랙'), ('pm', '파트'), ('kind', None)]
            nodes = [{'id': id, 'parent': {'name': group} if group else None} for id, group in labels]
            return {'issue': {'id': 'parent', 'priority': 2, 'labels': {'nodes': nodes}}}
        if query == linear_card.ATTACH_MUTATION and self.link_failures:
            self.link_failures -= 1
            raise LinearError('HTTP 502')
        self.sent.append((query, variables))
        if query == linear_card.CREATE_MUTATION:
            self.unlinked = {**card('unstarted'), 'id': variables['input']['id']}
            return {'issueCreate': {'issue': self.unlinked}}
        if query == linear_card.ATTACH_MUTATION:
            self.cards = [self.unlinked]
        if query == linear_card.UPDATE_MUTATION:
            types = {'done': 'completed', 'cancel': 'canceled', 'todo': 'unstarted', 'In Progress': 'started'}
            self.cards = [{**item, 'state': {'type': types[variables['input']['stateId']]}} for item in self.cards]
        return {}


def fake_github(*states, branches=(), fork=False):
    """이슈를 읽을 때마다 다음 상태를 주고, 마지막 상태는 계속 준다."""
    remaining = list(states or [('open', None)])

    def github(path):
        if path.startswith('pulls'):
            head = None if fork else {'full_name': 'o/r'}
            return [{'head': {'ref': ref, 'repo': head}, 'base': {'repo': {'full_name': 'o/r'}}} for ref in branches]
        assert path == 'issues/42', path
        state, reason = remaining.pop(0) if len(remaining) > 1 else remaining[0]
        return {'state': state, 'state_reason': reason}

    return github


def sync(linear, github=None, **values):
    github = github or fake_github(branches=[values.get('BRANCH_NAME', '')])
    return run(lambda call, env: sync_state(call, github, env), linear, **values)


def run(function, linear, **values):
    env = {
        'ISSUE_ACTION': 'opened', 'ISSUE_TITLE': '[작업] 새 기능', 'ISSUE_NUMBER': '42', 'ISSUE_BODY': issue_body(),
        'ISSUE_URL': URL, 'ISSUE_AUTHOR_ID': '7',
        'REPOSITORY_URL': 'https://github.com/TEAM-BUNCH/BUNCH_Client', 'BRANCH_NAME': '', **values,
    }
    output = StringIO()
    with redirect_stdout(output):
        function(linear, env)
    return output.getvalue()


def card(state, team='BUN', id='card'):
    return {'id': id, 'identifier': 'BUN-1', 'archivedAt': None, 'state': {'type': state}, 'team': {'key': team}}


class LinearCardTests(unittest.TestCase):
    def test_title_uses_board_format(self):
        for title in ('[작업] 새 기능', '새 기능', '[Feat] #42 - 새 기능'):
            with self.subTest(title=title):
                self.assertEqual(card_title(title), '[FE] 새 기능')
        self.assertEqual(card_title('[작업] '), '')
        self.assertEqual(card_title('[홈] 토스트'), '[FE] [홈] 토스트')

    def test_parent_accepts_identifier_and_url_only_from_its_field(self):
        for value in ('BUN-14', 'bun-14', 'BUN-14번', 'https://linear.app/bunchteam/issue/BUN-14/title'):
            with self.subTest(value=value):
                self.assertEqual(parent_identifier(issue_body(parent=value)), 'BUN-14')
        for value, warned in [('_No response_', False), ('14', True), ('ENG-14', True)]:
            with self.subTest(value=value):
                output = StringIO()
                with redirect_stdout(output):
                    self.assertEqual(parent_identifier(issue_body(parent=value)), '')
                self.assertEqual('::warning::' in output.getvalue(), warned)

    def test_form_has_parent_field(self):
        template = (Path(__file__).parents[1] / 'ISSUE_TEMPLATE/issue.yml').read_text()
        self.assertIn('label: 리니어 상위 카드 (선택)', template)

    def test_kind_label_follows_issue_type(self):
        for option, kind in [
            ('Feature (feat) - 새 기능', 'Feature'), ('BugFix (fix) - 버그 수정', 'Bug'),
            ('Hotfix (hotfix) - 긴급 수정', 'Bug'), ('Chore (chore) - 설정 및 기타 작업', 'Improvement'),
        ]:
            with self.subTest(option=option):
                linear = FakeLinear()
                run(create_card, linear, ISSUE_BODY=issue_body(option))
                self.assertEqual(linear.sent[0][1]['input']['labelIds'], ['label-FE', f'label-{kind}'])

    def test_card_without_parent(self):
        linear = FakeLinear()
        run(create_card, linear)
        card_input = linear.sent[0][1]['input']
        self.assertEqual(card_input['title'], '[FE] 새 기능')
        self.assertEqual(card_input['stateId'], 'todo')
        self.assertEqual(card_input['assigneeId'], 'me')
        self.assertNotIn('parentId', card_input)
        self.assertEqual(linear.sent[1][1]['input'], {'issueId': linear_card.card_id(URL), 'url': URL, 'title': 'GitHub 이슈 #42'})

    def test_parent_gives_priority_sprint_and_track_only(self):
        linear = FakeLinear()
        run(create_card, linear, ISSUE_BODY=issue_body(parent='BUN-14'))
        card_input = linear.sent[0][1]['input']
        self.assertEqual((card_input['parentId'], card_input['priority']), ('parent', 2))
        self.assertEqual(card_input['labelIds'], ['label-FE', 'label-Feature', 's0', 'track'])

    def test_wrong_parent_still_creates_card(self):
        linear = FakeLinear(parent_error=True)
        output = run(create_card, linear, ISSUE_BODY=issue_body(parent='BUN-9999'))
        self.assertIn('::warning::', output)
        self.assertNotIn('parentId', linear.sent[0][1]['input'])

    def test_unknown_author_is_left_unassigned(self):
        for author in ('8', ''):
            with self.subTest(author=author):
                linear = FakeLinear()
                run(create_card, linear, ISSUE_AUTHOR_ID=author)
                self.assertNotIn('assigneeId', linear.sent[0][1]['input'])

    def test_optional_lookups_do_not_block_card(self):
        labels = [
            {'id': 'group', 'name': 'FE', 'isGroup': True, 'team': None},
            {'id': 'etc', 'name': 'Feature', 'isGroup': False, 'team': {'key': 'ETC'}},
        ]
        linear = FakeLinear(users_error=True, labels=labels)
        output = run(create_card, linear)
        self.assertEqual(output.count('::warning::'), 3)
        self.assertEqual(linear.sent[0][1]['input']['labelIds'], [])

    def test_rerun_after_failed_link_reuses_card(self):
        linear = FakeLinear(link_failures=1)
        with self.assertRaises(LinearError):
            run(create_card, linear)
        run(create_card, linear)
        self.assertEqual([query for query, _ in linear.sent], [linear_card.CREATE_MUTATION, linear_card.ATTACH_MUTATION])
        self.assertEqual(linear.sent[1][1]['input']['issueId'], linear.sent[0][1]['input']['id'])
        self.assertNotEqual(linear_card.card_id(URL), linear_card.card_id(URL + '1'))

    def test_card_without_link_is_linked_and_moved(self):
        linear = FakeLinear(unlinked=card('unstarted'))
        sync(linear, ISSUE_ACTION='pr_opened', ISSUE_NUMBER='', ISSUE_URL='', BRANCH_NAME='42-feat/page-shell')
        self.assertEqual(linear.sent[0][1]['input'], {'issueId': 'card', 'url': URL, 'title': 'GitHub 이슈 #42'})
        self.assertEqual(linear.sent[1], (linear_card.UPDATE_MUTATION, {'id': 'card', 'input': {'stateId': 'In Progress'}}))

    def test_issue_closed_before_card_is_created(self):
        for reason, expected in [('completed', 'done'), ('not_planned', 'cancel')]:
            with self.subTest(reason=reason):
                linear = FakeLinear()
                run(create_card, linear)
                sync(linear, fake_github(('closed', reason)))
                self.assertEqual(linear.sent[-1][1]['input'], {'stateId': expected})

    def test_rerun_closes_card_linked_before(self):
        linear = FakeLinear([card('unstarted')])
        run(create_card, linear)
        sync(linear, fake_github(('closed', 'completed')))
        self.assertEqual(linear.sent, [(linear_card.UPDATE_MUTATION, {'id': 'card', 'input': {'stateId': 'done'}})])

    def test_api_errors_become_linear_errors(self):
        body = b'{"errors": [{"message": "Entity not found"}]}'
        failures = [
            ({'return_value': BytesIO(body)}, 'Entity not found'),
            ({'side_effect': HTTPError(URL, 400, '', {}, BytesIO(body))}, 'Entity not found'),
            ({'side_effect': HTTPError(URL, 502, '', {}, BytesIO(b'<html>'))}, 'HTTP 502'),
        ]
        for response, message in failures:
            with self.subTest(message=message), patch.dict(os.environ, LINEAR_API_KEY='x'):
                with patch.object(linear_card, 'urlopen', **response), self.assertRaisesRegex(LinearError, message):
                    linear_card.call_linear('query', {})

    def test_missing_key_is_skipped(self):
        with patch.dict(os.environ, LINEAR_API_KEY=''), patch.object(linear_card, 'urlopen') as urlopen:
            with redirect_stdout(StringIO()):
                linear_card.main()
        urlopen.assert_not_called()

    def test_existing_card_or_other_form_creates_nothing(self):
        linked = FakeLinear([card('backlog')])
        run(create_card, linked)
        self.assertEqual(linked.sent, [])
        freeform = FakeLinear()
        run(create_card, freeform, ISSUE_BODY='본문만')
        self.assertEqual(freeform.sent, [])

    def test_issue_state_moves_card(self):
        for action, reason, state, expected in [
            ('closed', 'completed', 'started', 'done'), ('closed', 'not_planned', 'backlog', 'cancel'),
            ('closed', 'duplicate', 'backlog', 'cancel'), ('closed', 'not_planned', 'completed', 'cancel'),
            ('reopened', '', 'completed', 'todo'),
        ]:
            with self.subTest(action=action, reason=reason):
                linear = FakeLinear([card(state)])
                sync(linear, fake_github(('closed' if action == 'closed' else 'open', reason)), ISSUE_ACTION=action)
                self.assertEqual(linear.sent, [(linear_card.UPDATE_MUTATION, {'id': 'card', 'input': {'stateId': expected}})])

    def test_pull_request_starts_card_of_branch_issue(self):
        for state in ('backlog', 'unstarted'):
            with self.subTest(state=state):
                linear = FakeLinear([card(state)])
                sync(linear, ISSUE_ACTION='pr_opened', ISSUE_URL='', BRANCH_NAME='42-feat/page-shell')
                self.assertEqual(linear.queried_url, URL)
                self.assertEqual(linear.sent[0][1]['input'], {'stateId': 'In Progress'})

    def test_pull_request_keeps_started_or_unrelated_card(self):
        for branch, state in [
            ('42-feat/page-shell', 'started'), ('42-feat/page-shell', 'completed'),
            ('develop', 'backlog'), ('dependabot/npm-42', 'backlog'),
        ]:
            with self.subTest(branch=branch, state=state):
                linear = FakeLinear([card(state)])
                sync(linear, ISSUE_ACTION='pr_opened', ISSUE_URL='', BRANCH_NAME=branch)
                self.assertEqual(linear.sent, [])

    def test_settled_or_other_team_card_is_kept(self):
        for action, cards in [
            ('closed', [card('completed')]), ('reopened', [card('started')]), ('closed', [card('started', team='ETC')]),
        ]:
            with self.subTest(action=action):
                linear = FakeLinear(cards)
                sync(linear, fake_github(('closed' if action == 'closed' else 'open', 'completed')), ISSUE_ACTION=action)
                self.assertEqual(linear.sent, [])

    def test_archived_card_is_left_alone(self):
        linear = FakeLinear(unlinked={**card('unstarted'), 'archivedAt': '2026-12-30'})
        self.assertIn('::warning::', run(create_card, linear))
        sync(linear, fake_github(('closed', 'completed')), ISSUE_ACTION='closed')
        self.assertEqual(linear.sent, [])
        self.assertIn('includeArchived: true', linear_card.CARD_QUERY)
        linked = FakeLinear([{**card('started'), 'archivedAt': '2026-12-30'}])
        sync(linked, fake_github(('closed', 'completed')), ISSUE_ACTION='closed')
        self.assertEqual(linked.sent, [])

    def test_created_card_catches_up_with_open_pull_request(self):
        for branches, fork, state, expected in [
            (['42-feat/page-shell'], False, 'open', 'started'), (['42-feat/page-shell'], False, 'closed', 'completed'),
            (['42-feat/page-shell'], True, 'open', 'unstarted'), (['420-feat/x', 'develop'], False, 'open', 'unstarted'),
        ]:
            with self.subTest(branches=branches, fork=fork, state=state):
                linear = FakeLinear()
                run(create_card, linear)
                sync(linear, fake_github((state, None), branches=branches, fork=fork))
                self.assertEqual(linear.cards[0]['state']['type'], expected)

    def test_issue_closed_while_pull_request_moves_card(self):
        for reason, expected in [('completed', 'completed'), ('not_planned', 'canceled')]:
            with self.subTest(reason=reason):
                linear = FakeLinear([card('unstarted')])
                github = fake_github(('open', None), ('closed', reason), branches=['42-feat/page-shell'])
                sync(linear, github, ISSUE_ACTION='pr_opened', ISSUE_URL='', BRANCH_NAME='42-feat/page-shell')
                self.assertEqual(linear.cards[0]['state']['type'], expected)

    def test_pull_request_leaves_closed_issue_to_issue_run(self):
        for reason in ('completed', 'not_planned'):
            with self.subTest(reason=reason):
                linear = FakeLinear([card('started')])
                sync(linear, fake_github(('closed', reason)), ISSUE_ACTION='pr_opened', ISSUE_URL='', BRANCH_NAME='42-feat/page-shell')
                self.assertEqual(linear.sent, [])

    def test_rerun_after_pull_request_closed_keeps_card(self):
        linear = FakeLinear([card('unstarted')])
        sync(linear, fake_github(), ISSUE_ACTION='pr_opened', ISSUE_URL='', BRANCH_NAME='42-feat/page-shell')
        self.assertEqual(linear.sent, [])

    def test_reopened_issue_follows_open_pull_request(self):
        branches = ['42-feat/page-shell']
        for action, before, states in [
            ('reopened', 'completed', [('open', None)]),
            ('closed', 'unstarted', [('closed', 'completed'), ('open', None)]),
        ]:
            with self.subTest(action=action):
                linear = FakeLinear([card(before)])
                sync(linear, fake_github(*states, branches=branches), ISSUE_ACTION=action)
                self.assertEqual(linear.cards[0]['state']['type'], 'started')

    def test_card_is_read_again_before_each_move(self):
        linear = FakeLinear([card('unstarted')])
        base = fake_github(('open', None), ('closed', 'completed'), branches=['42-feat/page-shell'])

        def github(path):
            # 두 번째로 이슈를 읽기 전에 이슈 실행이 먼저 Done으로 옮긴 경우
            if path == 'issues/42' and linear.sent:
                linear.cards = [card('completed')]
            return base(path)

        sync(linear, github, ISSUE_ACTION='pr_opened', ISSUE_URL='', BRANCH_NAME='42-feat/page-shell')
        self.assertEqual(len(linear.sent), 1)

    def test_main_creates_card_then_follows_open_pull_request(self):
        linear, paths = FakeLinear(), []
        github = fake_github(branches=['42-feat/page-shell'])

        def urlopen(request, timeout):
            if request.full_url == linear_card.API_URL:
                body = json.loads(request.data)
                return BytesIO(json.dumps({'data': linear(body['query'], body['variables'])}).encode())
            path = request.full_url.removeprefix('https://api.github.com/repos/o/r/')
            paths.append(path)
            return BytesIO(json.dumps(github(path)).encode())

        env = {
            'LINEAR_API_KEY': 'x', 'GH_TOKEN': 'x', 'GITHUB_REPOSITORY': 'o/r', 'ISSUE_ACTION': 'opened',
            'ISSUE_TITLE': '[작업] 새 기능', 'ISSUE_NUMBER': '42', 'ISSUE_BODY': issue_body(), 'ISSUE_URL': URL,
        }
        with patch.dict(os.environ, env), patch.object(linear_card, 'urlopen', urlopen), redirect_stdout(StringIO()):
            linear_card.main()
        self.assertEqual(linear.cards[0]['state']['type'], 'started')
        self.assertIn('pulls?state=open&per_page=100', paths)

    def test_rerun_of_old_event_follows_current_state(self):
        for action, state, before in [('closed', 'open', 'unstarted'), ('closed', 'open', 'started'), ('reopened', 'closed', 'completed')]:
            with self.subTest(action=action, before=before):
                linear = FakeLinear([card(before)])
                sync(linear, fake_github((state, 'completed')), ISSUE_ACTION=action)
                self.assertEqual(linear.sent, [])


if __name__ == '__main__':
    unittest.main()

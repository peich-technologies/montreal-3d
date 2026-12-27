import tempfile
import unittest
from pathlib import Path
from urllib.error import HTTPError

from neighbourhood.openmap import SERVERS, ask

ANSWER = b'{"elements": []}'


class OpenMap(unittest.TestCase):
    def setUp(self):
        self.asked, self.pauses, self.clock = [], [], 0
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.note = Path(folder.name) / "away.json"

    def ask(self, answers):
        def open_(url, query):
            self.asked.append(url)
            answer = answers[min(len(self.asked), len(answers)) - 1]
            if isinstance(answer, Exception):
                raise answer
            return answer

        def sleep(seconds):
            self.pauses.append(seconds)
            self.clock += seconds

        return ask("way(1);out;", open_, sleep, now=lambda: self.clock, note=self.note)

    def test_the_first_server_answers_alone(self):
        self.assertEqual(self.ask([ANSWER]), ANSWER)
        self.assertEqual((self.asked, self.pauses), ([SERVERS[0]], []))

    def test_another_server_answers_where_one_cannot_be_reached(self):
        self.assertEqual(self.ask([ConnectionResetError(), ANSWER]), ANSWER)
        self.assertEqual(self.asked, list(SERVERS[:2]))

    def test_a_server_that_gave_up_or_sent_a_page_is_no_answer(self):
        self.assertEqual(self.ask([b'{"remark": "runtime error: timed out", "elements": []}', b"<html>busy</html>", ANSWER]), ANSWER)

    def test_who_is_told_to_wait_waits_that_long(self):
        busy = HTTPError(SERVERS[0], 429, "Too Many Requests", {"Retry-After": "150"}, None)
        self.assertEqual(self.ask([busy, busy, busy, ANSWER]), ANSWER)
        self.assertEqual(self.pauses, [150])

    def test_a_server_that_wants_a_day_of_rest_does_not_hold_up_the_others(self):
        day = HTTPError(SERVERS[1], 429, "Too Many Requests", {"Retry-After": "45000"}, None)
        self.assertEqual(self.ask([ConnectionResetError(), day, ConnectionResetError(), ConnectionResetError(), ANSWER]), ANSWER)
        self.assertEqual(self.asked, [*SERVERS, SERVERS[0], SERVERS[2]])
        self.assertLess(sum(self.pauses), 60)
        # The next step of a build does not ask it again either.
        self.asked.clear()
        self.assertEqual(self.ask([ConnectionResetError(), ANSWER]), ANSWER)
        self.assertEqual(self.asked, [SERVERS[0], SERVERS[2]])

    def test_the_pause_grows_while_nobody_answers(self):
        with self.assertRaises(SystemExit):
            self.ask([ConnectionResetError()])
        self.assertEqual(self.pauses, sorted(self.pauses))
        self.assertGreater(self.pauses[-1], self.pauses[0])

    def test_when_none_answers_the_step_stops_and_says_why(self):
        with self.assertRaisesRegex(SystemExit, "OpenStreetMap does not answer.*reset by peer"):
            self.ask([ConnectionResetError("reset by peer")])
        self.assertTrue(self.pauses)


if __name__ == "__main__":
    unittest.main()

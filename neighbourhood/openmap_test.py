import unittest

from neighbourhood.openmap import SERVERS, ask

ANSWER = b'{"elements": []}'


class OpenMap(unittest.TestCase):
    def setUp(self):
        self.asked, self.pauses = [], []

    def ask(self, answers):
        def open_(url, query):
            self.asked.append(url)
            answer = answers[min(len(self.asked), len(answers)) - 1]
            if isinstance(answer, Exception):
                raise answer
            return answer

        return ask("way(1);out;", open_, self.pauses.append)

    def test_the_first_server_answers_alone(self):
        self.assertEqual(self.ask([ANSWER]), ANSWER)
        self.assertEqual((self.asked, self.pauses), ([SERVERS[0]], []))

    def test_another_server_answers_where_one_cannot_be_reached(self):
        self.assertEqual(self.ask([ConnectionResetError(), ANSWER]), ANSWER)
        self.assertEqual(self.asked, list(SERVERS[:2]))

    def test_a_server_that_gave_up_or_sent_a_page_is_no_answer(self):
        self.assertEqual(self.ask([b'{"remark": "runtime error: timed out", "elements": []}', b"<html>busy</html>", ANSWER]), ANSWER)

    def test_when_none_answers_the_step_stops_and_says_why(self):
        with self.assertRaisesRegex(SystemExit, "OpenStreetMap does not answer.*reset by peer"):
            self.ask([ConnectionResetError("reset by peer")])
        self.assertTrue(self.pauses)


if __name__ == "__main__":
    unittest.main()

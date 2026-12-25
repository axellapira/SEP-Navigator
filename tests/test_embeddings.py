import base64
import io
import json
import unittest
import numpy as np
import tiktoken
from openai_index import DIM, MODEL, combine, prepare, output_lines
from passages import chunks


def result(i, *axes):
    pieces = []
    for j, axis in enumerate(axes):
        v = np.zeros(DIM, dtype="<f4")
        v[axis] = 1
        pieces.append({"index": j, "embedding": base64.b64encode(v).decode()})
    return json.dumps({"custom_id": f"article-{i}", "response": {
        "status_code": 200, "body": {"data": pieces[::-1], "model": MODEL}}})


class Pipeline(unittest.TestCase):
    def test_long_output_across_download_chunks(self):
        line = b"x" * 3_000_000
        chunks = [b"first\n" + line[:80], line[80:], b"\nnext\nlast", b" line"]
        self.assertEqual(list(output_lines(chunks)), [b"first", line, b"next", b"last line"])

    def test_long_paragraph_not_truncated(self):
        enc = tiktoken.get_encoding("cl100k_base")
        doc = "I think, therefore I am. " * 800 + "\n\nSecond paragraph."
        parts = list(chunks(doc, enc))
        self.assertGreater(len(parts), 2)
        self.assertEqual(enc.decode(sum(parts, [])).split(), doc.split())

    def test_unordered_results_weighted_by_token_count(self):
        f = io.BytesIO()
        sizes = prepare([[[1, 2, 3], [4]], [[5]]], f)["sizes"]
        self.assertEqual(len(f.readlines()), 2)
        rows = combine([result(1, 10), result(0, 0, -1)], sizes)
        self.assertEqual(rows.shape, (2, DIM))
        self.assertEqual(rows[1, 10], 32767)
        self.assertAlmostEqual(rows[0, 0]/rows[0, -1], 3, places=3)
        self.assertAlmostEqual(np.linalg.norm(rows[0].astype(float))/32767, 1, places=4)

    def test_reject_partial_duplicate_or_bad_dimensions(self):
        row = result(0, 1)
        invalid = json.loads(row)
        invalid["response"]["body"]["data"][0]["embedding"] = "AAAAAA=="
        for lines in ([], [row, row], [result(1, 2)], [json.dumps(invalid)], [result(0, 1, 2)]):
            with self.assertRaises(ValueError):
                combine(lines, {"article-0": [1]})

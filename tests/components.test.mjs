import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("PCA pages cover the centered article rank and both poles", () => {
  const read = (name) =>
    JSON.parse(readFileSync("public/pca/" + name + ".json"));
  const meta = read("manifest");
  assert.equal(meta.terms, 100000);
  const rows = Array.from({ length: Math.ceil(meta.count / 16) }, (_, i) =>
    read(i),
  ).flat();
  assert.equal(rows.length, 1745);
  let total = 0;
  for (const [i, c] of rows.entries()) {
    assert.equal(c.pc, i + 1);
    assert.ok(c.variance > 0 && (!i || c.variance <= rows[i - 1].variance));
    total += c.variance;
    assert.equal(c.values.length, 1746);
    assert.ok(c.unit > 0 && c.values.every(Number.isInteger));
    assert.equal(c.poles.length, 2);
    for (const pole of c.poles) {
      assert.equal(pole.length, 2);
      for (const [g, group] of pole.entries()) {
        assert.equal(group.length, 4);
        for (const [j, [term, v]] of group.entries()) {
          assert.equal(term.includes(" "), !!g);
          assert.ok(v > 0 && v <= 1 && (!j || v <= group[j - 1][1]));
        }
      }
    }
  }
  assert.ok(Math.abs(total - 1) < 1e-8);
});

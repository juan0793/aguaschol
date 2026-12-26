import assert from "node:assert/strict";
import test from "node:test";
import { getMapDiaryDateKey, syncMapDiaryGroups } from "./datesAndBusiness.js";

test("syncMapDiaryGroups keeps create, move, and delete totals consistent", () => {
  const initial = [{ key: "2026-09-20", total: 2 }];
  const created = syncMapDiaryGroups(initial, { diary_date: "2026-09-21" });
  assert.deepEqual(created, [
    { key: "2026-09-21", total: 1 },
    { key: "2026-09-20", total: 2 }
  ]);

  const moved = syncMapDiaryGroups(created, { diary_date: "2026-09-22" }, { diary_date: "2026-09-21" });
  assert.deepEqual(moved, [
    { key: "2026-09-22", total: 1 },
    { key: "2026-09-20", total: 2 }
  ]);

  assert.deepEqual(syncMapDiaryGroups(moved, null, { diary_date: "2026-09-22" }), [
    { key: "2026-09-20", total: 2 }
  ]);
});

test("miles de fechas usan un solo formateador y siguen en el día de Honduras", () => {
  const Original = Intl.DateTimeFormat;
  let creados = 0;
  Intl.DateTimeFormat = new Proxy(Original, { construct(clase, datos) { creados += 1; return new clase(...datos); } });
  try {
    for (let i = 0; i < 1000; i += 1) {
      assert.equal(getMapDiaryDateKey("2026-12-25T05:59:59Z"), "2026-12-24");
      assert.equal(getMapDiaryDateKey({ created_at: "2026-12-25T06:00:00Z" }), "2026-12-25");
    }
  } finally { Intl.DateTimeFormat = Original; }
  assert.ok(creados <= 1, `se crearon ${creados}`);
});

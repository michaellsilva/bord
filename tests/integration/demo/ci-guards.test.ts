import { expect, test, vi } from "vitest";

const unusedVariable = 1;

vi.mock("pg");

test("Has an expect that never runs", () => {
  const items: number[] = [];

  items.forEach((item) => {
    expect(item).toBe(2);
  });
});

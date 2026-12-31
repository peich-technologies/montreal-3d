import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const parsed = (name) => {
  const path = new URL(`./app/villeray/${name}`, import.meta.url);
  return ts.createSourceFile(name, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true);
};

// What an async function names stays in memory in Safari for as long as any function made in it does,
// also after its last use. `start` lasts for the whole visit, so it never gives an area, or the files
// it came from, a name of its own.
test("nothing that lasts holds on to the area a visit opened with", () => {
  const start = parsed("scene.ts").statements.find((s) => ts.isFunctionDeclaration(s) && s.name.text === "start");
  const named = start.body.statements
    .filter(ts.isVariableStatement)
    .flatMap((s) => s.declarationList.declarations)
    .filter((d) => /^(up(\[0\])?|filesOf\(.*\))$/s.test(d.initializer?.getText()))
    .map((d) => d.name.getText());
  assert.deepEqual(named, []);
});

// The rest of the city lasts as well, and with it all that the function which opens it was given.
test("whoever opens the rest of the city is given no area", () => {
  const given = [];
  const visit = (node, around) => {
    if (ts.isCallExpression(node) && node.expression.getText() === "openCity") given.push(...around);
    const inner = ts.isFunctionLike(node) && node.name?.getText() !== "start" ? [...around, ...node.parameters.map((p) => p.getText())] : around;
    ts.forEachChild(node, (child) => visit(child, inner));
  };
  visit(parsed("scene.ts"), []);
  assert.deepEqual(given, []);
});

// What a generator worked with stays as well, as long as a function made in it. The life in the streets
// lasts, so it is made outside of the generator that lays out the first streets, in the built page too.
test("the generator that sets up the traffic makes no function that keeps its first streets", () => {
  const { statements } = parsed("bustle/bustle.ts");
  const { body } = statements.find((s) => ts.isFunctionDeclaration(s) && s.name.text === "gathered");
  const apart = new Set(statements.filter(ts.isFunctionDeclaration).map((s) => s.name.text));
  const inside = [], folded = [];
  const visit = (node) => {
    if (ts.isFunctionLike(node)) inside.push(node.getText());
    if (ts.isCallExpression(node) && apart.has(node.expression.getText()) && !node.getFullText().includes("#__NOINLINE__")) folded.push(node.getText());
    ts.forEachChild(node, visit);
  };
  visit(body);
  assert.deepEqual({ inside, folded }, { inside: [], folded: [] });
});

// Safari also keeps the signal of an area that is gone, with every callback that still listens to it.
test("whoever cleans up after an area listens for its end only once", () => {
  const lasting = [];
  for (const name of readdirSync(new URL("./app/villeray/", import.meta.url), { recursive: true })) {
    if (!/\.tsx?$/.test(name)) continue;
    const visit = (node) => {
      if (ts.isCallExpression(node) && /\.addEventListener$/.test(node.expression.getText()) && node.arguments[0]?.getText() === '"abort"' && !/once: true/.test(node.arguments[2]?.getText() ?? ""))
        lasting.push(name);
      ts.forEachChild(node, visit);
    };
    visit(parsed(name));
  }
  assert.deepEqual(lasting, []);
});

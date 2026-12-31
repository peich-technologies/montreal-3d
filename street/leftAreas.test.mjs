import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

// A function that outlives the opening and names the area a visit opened with keeps all of that area
// in memory, also long after it was taken down. Such a function has to look among those that stand.
test("nothing that lasts holds on to the area a visit opened with", () => {
  const path = new URL("./app/villeray/scene.ts", import.meta.url);
  const source = ts.createSourceFile("scene.ts", readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true);
  const start = source.statements.find((s) => ts.isFunctionDeclaration(s) && s.name.text === "start");
  const names = start.body.statements
    .filter(ts.isVariableStatement)
    .flatMap((s) => s.declarationList.declarations)
    .filter((d) => /^(up|first)$/.test(d.initializer?.getText()))
    .map((d) => d.name.getText());
  // Its parts have no names of their own, which would hold on to them too.
  assert.deepEqual(names, ["[first]"]);
  const held = [];
  const visit = (node, inside) => {
    inside ||= ts.isFunctionLike(node);
    if (inside && ts.isIdentifier(node) && node.text === "first") {
      const { parent } = node;
      if (!((ts.isPropertyAccessExpression(parent) || ts.isPropertyAssignment(parent) || ts.isPropertySignature(parent)) && parent.name === node))
        held.push(`${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${node.text}`);
    }
    ts.forEachChild(node, (child) => visit(child, inside));
  };
  start.body.statements.forEach((s) => visit(s, false));
  assert.deepEqual(held, []);
});

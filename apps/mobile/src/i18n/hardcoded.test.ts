import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import ts from 'typescript';
import { expect, it } from 'vitest';

/** Screens only developers open. */
const DEV_ONLY = [/^app[\\/]dev[\\/]/, /^src[\\/]features[\\/]sharing[\\/]replay[\\/]/];
/** Shown as it is in both languages. */
const BRAND = new Set(['DevBus']);
/** Props whose strings people read or hear. */
const TEXT_PROPS = new Set([
  'accessibilityLabel',
  'accessibilityHint',
  'aria-label',
  'label',
  'title',
  'subtitle',
  'placeholder',
  'message',
  'detail',
  'text',
  'hint',
]);
const WORDS = /[A-Za-z\u0900-\u097F]{2,}/;

const root = join(__dirname, '..', '..');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' ? [] : sources(path);
    return /\.tsx$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

/** Strings that end up on screen: a branch of a ternary, a fallback, the expression itself. */
function shownStrings(node: ts.Node): ts.Node[] {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node];
  if (ts.isTemplateExpression(node)) {
    const fixed = [node.head.text, ...node.templateSpans.map((span) => span.literal.text)];
    return WORDS.test(fixed.join(' ')) ? [node] : [];
  }
  if (ts.isParenthesizedExpression(node)) return shownStrings(node.expression);
  if (ts.isConditionalExpression(node))
    return [...shownStrings(node.whenTrue), ...shownStrings(node.whenFalse)];
  if (
    ts.isBinaryExpression(node) &&
    [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(
      node.operatorToken.kind,
    )
  )
    return [...shownStrings(node.left), ...shownStrings(node.right)];
  return [];
}

function hardcoded(file: string) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found: string[] = [];
  const report = (node: ts.Node) => {
    const text = node.getText().trim();
    if (!WORDS.test(text) || BRAND.has(text.replace(/^['"`]|['"`]$/g, ''))) return;
    const { line } = source.getLineAndCharacterOfPosition(node.getStart());
    found.push(`${relative(root, file)}:${line + 1} ${text}`);
  };

  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) report(node);
    if (ts.isJsxExpression(node) && node.expression && !ts.isJsxAttribute(node.parent))
      shownStrings(node.expression).forEach(report);
    if (ts.isJsxAttribute(node) && TEXT_PROPS.has(node.name.getText()) && node.initializer) {
      const value = node.initializer;
      if (ts.isStringLiteral(value)) report(value);
      else if (ts.isJsxExpression(value) && value.expression)
        shownStrings(value.expression).forEach(report);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

it('shows no text that is not in en.json and hi.json', () => {
  const files = [...sources(join(root, 'app')), ...sources(join(root, 'src'))].filter(
    (file) => !DEV_ONLY.some((dev) => dev.test(relative(root, file))),
  );
  expect(files.length).toBeGreaterThan(50);
  expect(files.flatMap(hardcoded)).toEqual([]);
});

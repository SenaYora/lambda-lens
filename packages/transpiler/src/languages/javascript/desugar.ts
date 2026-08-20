import type {
  BlockStatement,
  Expression,
  FunctionDeclaration,
  Identifier,
  ModuleDeclaration,
  ObjectExpression,
  Pattern,
  Program,
  Statement,
  VariableDeclaration,
  WhileStatement,
} from 'acorn';

import { UnsupportedConstructError } from '../../diagnostics';
import {
  freeVariables,
  IrApp,
  IrBool,
  IrFix,
  IrGet,
  IrIf,
  IrInt,
  IrLam,
  type IrNode,
  IrObject,
  IrPrim,
  type IrProperty,
  IrVar,
  IrWhile,
  type PrimOp,
} from '../../ir';
import type { SourceSpan } from '../../provenance';

const BINARY_PRIMS: Partial<Record<string, PrimOp>> = {
  '+': 'add',
  '-': 'subtract',
  '*': 'multiply',
  '/': 'divide',
  '%': 'modulo',
  '**': 'exponent',
  '<': 'lesser',
  '<=': 'lesser-or-equal',
  '>': 'greater',
  '>=': 'greater-or-equal',
  '===': 'equals',
  '!==': 'not-equals',
};

const LOGICAL_PRIMS: Partial<Record<string, PrimOp>> = {
  '&&': 'and',
  '||': 'or',
};

/**
 * How a name in scope was bound. Only `let` accepts assignment; the kind
 * names the reason in the diagnostic for every other target. Entering a
 * function turns `let` and `parameter` into `outer`: a nested function
 * cannot mutate an enclosing binding — the desugaring is substitution,
 * which has no channel back out.
 */
type BindingKind = 'let' | 'const' | 'function' | 'parameter' | 'outer';

type Bindings = ReadonlyMap<string, BindingKind>;

interface Scope {
  readonly bindings: Bindings;
  /**
   * Names assigned by statements that can still run after the current
   * point — later in the scope, or anywhere in an enclosing loop body. A
   * function created here must not capture one: the closure would keep
   * the value it saw, where JavaScript's would see the mutation.
   */
  readonly assignedLater: ReadonlySet<string>;
}

/** The threaded loop-state binder; `#` keeps it out of the source namespace. */
const STATE = '#state';

const NONE: ReadonlySet<string> = new Set();

function union(
  a: ReadonlySet<string>,
  b: ReadonlySet<string>,
): ReadonlySet<string> {
  if (a.size === 0) return b;
  if (b.size === 0) return a;
  return new Set([...a, ...b]);
}

function spanOf(node: {
  readonly start: number;
  readonly end: number;
}): SourceSpan {
  return { start: node.start, end: node.end };
}

export function desugarProgram(program: Program): IrNode {
  const scope: Scope = { bindings: new Map(), assignedLater: NONE };
  return desugarStatements(program.body, 'program', spanOf(program), scope);
}

function desugarStatements(
  statements: readonly (Statement | ModuleDeclaration)[],
  tail: 'program' | 'block',
  enclosingSpan: SourceSpan,
  scope: Scope,
): IrNode {
  const [head, ...rest] = statements;
  if (head === undefined) {
    throw new UnsupportedConstructError(
      tail === 'program'
        ? 'program without a final result expression'
        : 'block body without a final return',
      enclosingSpan,
    );
  }
  const next = rest[0];
  if (next === undefined) return desugarTail(head, tail, scope);
  const here: Scope = {
    bindings: scope.bindings,
    assignedLater: union(collectAssignedTargets(rest), scope.assignedLater),
  };
  const bound = bindingStatement(head, here);
  if (bound) {
    return bound.wrap(
      desugarStatements(rest, tail, enclosingSpan, {
        bindings: bound.bindings,
        assignedLater: scope.assignedLater,
      }),
    );
  }
  switch (head.type) {
    case 'ReturnStatement':
      throw new UnsupportedConstructError(
        'unreachable code after return',
        spanOf(next),
      );
    case 'ExpressionStatement':
      throw new UnsupportedConstructError(
        'expression statement whose result is discarded',
        spanOf(head),
      );
    default:
      throw new UnsupportedConstructError(head.type, spanOf(head));
  }
}

function desugarTail(
  statement: Statement | ModuleDeclaration,
  tail: 'program' | 'block',
  scope: Scope,
): IrNode {
  const span = spanOf(statement);
  if (tail === 'program' && statement.type === 'ExpressionStatement') {
    return desugarExpression(statement.expression, scope);
  }
  if (tail === 'block' && statement.type === 'ReturnStatement') {
    if (!statement.argument) {
      throw new UnsupportedConstructError('return without a value', span);
    }
    return desugarExpression(statement.argument, scope);
  }
  const isBindingOrResult =
    statement.type === 'VariableDeclaration' ||
    statement.type === 'FunctionDeclaration' ||
    statement.type === 'WhileStatement' ||
    statement.type === 'ExpressionStatement';
  if (isBindingOrResult) {
    throw new UnsupportedConstructError(
      tail === 'program'
        ? 'program without a final result expression'
        : 'block body without a final return',
      span,
    );
  }
  throw new UnsupportedConstructError(statement.type, span);
}

interface BoundStatement {
  readonly bindings: Bindings;
  wrap(rest: IrNode): IrNode;
}

/**
 * A statement that binds or rebinds names and continues: declarations,
 * function declarations, assignments and while loops. Returns the
 * bindings the following statements see and how to wrap their IR; null
 * for anything else, which each caller rejects with its own diagnostic.
 */
function bindingStatement(
  statement: Statement | ModuleDeclaration,
  scope: Scope,
): BoundStatement | null {
  switch (statement.type) {
    case 'VariableDeclaration': {
      const bindings = declare(statement, scope);
      return {
        bindings,
        wrap: rest => bindDeclarators(statement, rest, scope),
      };
    }
    case 'FunctionDeclaration': {
      const bindings = new Map(scope.bindings).set(
        statement.id.name,
        'function',
      );
      const declared: Scope = { bindings, assignedLater: scope.assignedLater };
      return {
        bindings,
        wrap: rest => bindFunction(statement, rest, declared),
      };
    }
    case 'ExpressionStatement': {
      const assignment = desugarAssignment(statement.expression, scope);
      if (!assignment) return null;
      const span = spanOf(statement.expression);
      return {
        bindings: scope.bindings,
        wrap: rest =>
          IrApp(IrLam(assignment.name, rest, span), assignment.value, span),
      };
    }
    case 'WhileStatement':
      return {
        bindings: scope.bindings,
        wrap: rest => desugarWhile(statement, scope, rest),
      };
    default:
      return null;
  }
}

function declare(declaration: VariableDeclaration, scope: Scope): Bindings {
  const kind = declaration.kind;
  if (kind !== 'let' && kind !== 'const') {
    throw new UnsupportedConstructError(
      `${kind} declaration — use let or const`,
      spanOf(declaration),
    );
  }
  const bindings = new Map(scope.bindings);
  for (const declarator of declaration.declarations) {
    if (declarator.id.type !== 'Identifier') {
      throw new UnsupportedConstructError(
        'destructuring pattern',
        spanOf(declarator.id),
      );
    }
    if (!declarator.init) {
      throw new UnsupportedConstructError(
        `${kind} without an initializer`,
        spanOf(declarator),
      );
    }
    bindings.set(declarator.id.name, kind);
  }
  return bindings;
}

function bindDeclarators(
  declaration: VariableDeclaration,
  rest: IrNode,
  scope: Scope,
): IrNode {
  let result = rest;
  for (const declarator of [...declaration.declarations].reverse()) {
    if (declarator.id.type !== 'Identifier' || !declarator.init) {
      throw new UnsupportedConstructError(
        'destructuring pattern',
        spanOf(declarator),
      );
    }
    const span = spanOf(declarator);
    result = IrApp(
      IrLam(declarator.id.name, result, span),
      desugarExpression(declarator.init, scope),
      span,
    );
  }
  return result;
}

function bindFunction(
  declaration: FunctionDeclaration,
  rest: IrNode,
  scope: Scope,
): IrNode {
  if (declaration.async) {
    throw new UnsupportedConstructError('async function', spanOf(declaration));
  }
  if (declaration.generator) {
    throw new UnsupportedConstructError(
      'generator function',
      spanOf(declaration),
    );
  }
  const span = spanOf(declaration);
  const fn = desugarFunctionLike(
    declaration.params,
    declaration.body,
    span,
    scope,
  );
  const name = declaration.id.name;
  const recursive = freeVariables(fn).some(variable => variable.name === name);
  return IrApp(
    IrLam(name, rest, span),
    recursive ? IrFix(name, fn, span) : fn,
    span,
  );
}

function checkAssignable(name: string, scope: Scope, span: SourceSpan): void {
  switch (scope.bindings.get(name)) {
    case 'let':
      return;
    case 'const':
      throw new UnsupportedConstructError(
        `assignment to ${name}, a const — declare it with let`,
        span,
      );
    case 'parameter':
      throw new UnsupportedConstructError(
        `assignment to ${name}, a parameter — only let bindings are mutable`,
        span,
      );
    case 'function':
      throw new UnsupportedConstructError(
        `assignment to ${name}, a function declaration`,
        span,
      );
    case 'outer':
      throw new UnsupportedConstructError(
        `assignment to ${name} from a nested function — mutation across a function boundary has no encoding`,
        span,
      );
    case undefined:
      throw new UnsupportedConstructError(
        `assignment to ${name}, which is not declared`,
        span,
      );
  }
}

/**
 * An assignment or update statement's target and new value, or null if
 * the expression is not one. `x += e` is `x = x + e`; `x++` and `x--`
 * are `x = x ± 1` — their result is discarded, so pre and post agree.
 */
function desugarAssignment(
  expression: Expression,
  scope: Scope,
): { readonly name: string; readonly value: IrNode } | null {
  const span = spanOf(expression);
  if (expression.type === 'AssignmentExpression') {
    if (expression.left.type !== 'Identifier') {
      throw new UnsupportedConstructError(
        expression.left.type === 'MemberExpression'
          ? 'assignment to a property — objects are immutable records'
          : 'destructuring assignment',
        spanOf(expression.left),
      );
    }
    const name = expression.left.name;
    checkAssignable(name, scope, spanOf(expression.left));
    if (expression.operator === '=') {
      return { name, value: desugarExpression(expression.right, scope) };
    }
    const op =
      BINARY_PRIMS[expression.operator.slice(0, -1)] ??
      LOGICAL_PRIMS[expression.operator.slice(0, -1)];
    if (!op) {
      throw new UnsupportedConstructError(
        `${expression.operator} assignment`,
        span,
      );
    }
    return {
      name,
      value: IrApp(
        IrApp(IrPrim(op, span), IrVar(name, spanOf(expression.left)), {
          start: expression.start,
          end: expression.left.end,
        }),
        desugarExpression(expression.right, scope),
        span,
      ),
    };
  }
  if (expression.type === 'UpdateExpression') {
    if (expression.argument.type !== 'Identifier') {
      throw new UnsupportedConstructError(
        `${expression.operator} on a property`,
        spanOf(expression.argument),
      );
    }
    const name = expression.argument.name;
    checkAssignable(name, scope, spanOf(expression.argument));
    const op: PrimOp = expression.operator === '++' ? 'add' : 'subtract';
    return {
      name,
      value: IrApp(
        IrApp(IrPrim(op, span), IrVar(name, spanOf(expression.argument)), span),
        IrInt(1, span),
        span,
      ),
    };
  }
  return null;
}

function assignmentTarget(
  expression: Expression,
): { readonly name: string; readonly span: SourceSpan } | null {
  if (
    expression.type === 'AssignmentExpression' &&
    expression.left.type === 'Identifier'
  ) {
    return { name: expression.left.name, span: spanOf(expression.left) };
  }
  if (
    expression.type === 'UpdateExpression' &&
    expression.argument.type === 'Identifier'
  ) {
    return {
      name: expression.argument.name,
      span: spanOf(expression.argument),
    };
  }
  return null;
}

/** Every name a run of these statements can assign, loop bodies included. */
function collectAssignedTargets(
  statements: readonly (Statement | ModuleDeclaration)[],
  out = new Set<string>(),
): Set<string> {
  for (const statement of statements) {
    if (statement.type === 'ExpressionStatement') {
      const target = assignmentTarget(statement.expression);
      if (target) out.add(target.name);
    } else if (statement.type === 'WhileStatement') {
      collectAssignedTargets(loopBodyStatements(statement), out);
    }
  }
  return out;
}

function loopBodyStatements(statement: WhileStatement): readonly Statement[] {
  if (statement.body.type === 'BlockStatement') return statement.body.body;
  if (statement.body.type === 'EmptyStatement') return [];
  return [statement.body];
}

/**
 * The loop's state: every variable the body assigns from an enclosing
 * scope, in first-assignment order. Variables declared inside the body
 * are per-iteration locals, not state; assignments in nested loops
 * thread through both. Rejects assignment before a body-local
 * declaration, which JavaScript answers with a temporal-dead-zone error.
 */
function loopStateNames(
  statements: readonly Statement[],
  scope: Scope,
): readonly string[] {
  const names: string[] = [];
  const visit = (
    list: readonly Statement[],
    outerLocals: ReadonlySet<string>,
  ): void => {
    const locals = new Set<string>();
    for (const statement of list) {
      if (statement.type !== 'VariableDeclaration') continue;
      for (const declarator of statement.declarations) {
        if (declarator.id.type === 'Identifier') locals.add(declarator.id.name);
      }
    }
    const declared = new Set<string>();
    for (const statement of list) {
      if (statement.type === 'VariableDeclaration') {
        for (const declarator of statement.declarations) {
          if (declarator.id.type === 'Identifier') {
            declared.add(declarator.id.name);
          }
        }
        continue;
      }
      if (statement.type === 'ExpressionStatement') {
        const target = assignmentTarget(statement.expression);
        if (!target) continue;
        if (locals.has(target.name)) {
          if (!declared.has(target.name)) {
            throw new UnsupportedConstructError(
              `assignment to ${target.name} before its declaration`,
              target.span,
            );
          }
          continue;
        }
        if (outerLocals.has(target.name)) continue;
        checkAssignable(target.name, scope, target.span);
        if (!names.includes(target.name)) names.push(target.name);
        continue;
      }
      if (statement.type === 'WhileStatement') {
        visit(loopBodyStatements(statement), union(outerLocals, locals));
      }
    }
  };
  visit(statements, NONE);
  return names;
}

/**
 * A while loop is core's WHILE over the variables the body assigns,
 * threaded as state: one variable rides bare, several ride as a record
 * object. The condition and body become functions of the state, and the
 * statements after the loop are rebound to what the loop returns.
 */
function desugarWhile(
  statement: WhileStatement,
  scope: Scope,
  rest: IrNode,
): IrNode {
  const span = spanOf(statement);
  const statements = loopBodyStatements(statement);
  const names = loopStateNames(statements, scope);
  const bodyScope: Scope = {
    bindings: scope.bindings,
    assignedLater: union(
      collectAssignedTargets(statements),
      scope.assignedLater,
    ),
  };
  if (names.length === 0) {
    // Walk the body anyway: an unsupported statement in it has a more
    // specific diagnostic than the loop's inability to progress.
    desugarLoopBody(statements, bodyScope, IrBool(false, span));
    throw new UnsupportedConstructError(
      'while whose body assigns no variable — the loop can never progress',
      span,
    );
  }
  const test = desugarExpression(statement.test, bodyScope);
  const testSpan = spanOf(statement.test);
  const bodySpan = spanOf(statement.body);
  const [single] = names;
  if (single !== undefined && names.length === 1) {
    return IrApp(
      IrLam(single, rest, span),
      IrWhile(
        IrLam(single, test, testSpan),
        IrLam(
          single,
          desugarLoopBody(statements, bodyScope, IrVar(single, span)),
          bodySpan,
        ),
        IrVar(single, span),
        span,
      ),
      span,
    );
  }
  const pack = (): IrNode =>
    IrObject(
      names.map((name): IrProperty => ({
        name,
        value: IrVar(name, span),
        method: false,
        span,
      })),
      span,
    );
  const unpack = (inner: IrNode): IrNode =>
    names.reduceRight(
      (acc, name) =>
        IrApp(
          IrLam(name, acc, span),
          IrGet(IrVar(STATE, span), name, span),
          span,
        ),
      inner,
    );
  return IrApp(
    IrLam(STATE, unpack(rest), span),
    IrWhile(
      IrLam(STATE, unpack(test), testSpan),
      IrLam(
        STATE,
        unpack(desugarLoopBody(statements, bodyScope, pack())),
        bodySpan,
      ),
      pack(),
      span,
    ),
    span,
  );
}

function desugarLoopBody(
  statements: readonly Statement[],
  scope: Scope,
  final: IrNode,
): IrNode {
  const [head, ...rest] = statements;
  if (head === undefined) return final;
  const bound = bindingStatement(head, scope);
  if (bound) {
    return bound.wrap(
      desugarLoopBody(
        rest,
        { bindings: bound.bindings, assignedLater: scope.assignedLater },
        final,
      ),
    );
  }
  const span = spanOf(head);
  switch (head.type) {
    case 'ReturnStatement':
      throw new UnsupportedConstructError('return inside a while body', span);
    case 'IfStatement':
      throw new UnsupportedConstructError(
        'if statement inside a while body — assign a ternary instead',
        span,
      );
    case 'BreakStatement':
      throw new UnsupportedConstructError(
        'break — fold the exit into the while condition',
        span,
      );
    case 'ContinueStatement':
      throw new UnsupportedConstructError('continue', span);
    case 'ExpressionStatement':
      throw new UnsupportedConstructError(
        'expression statement whose result is discarded',
        span,
      );
    default:
      throw new UnsupportedConstructError(head.type, span);
  }
}

function enclose(bindings: Bindings): Map<string, BindingKind> {
  const out = new Map<string, BindingKind>();
  for (const [name, kind] of bindings) {
    out.set(name, kind === 'let' || kind === 'parameter' ? 'outer' : kind);
  }
  return out;
}

function desugarFunctionLike(
  params: readonly Pattern[],
  body: Expression | BlockStatement,
  wholeSpan: SourceSpan,
  outer: Scope,
): IrNode {
  if (params.length === 0) {
    throw new UnsupportedConstructError('zero-parameter function', wholeSpan);
  }
  const names: Identifier[] = params.map(param => {
    if (param.type === 'Identifier') return param;
    const construct =
      param.type === 'AssignmentPattern'
        ? 'default parameter value'
        : param.type === 'RestElement'
          ? 'rest parameter'
          : 'destructuring pattern';
    throw new UnsupportedConstructError(construct, spanOf(param));
  });
  const bindings = enclose(outer.bindings);
  for (const name of names) bindings.set(name.name, 'parameter');
  const scope: Scope = { bindings, assignedLater: NONE };
  const bodyIr =
    body.type === 'BlockStatement'
      ? desugarStatements(body.body, 'block', spanOf(body), scope)
      : desugarExpression(body, scope);
  const fn = names.reduceRight<IrNode>(
    (result, name, index) =>
      IrLam(
        name.name,
        result,
        index === 0 ? wholeSpan : { start: name.start, end: wholeSpan.end },
      ),
    bodyIr,
  );
  for (const variable of freeVariables(fn)) {
    if (outer.assignedLater.has(variable.name)) {
      throw new UnsupportedConstructError(
        `closure over ${variable.name}, which is assigned later — the closure would keep the old value where JavaScript sees the new one`,
        variable.span,
      );
    }
  }
  return fn;
}

function desugarExpression(node: Expression, scope: Scope): IrNode {
  const span = spanOf(node);
  switch (node.type) {
    case 'Identifier':
      return IrVar(node.name, span);
    case 'Literal': {
      const { value } = node;
      if (typeof value === 'boolean') return IrBool(value, span);
      if (typeof value === 'number') {
        if (Number.isSafeInteger(value)) return IrInt(value, span);
        throw new UnsupportedConstructError(
          `non-integer literal ${node.raw ?? String(value)}`,
          span,
        );
      }
      if (node.regex)
        throw new UnsupportedConstructError('regular expression literal', span);
      if (node.bigint !== undefined)
        throw new UnsupportedConstructError('bigint literal', span);
      if (typeof value === 'string')
        throw new UnsupportedConstructError('string literal', span);
      throw new UnsupportedConstructError('null', span);
    }
    case 'ArrowFunctionExpression': {
      if (node.async)
        throw new UnsupportedConstructError('async arrow function', span);
      return desugarFunctionLike(node.params, node.body, span, scope);
    }
    case 'FunctionExpression':
      throw new UnsupportedConstructError(
        'function expression — use an arrow function or a function declaration',
        span,
      );
    case 'CallExpression': {
      if (node.optional)
        throw new UnsupportedConstructError('optional call', span);
      if (node.callee.type === 'Super') {
        throw new UnsupportedConstructError('super call', span);
      }
      if (node.arguments.length === 0) {
        throw new UnsupportedConstructError('zero-argument call', span);
      }
      let result = desugarExpression(node.callee, scope);
      node.arguments.forEach((argument, index) => {
        if (argument.type === 'SpreadElement') {
          throw new UnsupportedConstructError(
            'spread argument',
            spanOf(argument),
          );
        }
        const appSpan =
          index === node.arguments.length - 1
            ? span
            : { start: node.start, end: argument.end };
        result = IrApp(result, desugarExpression(argument, scope), appSpan);
      });
      return result;
    }
    case 'UnaryExpression': {
      if (node.operator === '!') {
        return IrApp(
          IrPrim('not', span),
          desugarExpression(node.argument, scope),
          span,
        );
      }
      if (node.operator === '-') {
        const argument = node.argument;
        if (
          argument.type === 'Literal' &&
          typeof argument.value === 'number' &&
          Number.isSafeInteger(argument.value)
        ) {
          return IrInt(-argument.value, span);
        }
        return IrApp(
          IrPrim('negate', span),
          desugarExpression(node.argument, scope),
          span,
        );
      }
      throw new UnsupportedConstructError(`unary ${node.operator}`, span);
    }
    case 'BinaryExpression': {
      if (node.operator === '==' || node.operator === '!=') {
        throw new UnsupportedConstructError(
          `${node.operator} — use ${node.operator === '==' ? '===' : '!=='}`,
          span,
        );
      }
      const op = BINARY_PRIMS[node.operator];
      if (!op)
        throw new UnsupportedConstructError(`${node.operator} operator`, span);
      if (node.left.type === 'PrivateIdentifier') {
        throw new UnsupportedConstructError(
          'private identifier',
          spanOf(node.left),
        );
      }
      return IrApp(
        IrApp(IrPrim(op, span), desugarExpression(node.left, scope), {
          start: node.start,
          end: node.left.end,
        }),
        desugarExpression(node.right, scope),
        span,
      );
    }
    case 'LogicalExpression': {
      const op = LOGICAL_PRIMS[node.operator];
      if (!op)
        throw new UnsupportedConstructError(`${node.operator} operator`, span);
      return IrApp(
        IrApp(IrPrim(op, span), desugarExpression(node.left, scope), {
          start: node.start,
          end: node.left.end,
        }),
        desugarExpression(node.right, scope),
        span,
      );
    }
    case 'ConditionalExpression':
      return IrIf(
        desugarExpression(node.test, scope),
        desugarExpression(node.consequent, scope),
        desugarExpression(node.alternate, scope),
        span,
      );
    // `this` desugars to a plain variable; only a shorthand method binds
    // it (via its λthis pre-method), so an arrow keeps the enclosing
    // method's `this` — JS's lexical rule for free. A `this` no method
    // encloses stays free and is rejected after desugaring.
    case 'ThisExpression':
      return IrVar('this', span);
    case 'ChainExpression':
      throw new UnsupportedConstructError('optional chaining', span);
    case 'ObjectExpression':
      return desugarObject(node, scope);
    case 'MemberExpression': {
      if (node.optional) {
        throw new UnsupportedConstructError('optional member access', span);
      }
      if (node.object.type === 'Super') {
        throw new UnsupportedConstructError('super', span);
      }
      if (node.computed) {
        throw new UnsupportedConstructError(
          'computed property access — property names must be static',
          span,
        );
      }
      if (node.property.type !== 'Identifier') {
        throw new UnsupportedConstructError(
          'private field',
          spanOf(node.property),
        );
      }
      return IrGet(
        desugarExpression(node.object, scope),
        node.property.name,
        span,
      );
    }
    case 'AssignmentExpression':
      throw new UnsupportedConstructError(
        'assignment used as an expression — an assignment must be its own statement',
        span,
      );
    case 'UpdateExpression':
      throw new UnsupportedConstructError(
        `${node.operator} used as an expression — it must be its own statement`,
        span,
      );
    default:
      throw new UnsupportedConstructError(node.type, span);
  }
}

function desugarObject(node: ObjectExpression, scope: Scope): IrNode {
  const properties: IrProperty[] = [];
  const seen = new Set<string>();
  for (const property of node.properties) {
    if (property.type === 'SpreadElement') {
      throw new UnsupportedConstructError('object spread', spanOf(property));
    }
    if (property.kind !== 'init') {
      throw new UnsupportedConstructError(
        `${property.kind === 'get' ? 'getter' : 'setter'} property`,
        spanOf(property),
      );
    }
    if (property.computed || property.key.type !== 'Identifier') {
      throw new UnsupportedConstructError(
        'non-identifier property key',
        spanOf(property.key),
      );
    }
    const name = property.key.name;
    if (seen.has(name)) {
      throw new UnsupportedConstructError(
        `duplicate property ${name}`,
        spanOf(property),
      );
    }
    seen.add(name);
    const propertySpan = spanOf(property);
    if (property.method) {
      if (property.value.type !== 'FunctionExpression') {
        throw new UnsupportedConstructError(
          property.value.type,
          spanOf(property.value),
        );
      }
      if (property.value.async) {
        throw new UnsupportedConstructError('async method', propertySpan);
      }
      if (property.value.generator) {
        throw new UnsupportedConstructError('generator method', propertySpan);
      }
      if (property.value.params.length === 0) {
        throw new UnsupportedConstructError(
          'zero-parameter method',
          propertySpan,
        );
      }
      const fn = desugarFunctionLike(
        property.value.params,
        property.value.body,
        propertySpan,
        scope,
      );
      properties.push({
        name,
        value: IrLam('this', fn, propertySpan),
        method: true,
        span: propertySpan,
      });
      continue;
    }
    const { value } = property;
    if (value.type === 'FunctionExpression') {
      throw new UnsupportedConstructError(
        'function expression — use an arrow function or a shorthand method',
        spanOf(value),
      );
    }
    properties.push({
      name,
      value: desugarExpression(value, scope),
      method: false,
      span: propertySpan,
    });
  }
  return IrObject(properties, spanOf(node));
}

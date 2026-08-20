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

function spanOf(node: {
  readonly start: number;
  readonly end: number;
}): SourceSpan {
  return { start: node.start, end: node.end };
}

export function desugarProgram(program: Program): IrNode {
  return desugarStatements(program.body, 'program', spanOf(program));
}

function desugarStatements(
  statements: readonly (Statement | ModuleDeclaration)[],
  tail: 'program' | 'block',
  enclosingSpan: SourceSpan,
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
  if (next === undefined) return desugarTail(head, tail);
  switch (head.type) {
    case 'VariableDeclaration':
      return bindDeclarators(
        head,
        desugarStatements(rest, tail, enclosingSpan),
      );
    case 'FunctionDeclaration':
      return bindFunction(head, desugarStatements(rest, tail, enclosingSpan));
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
): IrNode {
  const span = spanOf(statement);
  if (tail === 'program' && statement.type === 'ExpressionStatement') {
    return desugarExpression(statement.expression);
  }
  if (tail === 'block' && statement.type === 'ReturnStatement') {
    if (!statement.argument) {
      throw new UnsupportedConstructError('return without a value', span);
    }
    return desugarExpression(statement.argument);
  }
  const isBindingOrResult =
    statement.type === 'VariableDeclaration' ||
    statement.type === 'FunctionDeclaration' ||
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

function bindDeclarators(
  declaration: VariableDeclaration,
  rest: IrNode,
): IrNode {
  if (declaration.kind !== 'const') {
    throw new UnsupportedConstructError(
      `${declaration.kind} declaration`,
      spanOf(declaration),
    );
  }
  let result = rest;
  for (const declarator of [...declaration.declarations].reverse()) {
    if (declarator.id.type !== 'Identifier') {
      throw new UnsupportedConstructError(
        'destructuring pattern',
        spanOf(declarator.id),
      );
    }
    if (!declarator.init) {
      throw new UnsupportedConstructError(
        'const without an initializer',
        spanOf(declarator),
      );
    }
    const span = spanOf(declarator);
    result = IrApp(
      IrLam(declarator.id.name, result, span),
      desugarExpression(declarator.init),
      span,
    );
  }
  return result;
}

function bindFunction(declaration: FunctionDeclaration, rest: IrNode): IrNode {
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
  const fn = desugarFunctionLike(declaration.params, declaration.body, span);
  const name = declaration.id.name;
  const recursive = freeVariables(fn).some(variable => variable.name === name);
  return IrApp(
    IrLam(name, rest, span),
    recursive ? IrFix(name, fn, span) : fn,
    span,
  );
}

function desugarFunctionLike(
  params: readonly Pattern[],
  body: Expression | BlockStatement,
  wholeSpan: SourceSpan,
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
  const bodyIr =
    body.type === 'BlockStatement'
      ? desugarStatements(body.body, 'block', spanOf(body))
      : desugarExpression(body);
  return names.reduceRight<IrNode>(
    (result, name, index) =>
      IrLam(
        name.name,
        result,
        index === 0 ? wholeSpan : { start: name.start, end: wholeSpan.end },
      ),
    bodyIr,
  );
}

function desugarExpression(node: Expression): IrNode {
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
      return desugarFunctionLike(node.params, node.body, span);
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
      let result = desugarExpression(node.callee);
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
        result = IrApp(result, desugarExpression(argument), appSpan);
      });
      return result;
    }
    case 'UnaryExpression': {
      if (node.operator === '!') {
        return IrApp(
          IrPrim('not', span),
          desugarExpression(node.argument),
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
          desugarExpression(node.argument),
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
        IrApp(IrPrim(op, span), desugarExpression(node.left), {
          start: node.start,
          end: node.left.end,
        }),
        desugarExpression(node.right),
        span,
      );
    }
    case 'LogicalExpression': {
      const op = LOGICAL_PRIMS[node.operator];
      if (!op)
        throw new UnsupportedConstructError(`${node.operator} operator`, span);
      return IrApp(
        IrApp(IrPrim(op, span), desugarExpression(node.left), {
          start: node.start,
          end: node.left.end,
        }),
        desugarExpression(node.right),
        span,
      );
    }
    case 'ConditionalExpression':
      return IrIf(
        desugarExpression(node.test),
        desugarExpression(node.consequent),
        desugarExpression(node.alternate),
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
      return desugarObject(node);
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
      return IrGet(desugarExpression(node.object), node.property.name, span);
    }
    default:
      throw new UnsupportedConstructError(node.type, span);
  }
}

function desugarObject(node: ObjectExpression): IrNode {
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
      value: desugarExpression(value),
      method: false,
      span: propertySpan,
    });
  }
  return IrObject(properties, spanOf(node));
}

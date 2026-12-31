/**
 * Evaluates JsonLogic expressions used in V2 Survey JSONs:
 * - Page/Field `visibleIf`
 * - `validations` rules (BLOCK / WARN)
 * - `calculated` field expressions (`reduce`, `if`, arithmetic)
 */
export function evaluateJsonLogic(rule: any, data: Record<string, any>): any {
  if (rule === null || rule === undefined || typeof rule !== 'object') {
    return rule;
  }

  if (Array.isArray(rule)) {
    return rule.map((item) => evaluateJsonLogic(item, data));
  }

  const operators = Object.keys(rule);
  if (operators.length === 0) return rule;

  const op = operators[0];
  const args = rule[op];

  // Variable lookup (supports dot paths like "current.member_in_school")
  if (op === 'var') {
    const path = Array.isArray(args) ? args[0] : args;
    const defaultVal = Array.isArray(args) && args.length > 1 ? args[1] : undefined;
    if (path === '' || path === null || path === undefined) return data;

    const parts = String(path).split('.');
    let current: any = data;
    for (const part of parts) {
      if (current === null || current === undefined) return defaultVal;
      current = current[part];
    }
    return current === undefined ? defaultVal : current;
  }

  if (op === 'missing') {
    const keys = Array.isArray(args) ? args : [args];
    const missingKeys = keys.filter((k) => {
      const val = evaluateJsonLogic({ var: k }, data);
      return val === undefined || val === null || val === '' || (Array.isArray(val) && val.length === 0);
    });
    return missingKeys.length > 0;
  }

  if (op === 'if' || op === '?:') {
    const arr = Array.isArray(args) ? args : [args];
    for (let i = 0; i < arr.length - 1; i += 2) {
      if (Boolean(evaluateJsonLogic(arr[i], data))) {
        return evaluateJsonLogic(arr[i + 1], data);
      }
    }
    return arr.length % 2 === 1 ? evaluateJsonLogic(arr[arr.length - 1], data) : null;
  }

  if (op === 'and') {
    const arr = Array.isArray(args) ? args : [args];
    let last: any = true;
    for (const item of arr) {
      last = evaluateJsonLogic(item, data);
      if (!last) return false;
    }
    return Boolean(last);
  }

  if (op === 'or') {
    const arr = Array.isArray(args) ? args : [args];
    for (const item of arr) {
      const res = evaluateJsonLogic(item, data);
      if (res) return true;
    }
    return false;
  }

  if (op === '!' || op === 'not') {
    const val = Array.isArray(args) ? args[0] : args;
    return !Boolean(evaluateJsonLogic(val, data));
  }

  if (op === 'len') {
    const target = Array.isArray(args) ? args[0] : args;
    const val = evaluateJsonLogic(target, data);
    if (Array.isArray(val) || typeof val === 'string') return val.length;
    return 0;
  }

  if (op === 'in') {
    const [needleRaw, haystackRaw] = Array.isArray(args) ? args : [args, []];
    const needle = evaluateJsonLogic(needleRaw, data);
    const haystack = evaluateJsonLogic(haystackRaw, data);
    if (Array.isArray(haystack)) return haystack.includes(needle);
    if (typeof haystack === 'string') return haystack.includes(String(needle));
    return false;
  }

  if (op === 'reduce') {
    const [listExpr, iterExpr, initExpr] = Array.isArray(args) ? args : [];
    const list = evaluateJsonLogic(listExpr, data);
    let accumulator = evaluateJsonLogic(initExpr, data);
    if (!Array.isArray(list)) return accumulator;

    for (const current of list) {
      accumulator = evaluateJsonLogic(iterExpr, {
        ...data,
        accumulator,
        current,
      });
    }
    return accumulator;
  }

  // Binary & Comparison Operators
  const evalPair = () => {
    const [aRaw, bRaw] = Array.isArray(args) ? args : [args, undefined];
    return [evaluateJsonLogic(aRaw, data), evaluateJsonLogic(bRaw, data)];
  };

  switch (op) {
    case '==': {
      const [a, b] = evalPair();
      // eslint-disable-next-line eqeqeq
      return a == b;
    }
    case '===': {
      const [a, b] = evalPair();
      return a === b;
    }
    case '!=': {
      const [a, b] = evalPair();
      // eslint-disable-next-line eqeqeq
      return a != b;
    }
    case '!==': {
      const [a, b] = evalPair();
      return a !== b;
    }
    case '<': {
      const [a, b] = evalPair();
      if (a === undefined || a === null || a === '' || b === undefined || b === null || b === '') {
        return false;
      }
      const numA = Number(a);
      const numB = Number(b);
      return !Number.isNaN(numA) && !Number.isNaN(numB) ? numA < numB : a < b;
    }
    case '<=': {
      const [a, b] = evalPair();
      if (a === undefined || a === null || a === '' || b === undefined || b === null || b === '') {
        return false;
      }
      return Number(a) <= Number(b);
    }
    case '>': {
      const [a, b] = evalPair();
      if (a === undefined || a === null || a === '' || b === undefined || b === null || b === '') {
        return false;
      }
      return Number(a) > Number(b);
    }
    case '>=': {
      const [a, b] = evalPair();
      if (a === undefined || a === null || a === '' || b === undefined || b === null || b === '') {
        return false;
      }
      return Number(a) >= Number(b);
    }
    case '+': {
      const arr = Array.isArray(args) ? args : [args];
      return arr.reduce((sum, item) => sum + Number(evaluateJsonLogic(item, data) || 0), 0);
    }
    case '-': {
      const [a, b] = evalPair();
      return b === undefined ? -Number(a || 0) : Number(a || 0) - Number(b || 0);
    }
    case '*': {
      const arr = Array.isArray(args) ? args : [args];
      return arr.reduce((prod, item) => prod * Number(evaluateJsonLogic(item, data) || 0), 1);
    }
    case '/': {
      const [a, b] = evalPair();
      const denom = Number(b || 0);
      return denom === 0 ? null : Number(a || 0) / denom;
    }
    default:
      return null;
  }
}

/** Resolves relative date objects like { ref: "today", offsetDays: -7 } into YYYY-MM-DD */
export function resolveRelativeDate(dateSpec: any): string | undefined {
  if (!dateSpec) return undefined;
  if (typeof dateSpec === 'string') return dateSpec;

  if (typeof dateSpec === 'object' && dateSpec.ref === 'today') {
    const d = new Date();
    const offset = Number(dateSpec.offsetDays || 0);
    d.setDate(d.getDate() + offset);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  return undefined;
}
import { bucketOf } from './bucket.js';

// One rule: { enabled, percent?, plans? }
export function evaluate(flag, rule, user = {}) {
  if (!rule.enabled) return false;
  if (rule.plans && !rule.plans.includes(user.plan)) return false;
  if (rule.percent === undefined || rule.percent >= 100) return true;
  if (user.id === undefined) return false;
  return bucketOf(flag, user.id) < rule.percent;
}

export function checkRules(rules) {
  if (rules === null || typeof rules !== 'object' || Array.isArray(rules)) {
    throw new TypeError('rules must be an object of flag name to rule');
  }
  for (const [flag, rule] of Object.entries(rules)) {
    if (typeof rule?.enabled !== 'boolean') throw new TypeError(`rule "${flag}": enabled must be true or false`);
    if (rule.percent !== undefined && !(rule.percent >= 0 && rule.percent <= 100)) {
      throw new TypeError(`rule "${flag}": percent must be between 0 and 100`);
    }
    if (rule.plans !== undefined && !Array.isArray(rule.plans)) {
      throw new TypeError(`rule "${flag}": plans must be a list`);
    }
  }
  return new Map(Object.entries(rules));
}

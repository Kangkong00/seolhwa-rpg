// 숫자 글자: 1,000이 넘으면 쉼표(docs/spec/feedback_1022.md 8). 소수는 반올림
export function formatNum(n) {
  return Math.round(n).toLocaleString('en-US');
}

// 비율 → 퍼센트 숫자(소수 한 자리까지, 0이면 뺌): 0.084 → 8.4, 0.08 → 8
export const pct1 = (v) => Math.round(v * 1000) / 10;

// 소수 한 자리까지(다듬은 방어력 10.5)
export const num1 = (v) => (Math.round(v * 10) / 10).toLocaleString('en-US');

// 대한민국 관공서 공휴일 계산
// 근거: 「관공서의 공휴일에 관한 규정」(2026. 4. 30. 개정, 노동절·제헌절 추가),
//       우주항공청 「2027년 월력요항」(대체공휴일 적용 사례)
// 음력 명절(설날·부처님오신날·추석)은 폰의 한국 음력(단기력) 달력으로 계산하고,
// 그 기능이 없는 폰을 위해 2025~2032년 날짜를 아래 표에 함께 둡니다.
// 선거일·임시공휴일은 미리 알 수 없으므로 EXTRA에 직접 추가합니다.
(function () {
  'use strict';

  const pad = n => String(n).padStart(2, '0');
  const key = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

  // 선거일·임시공휴일 (확정된 것만)
  const EXTRA = {
    '2025-01-27': '임시공휴일',
    '2025-06-03': '대통령선거',
    '2026-06-03': '지방선거',
  };

  // 음력 명절 양력 날짜 [설날, 부처님오신날, 추석] — Intl 계산이 안 될 때 사용
  const LUNAR_TABLE = {
    2025: ['01-29', '05-05', '10-06'],
    2026: ['02-17', '05-24', '09-25'],
    2027: ['02-07', '05-13', '09-15'],
    2028: ['01-27', '05-02', '10-03'],
    2029: ['02-13', '05-20', '09-22'],
    2030: ['02-03', '05-09', '09-12'],
    2031: ['01-23', '05-28', '10-01'],
    2032: ['02-11', '05-16', '09-19'],
  };

  // 폰의 한국 음력 달력으로 [설날, 부처님오신날, 추석] 양력 날짜 찾기
  function lunarByIntl(year) {
    let fmt;
    try {
      fmt = new Intl.DateTimeFormat('en-u-ca-dangi', { month: 'numeric', day: 'numeric', timeZone: 'UTC' });
      if (fmt.resolvedOptions().calendar !== 'dangi') return null;
    } catch (e) { return null; }
    const want = { '1-1': 0, '4-8': 1, '8-15': 2 };
    const out = [];
    for (let t = Date.UTC(year, 0, 1); t < Date.UTC(year + 1, 0, 1); t += 864e5) {
      const parts = fmt.formatToParts(new Date(t));
      const m = parts.find(p => p.type === 'month').value;
      const d = parts.find(p => p.type === 'day').value;
      if (!/^\d+$/.test(m)) continue; // 윤달 제외
      const i = want[`${+m}-${+d}`];
      if (i !== undefined && out[i] === undefined) {
        const dt = new Date(t);
        out[i] = `${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
      }
    }
    return out.length === 3 && out.every(Boolean) ? out : null;
  }

  function lunarDates(year) {
    return LUNAR_TABLE[year] || lunarByIntl(year);
  }

  const cache = {};

  // 해당 연도의 공휴일 { 'YYYY-MM-DD': '이름' }
  function holidaysOf(year) {
    if (cache[year]) return cache[year];
    const base = {};        // 날짜 → [이름...]
    const subRule = [];     // 대체공휴일 검사 대상 [{dates, kind}]
    const add = (k, name) => { (base[k] = base[k] || []).push(name); };
    const dateOf = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
    const shift = (k, n) => { const t = dateOf(k); t.setDate(t.getDate() + n); return key(t.getFullYear(), t.getMonth() + 1, t.getDate()); };

    // 양력 공휴일. sub: 'weekend' = 토·일과 겹치면 대체, 'all' = 토·일·다른 공휴일과 겹치면 대체
    const fixed = [
      ['01-01', '신정', null],
      ['03-01', '삼일절', 'weekend'],
      ['05-01', '노동절', 'weekend', 2026],
      ['05-05', '어린이날', 'all'],
      ['06-06', '현충일', null],
      ['07-17', '제헌절', 'weekend', 2026],
      ['08-15', '광복절', 'weekend'],
      ['10-03', '개천절', 'weekend'],
      ['10-09', '한글날', 'weekend'],
      ['12-25', '성탄절', 'weekend'],
    ];
    for (const [md, name, sub, since] of fixed) {
      if (since && year < since) continue;
      const k = `${year}-${md}`;
      add(k, name);
      if (sub) subRule.push({ dates: [k], kind: sub });
    }

    const lunar = lunarDates(year);
    if (lunar) {
      const [seol, buddha, chuseok] = lunar.map(md => `${year}-${md}`);
      for (const [mid, name] of [[seol, '설날'], [chuseok, '추석']]) {
        const block = [shift(mid, -1), mid, shift(mid, 1)];
        block.forEach((k, i) => add(k, i === 1 ? name : `${name} 연휴`));
        subRule.push({ dates: block, kind: 'sunday' });
      }
      add(buddha, '부처님오신날');
      subRule.push({ dates: [buddha], kind: 'weekend' });
    }

    for (const [k, name] of Object.entries(EXTRA)) if (k.startsWith(`${year}-`)) add(k, name);

    // 대체공휴일 (2024년 이후 규정 기준으로 계산)
    const result = {};
    for (const [k, names] of Object.entries(base)) result[k] = names[0];
    if (year >= 2024) {
      const taken = new Set(Object.keys(base));
      const isWeekend = k => { const w = dateOf(k).getDay(); return w === 0 || w === 6; };
      const needs = [];
      for (const r of subRule) {
        let n = 0;
        for (const k of r.dates) {
          const w = dateOf(k).getDay();
          const overlap = base[k].length > 1;
          if (r.kind === 'sunday' && (w === 0 || overlap)) n++;
          else if (r.kind === 'weekend' && (w === 0 || w === 6)) n++;
          else if (r.kind === 'all' && (w === 0 || w === 6 || overlap)) n++;
        }
        if (n) needs.push({ after: r.dates[r.dates.length - 1], n });
      }
      // 같은 날 두 공휴일이 겹친 경우 대체일은 하나만
      const seen = new Set();
      needs.sort((a, b) => a.after.localeCompare(b.after));
      for (const { after, n } of needs) {
        let count = n;
        if (seen.has(after)) continue;
        seen.add(after);
        let k = after;
        while (count > 0) {
          k = shift(k, 1);
          if (isWeekend(k) || taken.has(k)) continue;
          taken.add(k);
          result[k] = '대체공휴일';
          count--;
        }
      }
    }
    cache[year] = result;
    return result;
  }

  window.KRHolidays = {
    get(k) { return holidaysOf(Number(k.slice(0, 4)))[k] || null; },
    ofYear: holidaysOf,
    _lunarByIntl: lunarByIntl,
    _table: LUNAR_TABLE,
  };
})();

/*
 * TB Analytics（TestBirdAnalytics）事件分析页辅助脚本。
 *
 * 纯页面内 JS，不依赖任何 agent / MCP：只要你的浏览器工具能"在页面里执行一段 JS 并拿到返回值"即可：
 *   - Playwright MCP        -> browser_evaluate
 *   - Chrome DevTools MCP   -> evaluate_script
 *   - Cursor 内置浏览器      -> browser_cdp 的 Runtime.evaluate（returnByValue + awaitPromise）
 *   - 其他                  -> 能在页面 console 里跑的都行
 *
 * 用法：
 *   1) 先把本文件全文注入页面一次（之后页面不刷新就一直有效），得到 window.tb。
 *   2) 之后每次只执行一行调用，例如：
 *        await tb.project()                       // 当前项目名
 *        await tb.selectProject('Aha_Film_F04_Cineri_and-A385')
 *        await tb.pickEvent('ad_initsuc')
 *        await tb.setCount()                      // 总次数
 *        await tb.setProp('ad_init_time','中位数') // 属性聚合：总和/均值/人均值/中位数/最大值/阶段累计总和
 *        await tb.setGroups(['ad_source_client']) // 分组项，传 [] 清空
 *        await tb.calc()                          // 点计算并返回结构化结果
 *   3) 所有函数都是 async，异步等待由脚本内部处理；返回值是可直接 JSON 化的对象/字符串。
 *
 * 注意：TB 前端是 Vue 组件库，页面改版后选择器可能失效。失效时用 tb.dump() 看当前页面文字，
 * 再改用你的浏览器工具的 snapshot / click 兜底，不要凭空猜数据。
 */
(() => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const text = (e) => (e && e.innerText ? e.innerText.trim() : '');
  const setNative = (input, value) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const btnByText = (t) => $$('button').find((b) => text(b).replace(/\s/g, '') === t.replace(/\s/g, ''));

  // 事件分析左侧：序号按钮"1"后面紧跟的按钮就是事件名按钮
  const eventChip = () => {
    const btns = $$('button');
    const i = btns.findIndex((b) => text(b) === '1');
    return i >= 0 ? btns[i + 1] : null;
  };
  // 事件按钮之后的第一个 input 就是指标选择框
  const metricInput = () => {
    const chip = eventChip();
    if (!chip) return null;
    return $$('input').find(
      (i) => chip.compareDocumentPosition(i) & Node.DOCUMENT_POSITION_FOLLOWING && i.value,
    );
  };

  const tb = {
    /** 顶部当前项目名。每次读数前都要核对，切错项目是最常见的坑。 */
    async project() {
      const g = $$('.n-base-selection-label, .n-base-selection-input__content').map(text).filter(Boolean);
      return g[0] || null;
    },

    /** 切换项目：下拉是虚拟列表，需要边滚边找。切换后页面会显示"项目切换中..."，等待后再用。 */
    async selectProject(name) {
      const input = $$('input.n-base-selection-input')[0];
      if (!input) return 'no project selector';
      input.click();
      input.focus();
      await w(600);
      const container = $$('.v-vl').pop();
      if (!container) return 'no dropdown list';
      container.scrollTop = 0;
      for (let i = 0; i < 120; i++) {
        const opt = $$('.n-base-select-option').find((e) => text(e) === name);
        if (opt) {
          opt.click();
          await w(3000);
          return 'selected ' + name;
        }
        container.scrollTop += 34 * 3;
        await w(100);
      }
      return 'project not found: ' + name;
    },

    /** 列出所有项目名（用来确认项目名拼写）。 */
    async listProjects() {
      const input = $$('input.n-base-selection-input')[0];
      input.click();
      input.focus();
      await w(600);
      const container = $$('.v-vl').pop();
      const seen = new Set();
      const all = [];
      container.scrollTop = 0;
      await w(200);
      for (let i = 0; i < 80; i++) {
        $$('.n-base-select-option').forEach((e) => {
          const t = text(e);
          if (t && !seen.has(t)) {
            seen.add(t);
            all.push(t);
          }
        });
        container.scrollTop += 34 * 4;
        await w(120);
      }
      document.body.click();
      return all;
    },

    /** 选择分析的事件。 */
    async pickEvent(name) {
      const chip = eventChip();
      if (!chip) return 'no event chip';
      chip.click();
      await w(600);
      const input = $$('input').find((i) => i.placeholder === '请输入搜索内容');
      if (!input) return 'no search input';
      setNative(input, name);
      await w(800);
      const dds = $$('dd');
      const dd = dds.find((e) => text(e) === name) || dds.find((e) => text(e).includes(name));
      if (!dd) return 'event not found: ' + name + ' (candidates: ' + dds.slice(0, 5).map(text).join(' | ') + ')';
      dd.click();
      await w(600);
      return 'event=' + name;
    },

    async _openMetricMenu() {
      const input = metricInput();
      if (!input) throw new Error('metric input not found');
      input.click();
      input.focus();
      await w(500);
    },

    /** 指标 = 总次数 / 触发用户数 / 人均次数。 */
    async setCount(kind = '总次数') {
      await this._openMetricMenu();
      const mi = $$('[role=menuitem]').find((e) => text(e) === kind);
      if (!mi) return 'metric not found: ' + kind;
      mi.click();
      await w(500);
      return 'metric=' + kind;
    },

    /** 指标 = 某个事件属性的聚合：总和/均值/人均值/中位数/最大值/阶段累计总和。 */
    async setProp(prop, agg) {
      await this._openMetricMenu();
      const mi = $$('[role=menuitem]').find((e) => text(e) === prop);
      if (!mi) return 'property not found: ' + prop;
      mi.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      mi.click();
      await w(600);
      const aggItem = $$('[role=menuitem]').filter((e) => text(e) === agg).pop();
      if (!aggItem) return 'aggregation not found: ' + agg;
      aggItem.click();
      await w(500);
      return `metric=${prop}.${agg}`;
    },

    /**
     * 设置分组项。传入关键字数组，如 ['ad_source_client','app_version']。
     * 下拉项文字形如 "#app_version (app版本)"，所以按"包含"匹配。传 [] 只清空。
     */
    async setGroups(keys) {
      for (let guard = 0; guard < 10; guard++) {
        const closes = $$('.i-icon-close-one');
        if (!closes.length) break;
        closes[closes.length - 1].click();
        await w(400);
      }
      const results = [];
      for (const key of keys) {
        const add = btnByText('添加分组项');
        if (!add) {
          results.push('no add-group button');
          break;
        }
        add.click();
        await w(600);
        const btns = $$('button').filter((b) => text(b) === '账户ID');
        btns[btns.length - 1].click();
        await w(600);
        const input = $$('input').find((i) => i.placeholder === '请输入搜索');
        if (!input) {
          results.push('no group search input');
          break;
        }
        setNative(input, key);
        await w(800);
        const dds = $$('dd');
        const dd = dds.find((e) => text(e) === key) || dds.find((e) => text(e).includes(key));
        if (!dd) {
          results.push('group not found: ' + key + ' (candidates: ' + dds.slice(0, 5).map(text).join(' | ') + ')');
          break;
        }
        dd.click();
        await w(500);
        results.push('group=' + key);
      }
      return results;
    },

    /** 点"计算"，等待结果，返回结构化数据。 */
    async calc(waitMs = 6000) {
      const b = btnByText('计算');
      if (!b) return 'no calc button';
      b.click();
      await w(waitMs);
      return this.table();
    },

    /**
     * 读取结果表。TB 把一张表拆成多个 <table>：
     *   [0] 表头(日期)  [1] 数值行  [2] 列合计/平均  [3] 分组列名表头  [4] 分组标签行  [5] 总和/平均标签
     * 数值行与标签行按行号一一对应。分页时只会读到当前页，行数异常少时检查页面是否有分页。
     */
    table() {
      const tables = $$('table').map((t) =>
        Array.from(t.rows).map((r) => Array.from(r.cells).map(text)),
      );
      if (tables.length < 5) return { error: 'tables not ready', raw: tables };
      const header = tables[0][0] || [];
      const dates = header.slice(3);
      const values = tables[1];
      const labelHeader = tables[3][0] || [];
      const labels = tables[4];
      const rows = values.map((v, i) => {
        const lab = labels[i] || [];
        const daily = {};
        dates.forEach((d, j) => (daily[d] = v[3 + j] ?? null));
        return {
          labels: lab.slice(0, Math.max(lab.length - 1, 0)),
          metric: lab[lab.length - 1] || null,
          total: v[2] ?? null,
          daily,
        };
      });
      return { groupColumns: labelHeader.slice(0, -1), dates, rows };
    },

    /** 兜底：打印页面左侧分析面板和结果区文字，用来看当前状态。 */
    dump() {
      return document.body.innerText.slice(0, 3000);
    },
  };

  window.tb = tb;
  return 'tb helpers ready';
})();

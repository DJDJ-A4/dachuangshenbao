/* =========================================================
   创在西理 · 大创申报交流站
   Vanilla JS interactions. No external dependencies.
   ========================================================= */

(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- storage ---------------- */
  const storage = {
    get(key, fallback) {
      try {
        const raw = window.localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (error) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch (error) {
        /* Private mode or file:// restrictions: the page still works in memory. */
      }
    }
  };

  /* ---------------- utilities ---------------- */
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));

  const pad = (number) => String(number).padStart(2, '0');

  function formatDateTime(date) {
    return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function toLocalInputValue(date) {
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  }

  function timeAgo(timestamp) {
    const diff = Math.max(0, Date.now() - timestamp);
    const minute = 60000;
    const hour = minute * 60;
    const day = hour * 24;
    if (diff < minute) return '刚刚';
    if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
    if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
    if (diff < day * 7) return `${Math.floor(diff / day)} 天前`;
    const date = new Date(timestamp);
    return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
  }

  function hueFromString(value) {
    let hash = 0;
    for (let i = 0; i < value.length; i += 1) {
      hash = (hash * 31 + value.charCodeAt(i)) % 360;
    }
    return hash;
  }

  function toast(message) {
    const region = $('#toastRegion');
    if (!region) return;
    const item = document.createElement('div');
    item.className = 'toast';
    item.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-check"/></svg><span></span>`;
    item.querySelector('span').textContent = message;
    region.appendChild(item);
    window.setTimeout(() => {
      item.classList.add('is-out');
      window.setTimeout(() => item.remove(), 280);
    }, 2800);
  }

  async function copyText(text, successMessage = '已复制到剪贴板') {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        toast(successMessage);
        return true;
      }
      throw new Error('clipboard unavailable');
    } catch (error) {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-999px';
      textarea.style.left = '-999px';
      document.body.appendChild(textarea);
      textarea.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (copyError) {
        ok = false;
      }
      textarea.remove();
      toast(ok ? successMessage : '复制失败，请手动选择文本');
      return ok;
    }
  }

  function downloadText(filename, text) {
    const blob = new Blob([`\ufeff${text}`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('报告已生成，正在下载');
  }

  /* ---------------- dialog ---------------- */
  const dialog = $('#appDialog');
  const dialogContent = $('#dialogContent');
  const dialogClose = $('#dialogClose');

  function openDialog(html, options = {}) {
    dialogContent.innerHTML = html;
    dialog.classList.toggle('is-wide', Boolean(options.wide));
    const card = $('.dialog-card', dialog);
    if (card) card.scrollTop = 0;
    if (!dialog.open) {
      dialog.showModal();
      document.body.classList.add('dialog-open');
    }
  }

  function closeDialog() {
    if (dialog.open) dialog.close();
  }

  dialogClose.addEventListener('click', closeDialog);

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) closeDialog();
  });

  dialog.addEventListener('close', () => {
    document.body.classList.remove('dialog-open');
    dialog.classList.remove('is-wide');
  });

  /* ---------------- header / navigation ---------------- */
  const header = $('#siteHeader');
  const scrollProgress = $('#scrollProgress');
  const backTop = $('#backTop');
  const menuToggle = $('#menuToggle');
  const mobileMenu = $('#mobileMenu');
  const menuBackdrop = $('#menuBackdrop');
  const navLinks = $$('.desktop-nav a, .mobile-menu nav a');

  let scrollTicking = false;

  function updateScrollUI() {
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const progress = docHeight > 0 ? Math.min(100, (scrollTop / docHeight) * 100) : 0;
    if (scrollProgress) scrollProgress.style.width = `${progress}%`;
    header.classList.toggle('is-scrolled', scrollTop > 24);
    backTop.classList.toggle('is-visible', scrollTop > 720);

    const probe = scrollTop + Math.min(window.innerHeight * 0.32, 240);
    let currentId = '';
    $$('main section[id]').forEach((section) => {
      if (section.offsetTop <= probe) currentId = section.id;
    });
    if (scrollTop < 120) currentId = '';
    navLinks.forEach((link) => {
      const href = link.getAttribute('href');
      const active = href === `#${currentId}`;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    scrollTicking = false;
  }

  window.addEventListener('scroll', () => {
    if (!scrollTicking) {
      scrollTicking = true;
      window.requestAnimationFrame(updateScrollUI);
    }
  }, { passive: true });

  backTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  });

  function closeMenu() {
    mobileMenu.classList.remove('is-open');
    mobileMenu.setAttribute('aria-hidden', 'true');
    menuBackdrop.classList.remove('is-open');
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', '打开导航菜单');
    menuToggle.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-menu"/></svg>';
  }

  function openMenu() {
    mobileMenu.classList.add('is-open');
    mobileMenu.setAttribute('aria-hidden', 'false');
    menuBackdrop.classList.add('is-open');
    menuToggle.setAttribute('aria-expanded', 'true');
    menuToggle.setAttribute('aria-label', '关闭导航菜单');
    menuToggle.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-close"/></svg>';
  }

  menuToggle.addEventListener('click', () => {
    if (mobileMenu.classList.contains('is-open')) closeMenu();
    else openMenu();
  });

  mobileMenu.addEventListener('click', (event) => {
    if (event.target.closest('a, button')) closeMenu();
  });

  if (menuBackdrop) menuBackdrop.addEventListener('click', closeMenu);
  const headerBrand = $('.site-header .brand');
  if (headerBrand) headerBrand.addEventListener('click', closeMenu);
  window.addEventListener('resize', () => {
    if (window.innerWidth > 980) closeMenu();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && mobileMenu.classList.contains('is-open')) closeMenu();
  });

  document.addEventListener('click', (event) => {
    if (!mobileMenu.classList.contains('is-open')) return;
    if (mobileMenu.contains(event.target) || header.contains(event.target)) return;
    closeMenu();
  });

  /* ---------------- reveal on scroll ---------------- */
  const revealElements = $$('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
    revealElements.forEach((element) => revealObserver.observe(element));
  } else {
    revealElements.forEach((element) => element.classList.add('is-visible'));
  }

  /* ---------------- pass card tilt ---------------- */
  const passCard = $('#passCard');
  const passStage = $('#passStage');
  if (passCard && passStage && !reduceMotion && window.matchMedia('(pointer: fine)').matches) {
    const resetTilt = () => {
      passCard.style.setProperty('--rx', '0deg');
      passCard.style.setProperty('--ry', '0deg');
      passCard.style.setProperty('--mx', '50%');
      passCard.style.setProperty('--my', '30%');
    };
    passCard.addEventListener('pointermove', (event) => {
      const rect = passCard.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      passCard.style.setProperty('--ry', `${(x - 0.5) * 12}deg`);
      passCard.style.setProperty('--rx', `${(0.5 - y) * 10}deg`);
      passCard.style.setProperty('--mx', `${x * 100}%`);
      passCard.style.setProperty('--my', `${y * 100}%`);
    });
    passCard.addEventListener('pointerleave', resetTilt);
    passCard.addEventListener('blur', resetTilt);
  }

  /* ---------------- countdown ---------------- */
  const DEFAULT_DDL = '2026-12-20T23:59:59+08:00';
  const DDL_KEY = 'xut_ddl_v1';
  let savedDdl = storage.get(DDL_KEY, DEFAULT_DDL);
  let ddlDate = new Date(savedDdl);
  if (Number.isNaN(ddlDate.getTime())) {
    savedDdl = DEFAULT_DDL;
    ddlDate = new Date(DEFAULT_DDL);
  }

  const cdDays = $('#cdDays');
  const cdHours = $('#cdHours');
  const cdMins = $('#cdMins');
  const cdSecs = $('#cdSecs');
  const ddlLabel = $('#ddlLabel');
  const countdownBox = $('#countdownBox');

  function updateCountdown() {
    const now = Date.now();
    let diff = ddlDate.getTime() - now;
    const expired = diff <= 0;
    if (expired) diff = 0;
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    cdDays.textContent = pad(days);
    cdHours.textContent = pad(hours);
    cdMins.textContent = pad(minutes);
    cdSecs.textContent = pad(seconds);
    ddlLabel.textContent = expired ? '已截止 · 点“修改”重设' : `我的 DDL · ${formatDateTime(ddlDate)}`;
    countdownBox.classList.toggle('is-expired', expired);
  }

  function openDdlDialog() {
    const html = `
      <span class="dialog-kicker">MY DEADLINE · 本地设置</span>
      <h2 class="dialog-title" id="dialogTitle">设一个自己的申报 DDL</h2>
      <p class="dialog-lead">把学院通知里的截止时间放进来，倒计时会提醒你还有多少天。示例日期不是学校官方截止日期，请以正式通知为准。</p>
      <div class="deadline-visual">
        <svg class="icon" aria-hidden="true"><use href="#i-clock"/></svg>
        <div><strong>${escapeHtml(formatDateTime(ddlDate))}</strong><span>当前设置 · 仅保存在本机</span></div>
      </div>
      <div class="field" style="margin-top:18px">
        <span>新的截止时间</span>
        <input id="ddlInput" type="datetime-local" aria-label="新的截止时间" value="${toLocalInputValue(ddlDate)}">
      </div>
      <p class="form-error" id="ddlError" hidden></p>
      <div class="dialog-actions">
        <button class="btn btn-ink btn-sm" id="saveDdl" type="button">保存倒计时</button>
        <button class="btn btn-outline btn-sm" type="button" data-close-dialog>取消</button>
      </div>
      <p class="dialog-note">提示：大创申报通常由学院组织，班级群、学院官网和教务处通知可能各有不同，请以你所在学院的最新通知为准。</p>
    `;
    openDialog(html);
    const input = $('#ddlInput');
    const error = $('#ddlError');
    const saveButton = $('#saveDdl');
    saveButton.addEventListener('click', () => {
      const value = input.value;
      if (!value) {
        error.textContent = '请选择一个日期和时间。';
        error.hidden = false;
        return;
      }
      const nextDate = new Date(value);
      if (Number.isNaN(nextDate.getTime())) {
        error.textContent = '这个时间格式不太对，请重新选择。';
        error.hidden = false;
        return;
      }
      if (nextDate.getTime() <= Date.now()) {
        error.textContent = '这个时间已经过去了，请选择一个未来的时间。';
        error.hidden = false;
        return;
      }
      ddlDate = nextDate;
      savedDdl = nextDate.toISOString();
      storage.set(DDL_KEY, savedDdl);
      updateCountdown();
      closeDialog();
      toast('申报 DDL 已更新，只保存在本机');
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') saveButton.click();
    });
    window.setTimeout(() => input.focus(), 60);
  }

  if ($('#editDdl')) $('#editDdl').addEventListener('click', openDdlDialog);
  updateCountdown();
  window.setInterval(updateCountdown, 1000);

  /* ---------------- tracks ---------------- */
  const trackTabs = $$('.track-tab');
  const trackPanels = $$('.track-panel');

  function activateTrack(key, moveFocus = false) {
    trackTabs.forEach((tab) => {
      const active = tab.dataset.track === key;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && moveFocus) tab.focus();
    });
    trackPanels.forEach((panel) => {
      const active = panel.id === `panel-${key}`;
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
    });
  }

  trackTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activateTrack(tab.dataset.track));
    tab.addEventListener('keydown', (event) => {
      if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      let nextIndex = index;
      if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = trackTabs.length - 1;
      else if (event.key === 'ArrowDown' || event.key === 'ArrowRight') nextIndex = (index + 1) % trackTabs.length;
      else nextIndex = (index - 1 + trackTabs.length) % trackTabs.length;
      activateTrack(trackTabs[nextIndex].dataset.track, true);
    });
  });

  /* ---------------- route ---------------- */
  const ROUTE_STEPS = [
    {
      title: '找真问题',
      time: '11–12 月 · 约 2 周',
      summary: '先别急着想技术。去一次现场，找 3 个具体的人聊 15 分钟。大创最怕的不是题目普通，而是问题根本不存在。',
      actions: [
        { title: '列 10 个“不方便”', desc: '课程实验、实习、社团、家乡产业、校园生活，任何让你觉得“怎么还这样”的瞬间。' },
        { title: '做 3 次 15 分钟访谈', desc: '少问“你觉得有没有用”，多问“上一次遇到这个问题是什么时候，你当时怎么解决的”。' },
        { title: '写 1 页问题定义', desc: '谁 / 在什么场景 / 损失是什么 / 现在用什么替代方案。四个空都填上，再往下走。' }
      ],
      tip: '如果一句话说不清“这是谁的问题”，那它还只是一个兴趣，不是一个选题。'
    },
    {
      title: '组队与找导师',
      time: '12 月 · 约 1 周',
      summary: '组队不是把室友拉满，而是把“问题、技术、表达、账本”四件事分出去。找导师也不是找一个签名，而是找一个能判断路是否走得通的人。',
      actions: [
        { title: '画一张能力缺口图', desc: '写下项目需要的 5 种能力，标出团队已经有的和必须补的，再决定招谁。' },
        { title: '带 1 页想法约导师', desc: '别群发“老师您好，我想做大创”。带上问题、初步方案和 3 个具体问题，约 20 分钟。' },
        { title: '定 3 条团队规则', desc: '每周什么时候开会、文档放在哪里、成果怎么署名。先说清楚，比后期吵架便宜。' }
      ],
      tip: '一个互补的三人团队，往往比五个同专业“学霸”更能把项目做完。'
    },
    {
      title: '写申报书',
      time: '12 月–1 月 · 3–4 周',
      summary: '申报书不是作文，是一份“可执行的承诺”。先画逻辑，再填模板；先写清楚，再写漂亮。',
      actions: [
        { title: '先画 1 页逻辑图', desc: '问题 → 目标 → 3 个研究内容 → 方法 → 产出。画不出来，说明还没想清楚。' },
        { title: '按模板填 7 个模块', desc: '背景、内容、技术路线、创新点、进度、预算、预期成果。每一块都对应一个可检查动作。' },
        { title: '找 2 个“外行”读一遍', desc: '如果非本专业的同学 3 分钟听不懂，评委大概率也会在同一个地方卡住。' }
      ],
      tip: '每一个形容词后面，最好都跟一个证据或数字。“效果显著”不如“误差从 5% 降到 2.3%”。'
    },
    {
      title: '学院初审',
      time: '3 月 · 约 1 周',
      summary: '初审拼的是完成度和细节。很多项目不是被想法淘汰，而是被一个没签的字、一个错的文件名拖住。',
      actions: [
        { title: '对通知逐条打勾', desc: '资格、格式、页数、附件、签字、盖章、命名规则。把通知当清单，不要凭记忆。' },
        { title: '做 8 页答辩 PPT', desc: '问题、方案、创新、团队、进度、预期成果。每页一个判断句，别把申报书搬上去。' },
        { title: '预演 2 次并计时', desc: '5 分钟讲完核心，留 3 分钟给追问。找一位同学专门问最尖锐的问题。' }
      ],
      tip: '提交前把文件发给队友和导师各打开一次，确认字体、图表、附件在别人的电脑上也都正常。'
    },
    {
      title: '立项与开题',
      time: '4 月 · 约 2 周',
      summary: '立项不是终点，是第一次把计划真的放到日历上。从“写要做”切换到“开始做”。',
      actions: [
        { title: '把任务书拆成月计划', desc: '设 3–4 个里程碑，每个里程碑都有可交付物，而不是“继续研究”。' },
        { title: '建共享文档与例会', desc: '每周 30 分钟站会：上周做了什么、这周做什么、卡在哪里。会议记录就是过程材料。' },
        { title: '先跑通最小实验/原型', desc: '不要一上来就追求完整系统。先证明最关键的那一步可行，再扩展。' }
      ],
      tip: '开题时把“最可能失败的环节”说出来，并准备 Plan B，比假装一切顺利更加分。'
    },
    {
      title: '中期与结题',
      time: '9 月–次年 · 持续',
      summary: '过程文件就是你的第二份成果。别等结题前两周，才开始回忆自己做过什么。',
      actions: [
        { title: '中期前留出 2 周补数据', desc: '把“还差什么”提前列出来，给实验、调研和返工留出缓冲。' },
        { title: '成果同步整理', desc: '图表、代码、问卷、票据、照片、会议记录，按时间归档，结题时直接调用。' },
        { title: '做一次“反向答辩”', desc: '自己问最难的问题：如果这个项目失败了，最可能死在哪一步？' }
      ],
      tip: '结题报告不是把中期报告改日期。用数据回答“我们最初的问题，现在被回答到什么程度”。'
    }
  ];

  const ROUTE_KEY = 'xut_route_v1';
  const storedRouteCompleted = storage.get(ROUTE_KEY, {});
  const routeCompleted = storedRouteCompleted && typeof storedRouteCompleted === 'object' && !Array.isArray(storedRouteCompleted)
    ? storedRouteCompleted
    : {};
  const routeDetail = $('#routeDetail');
  const routeCount = $('#routeCount');
  const routeMiniFill = $('#routeMiniFill');
  const routeStepButtons = $$('.route-step');
  let activeRouteIndex = 0;

  function routeCompleteCount() {
    return ROUTE_STEPS.reduce((count, step, index) => count + (routeCompleted[index] ? 1 : 0), 0);
  }

  function updateRouteProgress() {
    const count = routeCompleteCount();
    routeCount.textContent = `${count} / ${ROUTE_STEPS.length}`;
    routeMiniFill.style.width = `${(count / ROUTE_STEPS.length) * 100}%`;
    routeStepButtons.forEach((button, index) => {
      button.classList.toggle('is-complete', Boolean(routeCompleted[index]));
    });
  }

  function renderRoute(index) {
    activeRouteIndex = Math.max(0, Math.min(ROUTE_STEPS.length - 1, index));
    routeStepButtons.forEach((button, buttonIndex) => {
      const active = buttonIndex === activeRouteIndex;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    });
    const step = ROUTE_STEPS[activeRouteIndex];
    const done = Boolean(routeCompleted[activeRouteIndex]);
    routeDetail.innerHTML = `
      <div class="route-detail-top">
        <span class="route-detail-index">STEP ${pad(activeRouteIndex + 1)} / ${pad(ROUTE_STEPS.length)}</span>
        <span class="route-detail-time">${escapeHtml(step.time)}</span>
      </div>
      <h3>${escapeHtml(step.title)}</h3>
      <p class="route-detail-summary">${escapeHtml(step.summary)}</p>
      <ul class="action-list">
        ${step.actions.map((action, actionIndex) => `
          <li>
            <span>0${actionIndex + 1}</span>
            <strong>${escapeHtml(action.title)}</strong>
            <p>${escapeHtml(action.desc)}</p>
          </li>
        `).join('')}
      </ul>
      <div class="route-tip"><strong>一句话提醒</strong><p>${escapeHtml(step.tip)}</p></div>
      <div class="route-detail-foot">
        <label class="done-toggle">
          <input type="checkbox" data-route-done ${done ? 'checked' : ''}>
          <span>这步我已完成</span>
        </label>
        <div class="route-nav">
          <button class="prev" type="button" data-route-nav="prev" ${activeRouteIndex === 0 ? 'disabled' : ''}>
            <svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg> 上一站
          </button>
          <button type="button" data-route-nav="next" ${activeRouteIndex === ROUTE_STEPS.length - 1 ? 'disabled' : ''}>
            下一站 <svg class="icon" aria-hidden="true"><use href="#i-chevron"/></svg>
          </button>
        </div>
      </div>
    `;
  }

  routeStepButtons.forEach((button, index) => {
    button.addEventListener('click', () => renderRoute(index));
  });

  routeDetail.addEventListener('click', (event) => {
    const nav = event.target.closest('[data-route-nav]');
    if (nav) {
      if (nav.dataset.routeNav === 'prev') renderRoute(activeRouteIndex - 1);
      else renderRoute(activeRouteIndex + 1);
    }
  });

  routeDetail.addEventListener('change', (event) => {
    const checkbox = event.target.closest('[data-route-done]');
    if (!checkbox) return;
    const previous = routeCompleteCount();
    routeCompleted[activeRouteIndex] = checkbox.checked;
    storage.set(ROUTE_KEY, routeCompleted);
    updateRouteProgress();
    if (routeCompleteCount() === ROUTE_STEPS.length && previous < ROUTE_STEPS.length) {
      toast('六站全部走完，去提交前自检看看');
    }
  });

  updateRouteProgress();
  renderRoute(0);

  /* ---------------- topics data ---------------- */
  const CATEGORY_META = {
    '水利水电': { color: '#2f7f96', soft: '#e7f1f3' },
    '智能制造': { color: '#5a54b8', soft: '#ecebfa' },
    '印刷包装': { color: '#b85a3e', soft: '#f7e8e1' },
    '新材料': { color: '#8c6d2e', soft: '#f4ecda' },
    '生态秦岭': { color: '#3f7d4e', soft: '#e7f0e7' },
    '数字西安': { color: '#9a477e', soft: '#f5e4ef' }
  };

  const TOPICS = [
    {
      id: 'water-irrigation',
      num: '01',
      category: '水利水电',
      college: '水利水电学院',
      track: '创新训练',
      difficulty: 3,
      title: '黄河灌区“节水—控盐—增产”轻量监测站',
      summary: '把土壤水盐、灌溉记录与作物长势放进同一张图，为典型地块给出低成本监测与灌溉建议。',
      scene: '黄河几字弯 / 渭河流域典型灌区',
      question: '农户凭经验灌溉，水盐变化看不见；现有监测设备贵、布点少，数据很难真正落到地块。',
      first: '选 1 个典型地块，跟拍 3 次灌溉过程，记录土壤含水率、盐分与农户的实际决策。',
      output: '一套低成本监测样机 + 一季数据报告 + 地块灌溉建议卡',
      team: '水文/农水 2 人、传感器/嵌入式 1 人、数据可视化 1 人',
      tags: ['生态水利', '低成本传感', '数据可视化']
    },
    {
      id: 'pump-health',
      num: '02',
      category: '水利水电',
      college: '水利水电学院 × 自动化与信息工程学院',
      track: '创新训练',
      difficulty: 4,
      title: '泵站机组的“听诊器”：声振融合健康预警',
      summary: '用低成本声振传感器采集泵站机组运行信号，做异常识别与早期预警，减少突发停机。',
      scene: '泵站 / 灌区提水工程',
      question: '值班人员靠听声音、摸温度判断设备状态，故障早期信号容易被忽略，停机损失却很大。',
      first: '在 1 台可用机组上采集 7 天正常工况数据，建立基线，再模拟 2 种可复现的异常工况。',
      output: '采集装置 + 异常识别模型 + 预警看板',
      team: '水利/流体 1 人、信号/自动化 2 人、前端 1 人',
      tags: ['数字孪生', '声振信号', '设备运维']
    },
    {
      id: 'in-situ-measure',
      num: '03',
      category: '智能制造',
      college: '机械与精密仪器工程学院',
      track: '创新训练',
      difficulty: 4,
      title: '复杂曲面在机测量与误差补偿小系统',
      summary: '面向叶片、齿轮等复杂曲面，搭建在机测量路径与误差补偿流程，减少反复装夹带来的精度损失。',
      scene: '机械加工实验室 / 精密制造车间',
      question: '离线三坐标测量与加工分离，装夹误差和等待时间让设计迭代变慢，小批量场景尤其明显。',
      first: '选一个典型曲面件，比较离线测量与在机测量的偏差，画出一张可解释的误差地图。',
      output: '测量路径程序 + 补偿算法 + 对比实验报告',
      team: '机械 2 人、测控 1 人、算法/编程 1 人',
      tags: ['精密测量', '误差补偿', '智能制造']
    },
    {
      id: 'kiwi-sorter',
      num: '04',
      category: '智能制造',
      college: '机械与精密仪器工程学院 × 自动化与信息工程学院',
      track: '创业训练',
      difficulty: 3,
      title: '猕猴桃“轻量分选”：小产区的智能分级方案',
      summary: '为中小果农设计低成本视觉分级 + 柔性落料装置，按大小、瑕疵、成熟度完成初筛。',
      scene: '陕西猕猴桃主产区 / 合作社分选点',
      question: '人工分选慢、标准不稳定；大型分选线对小产区来说成本过高，维护也复杂。',
      first: '去 1 个合作社蹲点 1 天，记录分选流程、人工成本与农户最在意的 3 个分级指标。',
      output: '分选样机 + 成本测算 + 合作社试用反馈',
      team: '机械 2 人、视觉/算法 1 人、市场/财务 1 人',
      tags: ['机器视觉', '柔性机构', '农业装备']
    },
    {
      id: 'print-color',
      num: '05',
      category: '印刷包装',
      college: '印刷包装与数字媒体学院',
      track: '创新训练',
      difficulty: 3,
      title: '印刷车间的“追色助手”：色彩偏差与能耗看板',
      summary: '采集印刷过程色彩与设备能耗数据，做偏差预警和班组看板，让经验判断多一个数据抓手。',
      scene: '印刷包装实验室 / 校外印刷车间',
      question: '追色依赖老师傅经验，批次间色差与能耗波动缺少可视化复盘，问题很难沉淀。',
      first: '跟一个班次，记录 3 个订单的色彩检测值与设备运行参数，找出一次返工的前因后果。',
      output: '数据采集脚本 + 追色看板 + 降耗建议',
      team: '印包 2 人、数据分析 1 人、前端 1 人',
      tags: ['色彩管理', '能耗分析', '数字印包']
    },
    {
      id: 'green-pack',
      num: '06',
      category: '印刷包装',
      college: '印刷包装与数字媒体学院 × 材料科学与工程学院',
      track: '创业训练',
      difficulty: 3,
      title: '可降解快递包装：从结构减量到碳足迹',
      summary: '为小件电商设计可降解、可折叠的快递包装，算清材料、结构与运输环节的碳账。',
      scene: '校园快递驿站 / 电商仓配',
      question: '快递包装层层缠绕、难回收；可降解材料贵，结构设计却常常被忽略，成本降不下来。',
      first: '收集 7 天校园驿站的包装废弃物，按品类称重，访谈 5 位商家和 5 位收件人。',
      output: '包装结构原型 + 碳足迹测算 + 小批量试单',
      team: '包装结构 2 人、材料 1 人、商业/运营 1 人',
      tags: ['绿色包装', '结构设计', '碳足迹']
    },
    {
      id: 'battery-recycle',
      num: '07',
      category: '新材料',
      college: '材料科学与工程学院',
      track: '创新训练',
      difficulty: 4,
      title: '退役动力电池正极材料的短流程再生',
      summary: '探索更短、更低碳的退役正极材料再生路线，用材料表征与电化学测试验证性能恢复。',
      scene: '材料实验室 / 新能源企业',
      question: '退役电池快速增长，传统湿法回收流程长、试剂消耗大，本科阶段能否验证一条更短的路线？',
      first: '完成 20 篇近三年文献对比，确定 1 条可在本科阶段验证的短流程路线与安全边界。',
      output: '再生样品 + 表征数据 + 小电池循环测试',
      team: '材料 2 人、化学 1 人、电池测试 1 人',
      tags: ['储能材料', '循环再生', '电化学']
    },
    {
      id: 'copper-surface',
      num: '08',
      category: '新材料',
      college: '材料科学与工程学院',
      track: '创新训练',
      difficulty: 3,
      title: '输配电装备铜合金表面的耐磨强化',
      summary: '针对铜合金触头与滑动部件，比较不同表面处理工艺的耐磨与导电平衡。',
      scene: '材料表面实验室 / 输配电装备企业',
      question: '铜合金既要导电又要耐磨，现有涂层在成本、附着力和导电性上总要做取舍。',
      first: '选 2 种常见表面工艺做小样对比，用摩擦磨损与电阻测试画出“耐磨—导电”取舍曲线。',
      output: '工艺对比数据 + 最优参数窗口 + 小样',
      team: '材料 2 人、机械 1 人、测试 1 人',
      tags: ['表面工程', '铜合金', '耐磨']
    },
    {
      id: 'qinling-water',
      num: '09',
      category: '生态秦岭',
      college: '水利水电学院 × 理学院',
      track: '创新训练',
      difficulty: 2,
      title: '秦岭北麓乡村饮用水的“微型检测 + 风险地图”',
      summary: '用便携检测与入户问卷建立村级饮水风险档案，把分散的水质信息变成一张可读地图。',
      scene: '秦岭北麓峪口村落',
      question: '分散式供水点检测频次低，村民知道“水有时浑”，却说不清风险在哪里、什么时候该注意。',
      first: '选 3 个村，完成 10 个水样基础指标检测和 20 份入户访谈，先画出一张手绘风险草图。',
      output: '便携检测流程 + 村级风险地图 + 科普手册',
      team: '水利/环境 2 人、数据 1 人、设计 1 人',
      tags: ['乡村饮水', '便携检测', '风险地图']
    },
    {
      id: 'bird-acoustic',
      num: '10',
      category: '生态秦岭',
      college: '计算机科学与工程学院 × 水利水电学院',
      track: '创新训练',
      difficulty: 3,
      title: '秦岭北麓的“声音样方”：鸟类声纹监测',
      summary: '用低成本录音节点与声纹识别，辅助观察秦岭北麓鸟类活动与人为干扰的关系。',
      scene: '秦岭北麓林缘 / 校园绿地',
      question: '传统样线调查依赖人力，夜间和偏远区域数据稀薄，长期变化很难被看见。',
      first: '在 2 个样点布设录音设备 7 天，人工标注 100 条有效鸣声，做一份可复现的基线表。',
      output: '录音节点方案 + 识别模型 + 声景日历',
      team: '计算机 2 人、生态 1 人、硬件 1 人',
      tags: ['生物多样性', '声纹识别', '生态监测']
    },
    {
      id: 'city-ar',
      num: '11',
      category: '数字西安',
      college: '印刷包装与数字媒体学院 × 计算机科学与工程学院',
      track: '创业训练',
      difficulty: 2,
      title: '书院门—城墙的 AR 城市漫步',
      summary: '把历史街巷的故事做成轻量 AR 路线，用手机扫描触发内容，连接在地商户与游客。',
      scene: '书院门 / 城墙南门 / 碑林周边',
      question: '游客走马观花，街区故事分散在牌匾、口述和文献里，年轻人缺少一个轻量入口。',
      first: '走完 1 条 1.5 公里路线，访谈 10 位游客和 5 家商户，做出 3 个 AR 内容样片。',
      output: 'AR 路线 Demo + 内容脚本 + 商户合作方案',
      team: '数字媒体 2 人、计算机 1 人、文旅/商业 1 人',
      tags: ['AR 交互', '城市叙事', '文旅商业']
    },
    {
      id: 'campus-access',
      num: '12',
      category: '数字西安',
      college: '计算机科学与工程学院',
      track: '创业训练',
      difficulty: 3,
      title: '校园无障碍多模态导航',
      summary: '面向视障与行动不便同学，整合路径、设施与实时提示，做一款可用的校园导航原型。',
      scene: '金花 / 曲江校区真实路线',
      question: '无障碍设施信息分散，导航软件到校门就“失灵”，临时施工也缺少及时提醒。',
      first: '跟走 3 位真实用户，记录 5 条高频路线上的 20 个障碍点，先做一张“痛点地图”。',
      output: '校园无障碍地图 + 导航 Demo + 用户测试报告',
      team: '计算机 2 人、设计 1 人、无障碍顾问/用户 1 人',
      tags: ['无障碍设计', '多模态交互', '校园服务']
    },
    {
      id: 'qinling-herb',
      num: '13',
      category: '生态秦岭',
      college: '机械与精密仪器工程学院 × 计算机科学与工程学院',
      track: '创新训练',
      difficulty: 2,
      title: '秦岭道地药材仓储的“微环境守门员”',
      summary: '为山区合作社的小型仓储设计温湿度—霉变风险监测与低成本调控方案。',
      scene: '秦岭北麓中药材合作社 / 小型仓储',
      question: '药材价值高，但仓储靠经验通风，霉变和有效成分流失往往在发现时已经晚了。',
      first: '选 2 个合作社仓库，连续记录 14 天温湿度，访谈负责人并找出 3 次“危险窗口”。',
      output: '监测节点 + 霉变风险规则 + 仓储改进清单',
      team: '传感器/机械 2 人、计算机 1 人、农业/管理 1 人',
      tags: ['乡村产业', '仓储监测', '低成本传感']
    },
    {
      id: 'pack-scheduling',
      num: '14',
      category: '印刷包装',
      college: '印刷包装与数字媒体学院',
      track: '创新训练',
      difficulty: 3,
      title: '小批量包装订单的智能排产与能耗优化',
      summary: '针对多品种、小批量订单，建立排产模型与可视化看板，减少换单损失和无效待机。',
      scene: '包装印刷企业 / 校内印包实验室',
      question: '订单越来越碎，排产靠 Excel 和师傅经验，换单频繁，交期与能耗很难兼顾。',
      first: '拿 1 周真实订单数据，记录换单时间与设备待机，做一个可解释的排产基线。',
      output: '排产模型 + 甘特看板 + 节能建议',
      team: '印包 2 人、工业工程/管理 1 人、算法 1 人',
      tags: ['智能排产', '能耗优化', '数字印包']
    },
    {
      id: 'recycled-brick',
      num: '15',
      category: '新材料',
      college: '材料科学与工程学院 × 土木建筑工程学院',
      track: '创新训练',
      difficulty: 3,
      title: '建筑固废再生透水砖：从配方到海绵校园',
      summary: '用建筑固废制备透水砖，比较强度、透水与成本，在校园里做一段真实铺装试验。',
      scene: '校园改造段 / 建筑固废堆场',
      question: '校园改造产生大量固废，透水铺装却多依赖外地采购；再生材料的长期性能缺少本地数据。',
      first: '取 3 类建筑固废做骨料筛分，制备 6 组小样，测强度与透水系数。',
      output: '再生透水砖配方 + 小样性能表 + 校园铺装方案',
      team: '材料 2 人、土木 1 人、设计/成本 1 人',
      tags: ['固废再生', '透水铺装', '海绵校园']
    },
    {
      id: 'metro-access',
      num: '16',
      category: '数字西安',
      college: '计算机科学与工程学院 × 印刷包装与数字媒体学院',
      track: '创业训练',
      difficulty: 3,
      title: '地铁站域无障碍换乘的 AR 指引',
      summary: '面向视障、拖行李与临时受伤人群，梳理地铁换乘痛点，做一套轻量 AR/语音指引原型。',
      scene: '西安地铁换乘站 / 校园周边站点',
      question: '站内标识以视觉为主，电梯、无障碍卫生间和临时封闭信息分散，换乘体验不稳定。',
      first: '跟走 5 位不同需求乘客，记录 2 个换乘站的 30 个决策点，做一张站内信息断点图。',
      output: '换乘信息地图 + AR/语音 Demo + 用户测试报告',
      team: '计算机 2 人、交互设计 1 人、无障碍用户/顾问 1 人',
      tags: ['无障碍出行', 'AR 指引', '城市服务']
    }
  ];

  const topicById = (id) => TOPICS.find((topic) => topic.id === id);

  /* ---------------- topics ---------------- */
  const topicGrid = $('#topicGrid');
  const topicCount = $('#topicCount');
  const topicEmpty = $('#topicEmpty');
  const topicSearch = $('#topicSearch');
  const topicSavedFilter = $('#topicSavedFilter');
  const savedCount = $('#savedCount');
  const topicClear = $('#topicClear');
  const topicState = { filter: '全部', query: '', savedOnly: false };
  const storedSavedTopics = storage.get('xut_saved_topics', []);
  let savedTopics = new Set(Array.isArray(storedSavedTopics) ? storedSavedTopics : []);

  function topicMatches(topic) {
    const query = topicState.query.trim().toLowerCase();
    const filterMatch = topicState.filter === '全部' || topic.category === topicState.filter;
    const savedMatch = !topicState.savedOnly || savedTopics.has(topic.id);
    if (!filterMatch || !savedMatch) return false;
    if (!query) return true;
    const haystack = [
      topic.title,
      topic.summary,
      topic.category,
      topic.college,
      topic.track,
      topic.scene,
      topic.question,
      topic.first,
      topic.output,
      ...topic.tags
    ].join(' ').toLowerCase();
    return haystack.includes(query);
  }

  function topicCardMarkup(topic) {
    const meta = CATEGORY_META[topic.category] || CATEGORY_META['水利水电'];
    const saved = savedTopics.has(topic.id);
    return `
      <article class="topic-card" data-topic-id="${escapeHtml(topic.id)}" style="--accent:${meta.color};--accent-soft:${meta.soft}">
        <div class="topic-top">
          <span class="topic-category">${escapeHtml(topic.category)}</span>
          <button class="topic-save ${saved ? 'is-saved' : ''}" type="button" data-save-topic="${escapeHtml(topic.id)}" aria-pressed="${saved}" aria-label="${saved ? '取消收藏' : '收藏'}：${escapeHtml(topic.title)}">
            <svg class="icon" aria-hidden="true"><use href="#i-bookmark"/></svg>
          </button>
        </div>
        <h3>${escapeHtml(topic.title)}</h3>
        <p class="topic-summary">${escapeHtml(topic.summary)}</p>
        <div class="topic-tags">${topic.tags.map((tag) => `<i>${escapeHtml(tag)}</i>`).join('')}</div>
        <div class="topic-meta">
          <span>${escapeHtml(topic.college)}</span><span class="dot"></span>
          <strong>${escapeHtml(topic.track)}</strong><span class="dot"></span>
          <span>难度 ${'●'.repeat(topic.difficulty)}${'○'.repeat(4 - topic.difficulty)}</span>
        </div>
        <div class="topic-foot">
          <span class="topic-index">IDEA / ${topic.num}</span>
          <button class="topic-open" type="button" data-open-topic="${escapeHtml(topic.id)}">
            拆解选题 <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg>
          </button>
        </div>
      </article>
    `;
  }

  function renderTopics() {
    const filtered = TOPICS.filter(topicMatches);
    topicGrid.innerHTML = filtered.map(topicCardMarkup).join('');
    const savedOnlyText = topicState.savedOnly ? ' · 只看收藏' : '';
    const filterText = topicState.filter === '全部' ? '全部方向' : topicState.filter;
    topicCount.textContent = `显示 ${filtered.length} / ${TOPICS.length} 个选题 · ${filterText}${savedOnlyText}`;
    topicEmpty.hidden = filtered.length > 0;
    topicGrid.hidden = filtered.length === 0;
    savedCount.textContent = String(savedTopics.size);
    topicSavedFilter.setAttribute('aria-pressed', String(topicState.savedOnly));
    const hasFilter = topicState.filter !== '全部' || topicState.query.trim() !== '' || topicState.savedOnly;
    topicClear.hidden = !hasFilter;
    $$('.chip[data-topic-filter]').forEach((chip) => {
      const active = chip.dataset.topicFilter === topicState.filter;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
  }

  function toggleSavedTopic(id) {
    if (savedTopics.has(id)) savedTopics.delete(id);
    else savedTopics.add(id);
    storage.set('xut_saved_topics', Array.from(savedTopics));
    renderTopics();
    return savedTopics.has(id);
  }

  function resetTopicFilters() {
    topicState.filter = '全部';
    topicState.query = '';
    topicState.savedOnly = false;
    topicSearch.value = '';
    renderTopics();
  }

  $('#topicFilters').addEventListener('click', (event) => {
    const chip = event.target.closest('[data-topic-filter]');
    if (!chip) return;
    topicState.filter = chip.dataset.topicFilter;
    renderTopics();
  });

  topicSearch.addEventListener('input', () => {
    topicState.query = topicSearch.value;
    renderTopics();
  });

  topicSavedFilter.addEventListener('click', () => {
    topicState.savedOnly = !topicState.savedOnly;
    renderTopics();
  });

  topicClear.addEventListener('click', resetTopicFilters);
  $('#topicEmptyReset').addEventListener('click', resetTopicFilters);
  $('#topicBlind').addEventListener('click', () => {
    const candidates = TOPICS.filter(topicMatches);
    const pool = candidates.length ? candidates : TOPICS;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    openTopic(pick.id);
  });

  topicGrid.addEventListener('click', (event) => {
    const saveButton = event.target.closest('[data-save-topic]');
    if (saveButton) {
      event.stopPropagation();
      const isSaved = toggleSavedTopic(saveButton.dataset.saveTopic);
      toast(isSaved ? '已加入我的选题收藏' : '已取消收藏');
      return;
    }
    const openButton = event.target.closest('[data-open-topic]');
    if (openButton) {
      openTopic(openButton.dataset.openTopic);
      return;
    }
    const card = event.target.closest('.topic-card');
    if (card) openTopic(card.dataset.topicId);
  });

  function openTopic(id) {
    const topic = topicById(id);
    if (!topic) return;
    const meta = CATEGORY_META[topic.category] || CATEGORY_META['水利水电'];
    const saved = savedTopics.has(topic.id);
    const html = `
      <div class="topic-dialog-head">
        <span class="dialog-kicker" style="color:${meta.color}">${escapeHtml(topic.category)} · ${escapeHtml(topic.track)}</span>
      </div>
      <h2 class="dialog-title" id="dialogTitle">${escapeHtml(topic.title)}</h2>
      <p class="dialog-lead">${escapeHtml(topic.summary)}</p>
      <div class="detail-grid">
        <div class="detail-block"><span>REAL SCENE / 真实场景</span><p>${escapeHtml(topic.scene)}</p></div>
        <div class="detail-block"><span>WHOSE PROBLEM / 谁的问题</span><p>${escapeHtml(topic.question)}</p></div>
        <div class="detail-block full"><span>FIRST STEP / 第一小步</span><p>${escapeHtml(topic.first)}</p></div>
        <div class="detail-block"><span>OUTPUT / 可能产出</span><p>${escapeHtml(topic.output)}</p></div>
        <div class="detail-block"><span>TEAM / 推荐队友</span><p>${escapeHtml(topic.team)}</p></div>
        <div class="detail-block"><span>COLLEGE / 关联学院</span><p>${escapeHtml(topic.college)}</p></div>
        <div class="detail-block"><span>TRACK / 适合赛道</span><p>${escapeHtml(topic.track)}</p></div>
      </div>
      <div class="topic-dialog-tags">${topic.tags.map((tag) => `<i>${escapeHtml(tag)}</i>`).join('')}</div>
      <div class="dialog-actions">
        <button class="btn btn-ink btn-sm" id="dlgSaveTopic" type="button">${saved ? '已收藏' : '收藏这个选题'}</button>
        <button class="btn btn-outline btn-sm" id="dlgCopyTopic" type="button">
          <svg class="icon" aria-hidden="true"><use href="#i-copy"/></svg> 复制选题卡
        </button>
        <button class="btn btn-outline btn-sm" id="dlgTeamTopic" type="button">用它发起组队</button>
      </div>
      <p class="dialog-note">选题只是起点。正式申报前，请与导师确认数据来源、实验条件、伦理与安全要求，并把大问题缩到你一年内能交付的范围。</p>
    `;
    openDialog(html, { wide: true });
    $('#dlgSaveTopic').addEventListener('click', (event) => {
      const nextSaved = toggleSavedTopic(topic.id);
      event.currentTarget.textContent = nextSaved ? '已收藏' : '收藏这个选题';
      toast(nextSaved ? '已加入我的选题收藏' : '已取消收藏');
    });
    $('#dlgCopyTopic').addEventListener('click', () => {
      const text = [
        `【大创选题卡】${topic.title}`,
        `方向：${topic.category}｜赛道：${topic.track}｜关联学院：${topic.college}`,
        `真实场景：${topic.scene}`,
        `问题：${topic.question}`,
        `第一小步：${topic.first}`,
        `可能产出：${topic.output}`,
        `推荐队友：${topic.team}`,
        `标签：${topic.tags.join('、')}`
      ].join('\n');
      copyText(text, '选题卡已复制');
    });
    $('#dlgTeamTopic').addEventListener('click', () => {
      openTeamForm({ project: topic.title });
    });
  }

  $('.scene-grid').addEventListener('click', (event) => {
    const card = event.target.closest('[data-topic-jump]');
    if (!card) return;
    topicState.filter = card.dataset.topicJump;
    topicState.query = '';
    topicState.savedOnly = false;
    topicSearch.value = '';
    renderTopics();
    $('#topics').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  });

  renderTopics();

  /* ---------------- toolbox ---------------- */
  const NAME_PARTS = {
    scene: ['黄河灌区', '秦岭北麓', '金花车间', '书院门街区', '校园驿站', '渭河沿岸'],
    tech: ['低成本传感', '机器视觉', '数字孪生', 'AR 交互', '材料再生', '多模态数据'],
    output: ['轻量监测站', '风险预警看板', '智能分选样机', '城市漫步导览', '循环利用方案', '决策辅助助手']
  };
  const NAME_TEMPLATES = [
    (scene, tech, output) => `${scene}${output}：基于${tech}的轻量化方案`,
    (scene, tech, output) => `面向${scene}的${output}：${tech}应用与验证`,
    (scene, tech, output) => `${tech}驱动的${scene}${output}设计`
  ];
  const nameState = { scene: 0, tech: 0, output: 0, variant: 0 };
  const nameParts = $('#nameParts');
  const nameOutput = $('#nameOutput');

  function randomOtherIndex(length, current) {
    if (length < 2) return 0;
    let next = current;
    while (next === current) next = Math.floor(Math.random() * length);
    return next;
  }

  function renderNameParts() {
    Object.entries(NAME_PARTS).forEach(([key, values]) => {
      const container = $(`[data-name-part="${key}"]`, nameParts);
      if (!container) return;
      container.innerHTML = values.map((value, index) => `
        <button class="part-chip ${nameState[key] === index ? 'is-active' : ''}" type="button"
          data-name-key="${key}" data-name-index="${index}" aria-pressed="${nameState[key] === index}">
          ${escapeHtml(value)}
        </button>
      `).join('');
    });
  }

  function currentGeneratedName() {
    const scene = NAME_PARTS.scene[nameState.scene];
    const tech = NAME_PARTS.tech[nameState.tech];
    const output = NAME_PARTS.output[nameState.output];
    return NAME_TEMPLATES[nameState.variant](scene, tech, output);
  }

  function updateGeneratedName() {
    nameOutput.textContent = currentGeneratedName();
  }

  if (nameParts) {
    nameParts.addEventListener('click', (event) => {
      const chip = event.target.closest('[data-name-key]');
      if (!chip) return;
      const key = chip.dataset.nameKey;
      if (!(key in NAME_PARTS)) return;
      nameState[key] = Number(chip.dataset.nameIndex);
      renderNameParts();
      updateGeneratedName();
    });
    $('#nameRefresh').addEventListener('click', () => {
      nameState.scene = randomOtherIndex(NAME_PARTS.scene.length, nameState.scene);
      nameState.tech = randomOtherIndex(NAME_PARTS.tech.length, nameState.tech);
      nameState.output = randomOtherIndex(NAME_PARTS.output.length, nameState.output);
      nameState.variant = (nameState.variant + 1) % NAME_TEMPLATES.length;
      renderNameParts();
      updateGeneratedName();
    });
    $('#nameCopy').addEventListener('click', () => {
      copyText(currentGeneratedName(), '题目已复制，可以继续改写');
    });
    renderNameParts();
    updateGeneratedName();
  }

  const timerTool = $('.timer-tool');
  const timerTime = $('#timerTime');
  const timerBar = $('#timerBar');
  const timerCue = $('#timerCue');
  const timerStart = $('#timerStart');
  const timerReset = $('#timerReset');
  const timerPresets = $$('[data-timer]');
  let timerTotal = 300;
  let timerRemaining = 300;
  let timerId = null;

  function formatTimer(seconds) {
    const safe = Math.max(0, seconds);
    return `${pad(Math.floor(safe / 60))}:${pad(safe % 60)}`;
  }

  function updateTimerUI() {
    timerTime.textContent = formatTimer(timerRemaining);
    timerBar.style.width = `${Math.min(100, ((timerTotal - timerRemaining) / timerTotal) * 100)}%`;
    timerTool.classList.toggle('is-running', timerId !== null);
    timerCue.classList.toggle('is-urgent', timerRemaining < timerTotal && timerRemaining <= 60);
    if (timerId !== null) timerStart.textContent = '暂停';
    else if (timerRemaining > 0 && timerRemaining < timerTotal) timerStart.textContent = '继续';
    else if (timerRemaining === 0) timerStart.textContent = '重新开始';
    else timerStart.textContent = '开始';
    timerPresets.forEach((button) => {
      const active = Number(button.dataset.timer) === timerTotal;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function pauseTimer() {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  function setTimer(seconds) {
    pauseTimer();
    timerTotal = seconds;
    timerRemaining = seconds;
    timerCue.textContent = seconds === 300 ? '准备好后，点击开始。' : `已切换到 ${seconds / 60} 分钟模式，准备好后点击开始。`;
    timerCue.classList.remove('is-urgent');
    updateTimerUI();
  }

  function tickTimer() {
    timerRemaining = Math.max(0, timerRemaining - 1);
    if (timerRemaining === 60) timerCue.textContent = '还剩 1 分钟：开始收束到结论。';
    if (timerRemaining === 30) timerCue.textContent = '还剩 30 秒：直接说结论和下一步。';
    if (timerRemaining === 0) {
      pauseTimer();
      timerCue.textContent = '时间到。停下来，把最后一句话留给评委。';
      timerCue.classList.add('is-urgent');
    }
    updateTimerUI();
  }

  if (timerTool) {
    timerStart.addEventListener('click', () => {
      if (timerId !== null) {
        pauseTimer();
        timerCue.textContent = '已暂停，按“继续”接着练。';
        updateTimerUI();
        return;
      }
      if (timerRemaining <= 0) timerRemaining = timerTotal;
      timerCue.textContent = '开始。先讲清楚问题，再讲你怎么做。';
      timerCue.classList.remove('is-urgent');
      timerId = window.setInterval(tickTimer, 1000);
      updateTimerUI();
    });
    timerReset.addEventListener('click', () => setTimer(timerTotal));
    timerPresets.forEach((button) => {
      button.addEventListener('click', () => setTimer(Number(button.dataset.timer)));
    });
    updateTimerUI();
  }

  const DRAW_QUESTIONS = [
    {
      question: '你的项目和非做不可的真实需求之间，还差哪一步？',
      tip: '不要说“很有意义”。用一个具体的人、一次具体的损失或一个具体的数据，把需求和你的方案连起来。'
    },
    {
      question: '如果核心实验失败，你们的 Plan B 是什么？',
      tip: '说清最可能失败的环节，以及备选数据来源、替代方法或缩小范围后的可交付成果。'
    },
    {
      question: '你们的创新点，和已有论文/产品相比具体差在哪？',
      tip: '用“现有做法—仍有缺口—我们的改动”三句话回答，避免只堆形容词。'
    },
    {
      question: '一年后，这个项目最可能死在哪一步？',
      tip: '坦诚说出最大风险，并给出你已经做的预案。评委更怕团队没想过风险。'
    },
    {
      question: '团队里谁负责哪一块交付物？',
      tip: '按“谁、在什么时间、交付什么”回答，不要只说“大家都会参与”。'
    },
    {
      question: '预算里最容易被质疑的一笔是什么？',
      tip: '主动解释它对应哪个实验或数据采集任务，以及不花这笔钱会损失什么。'
    },
    {
      question: '你们的用户/场景数据从哪里来，怎么保证真实？',
      tip: '说明样本量、采集方式、时间范围和局限。承认样本小，比编一个大数字更可信。'
    },
    {
      question: '结题时，评委怎么判断你们真的做成了？',
      tip: '给出可检查的验收标准：样机指标、数据量、用户数、软著/论文/专利或合作证明。'
    },
    {
      question: '如果换一个学院或专业来做，你们还有什么优势？',
      tip: '回到现场资源、导师条件、专业积累和团队互补，不要只说“我们更努力”。'
    },
    {
      question: '这个项目如果继续做两年，下一步是什么？',
      tip: '把大创放进更长的时间线：技术迭代、场景扩展、竞赛/毕设衔接或创业验证。'
    }
  ];
  let drawIndex = -1;
  let drawCount = 0;
  const drawStage = $('#drawStage');
  const drawQuestionText = $('#drawQuestionText');
  const drawTipWrap = $('#drawTipWrap');
  const drawTip = $('#drawTip');
  const drawTipToggle = $('#drawTipToggle');

  if (drawStage) {
    $('#drawQuestion').addEventListener('click', () => {
      let next = drawIndex;
      while (next === drawIndex) next = Math.floor(Math.random() * DRAW_QUESTIONS.length);
      drawIndex = next;
      drawCount += 1;
      $('#drawCount').textContent = `DRAW / ${pad(drawCount)}`;
      drawQuestionText.textContent = DRAW_QUESTIONS[drawIndex].question;
      drawQuestionText.classList.remove('is-empty');
      drawTip.textContent = DRAW_QUESTIONS[drawIndex].tip;
      drawTipWrap.hidden = true;
      drawTipToggle.disabled = false;
      drawTipToggle.textContent = '看提示';
      drawTipToggle.setAttribute('aria-expanded', 'false');
      drawStage.classList.remove('is-drawing');
      void drawStage.offsetWidth;
      drawStage.classList.add('is-drawing');
    });
    drawTipToggle.addEventListener('click', () => {
      const willOpen = drawTipWrap.hidden;
      drawTipWrap.hidden = !willOpen;
      drawTipToggle.textContent = willOpen ? '收起提示' : '看提示';
      drawTipToggle.setAttribute('aria-expanded', String(willOpen));
    });
  }

  /* ---------------- team (backend) ---------------- */
  class TeamApiError extends Error {
    constructor(status, message, code) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }

  async function teamApi(path, options = {}) {
    const headers = { Accept: 'application/json', ...(options.headers || {}) };
    const config = { method: options.method || 'GET', headers, credentials: 'same-origin' };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      config.body = JSON.stringify(options.body);
    }
    let response;
    try {
      response = await fetch(`/api${path}`, config);
    } catch (error) {
      throw new TeamApiError(0, '无法连接组队服务，请确认后端已启动', 'network_error');
    }
    let payload = null;
    try {
      payload = await response.json();
    } catch (error) {
      throw new TeamApiError(response.status, '服务返回了无法识别的内容', 'bad_response');
    }
    if (!response.ok || !payload || payload.ok !== true) {
      const detail = payload && payload.error ? payload.error : {};
      throw new TeamApiError(response.status, detail.message || '请求失败，请稍后再试', detail.code || 'api_error');
    }
    return payload.data;
  }

  const teamGrid = $('#teamGrid');
  const teamEmpty = $('#teamEmpty');
  const teamSearch = $('#teamSearch');
  const teamCount = $('#teamCount');
  const teamAccountActions = $('#teamAccountActions');
  const teamServiceLabel = $('#teamServiceLabel');
  const teamAccountTitle = $('#teamAccountTitle');
  const teamAccountText = $('#teamAccountText');
  const teamPresence = $('#teamPresence');
  const teamState = { filter: '全部', query: '' };
  let currentTeamUser = null;
  let teamServiceOnline = false;
  let allTeamPosts = [];
  let pendingTeamAction = null;

  function teamInitial(name) {
    return (name || '同学').slice(0, 1);
  }

  function postStatusLabel(status) {
    return status === 'open' ? '招募中' : '已组队';
  }

  function applicationStatusLabel(status) {
    return { pending: '待处理', accepted: '已通过', rejected: '已婉拒' }[status] || status;
  }

  function renderTeamAccount() {
    if (!teamServiceLabel || !teamAccountTitle || !teamAccountText || !teamAccountActions) return;
    if (teamServiceOnline) {
      teamServiceLabel.classList.add('is-online');
      teamServiceLabel.innerHTML = '<i aria-hidden="true"></i>组队服务 · 已连接';
    } else {
      teamServiceLabel.classList.remove('is-online');
      teamServiceLabel.innerHTML = '<i aria-hidden="true"></i>组队服务 · 未连接';
    }

    if (!teamServiceOnline) {
      teamAccountTitle.textContent = '组队服务未连接';
      teamAccountText.textContent = '请先在项目目录运行 python server.py，再通过 http://127.0.0.1:8000 访问。';
      teamAccountActions.innerHTML = '<button class="btn btn-outline btn-sm" type="button" disabled>登录 / 注册</button>';
      return;
    }

    if (currentTeamUser) {
      teamAccountTitle.textContent = `已登录 · ${currentTeamUser.name}`;
      const contact = currentTeamUser.contact ? '联系方式已填写' : '联系方式待完善';
      teamAccountText.textContent = `${currentTeamUser.college} · ${currentTeamUser.grade} · ${contact} · 申请通过后才会向对方展示`;
      teamAccountActions.innerHTML = `
        <div class="account-user">
          <span class="account-avatar" style="--hue:${hueFromString(currentTeamUser.name)}">${escapeHtml(teamInitial(currentTeamUser.name))}</span>
          <span>${escapeHtml(currentTeamUser.name)}</span>
        </div>
        <button class="account-btn" type="button" data-team-action="my-posts">我的发布</button>
        <button class="account-btn" type="button" data-team-action="my-applications">我的申请</button>
        <button class="account-btn" type="button" data-team-action="logout">退出</button>
      `;
    } else {
      teamAccountTitle.textContent = '登录后，开始你的组队';
      teamAccountText.textContent = '发布招募、申请加入、查看申请进度。联系方式只在双方同意后展示。';
      teamAccountActions.innerHTML = '<button class="btn btn-outline btn-sm" type="button" data-team-action="login">登录 / 注册</button>';
    }
  }

  function teamMatches(post) {
    if (teamState.filter !== '全部' && !(post.roles || []).includes(teamState.filter)) return false;
    const query = teamState.query.trim().toLowerCase();
    if (!query) return true;
    return [
      post.owner_name,
      post.owner_college,
      post.title,
      post.description,
      post.commitment,
      post.campus,
      ...(post.roles || []),
      ...(post.skills || [])
    ].join(' ').toLowerCase().includes(query);
  }

  function renderTeam() {
    if (!teamGrid) return;
    if (!teamServiceOnline) return;
    const posts = allTeamPosts.filter(teamMatches);
    teamCount.textContent = `共 ${posts.length} 条招募 · ${currentTeamUser ? '可申请加入，也可发布自己的招募' : '登录后可申请加入'}`;
    $$('.chip[data-team-filter]').forEach((chip) => {
      const active = chip.dataset.teamFilter === teamState.filter;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
    if (!posts.length) {
      teamGrid.innerHTML = '';
      teamGrid.hidden = true;
      teamEmpty.hidden = false;
      return;
    }
    teamEmpty.hidden = true;
    teamGrid.hidden = false;
    teamGrid.innerHTML = posts.map((post) => {
      const roles = post.roles || [];
      const skills = post.skills || [];
      const isOwner = Boolean(post.is_owner);
      const action = isOwner
        ? `<button class="team-contact manage" type="button" data-manage-post="${post.id}">查看申请${post.application_count ? ` (${post.application_count})` : ''} <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></button>`
        : post.has_applied
          ? '<button class="team-contact" type="button" disabled>已申请</button>'
          : post.status !== 'open'
            ? '<button class="team-contact" type="button" disabled>已组队</button>'
            : '<button class="team-contact" type="button" data-apply-post="' + post.id + '">申请加入 <svg class="icon" aria-hidden="true"><use href="#i-send"/></svg></button>';
      return `
        <article class="team-card ${isOwner ? 'is-owned' : ''}" data-team-post="${post.id}">
          <div class="team-top">
            <div class="team-avatar" style="--hue:${hueFromString(post.owner_name)}" aria-hidden="true">${escapeHtml(teamInitial(post.owner_name))}</div>
            <div class="team-identity">
              <h3>${escapeHtml(post.owner_name)} <span class="status-pill ${post.status === 'open' ? '' : 'is-closed'}">${escapeHtml(postStatusLabel(post.status))}</span></h3>
              <p>${escapeHtml(post.owner_college)} · ${escapeHtml(post.owner_grade)}</p>
            </div>
            <span class="role-pill">${isOwner ? '我的招募' : escapeHtml(roles[0] || '组队')}</span>
          </div>
          <div class="team-project"><span>项目方向</span><strong>${escapeHtml(post.title)}</strong></div>
          <p class="team-description">${escapeHtml(post.description)}</p>
          <div class="team-need">
            <span>招募角色</span>
            <div class="team-skills">${roles.map((role) => `<i>${escapeHtml(role)}</i>`).join('')}</div>
          </div>
          <div class="team-need">
            <span>已有技能</span>
            <div class="team-skills">${skills.length ? skills.map((skill) => `<i>${escapeHtml(skill)}</i>`).join('') : '<i>等待补充</i>'}</div>
          </div>
          <div class="team-foot">
            <span class="team-foot-meta"><svg class="icon" aria-hidden="true"><use href="#i-clock"/></svg>${escapeHtml(post.commitment)} · ${escapeHtml(post.campus)}</span>
            ${action}
          </div>
        </article>
      `;
    }).join('');
  }

  async function loadTeamPosts(silent = false) {
    if (!teamGrid) return;
    if (!silent) teamCount.textContent = '正在加载招募…';
    try {
      const data = await teamApi('/team-posts');
      teamServiceOnline = true;
      currentTeamUser = data.viewer || null;
      allTeamPosts = data.posts || [];
      renderTeamAccount();
      renderTeam();
    } catch (error) {
      teamServiceOnline = false;
      renderTeamAccount();
      teamCount.textContent = '组队服务未连接';
      teamEmpty.hidden = true;
      teamGrid.hidden = false;
      const isFile = window.location.protocol === 'file:';
      teamGrid.innerHTML = `
        <div class="team-service-error">
          <strong>${isFile ? '请通过后端服务打开页面' : '组队服务暂时不可用'}</strong>
          ${isFile
            ? '当前是 file:// 本地文件，浏览器无法调用组队接口。请在项目目录运行 <code>python server.py</code>，然后打开 <code>http://127.0.0.1:8000</code>。'
            : escapeHtml(error.message || '请稍后刷新重试。')}
        </div>
      `;
    }
  }

  async function refreshPresence() {
    if (!teamPresence) return;
    try {
      const data = await teamApi('/presence');
      teamPresence.textContent = `近 5 分钟 ${data.activeUsers} 人活跃 · 每 12 秒自动同步`;
    } catch (error) {
      teamPresence.textContent = '在线人数暂不可用 · 每 12 秒自动重试';
    }
  }

  let teamSyncTimer = null;
  function startTeamSync() {
    if (teamSyncTimer) return;
    teamSyncTimer = window.setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      await loadTeamPosts(true);
      await refreshPresence();
    }, 12000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && teamServiceOnline) {
        loadTeamPosts(true);
        refreshPresence();
      }
    });
  }

  function requireTeamAuth(action) {
    if (!teamServiceOnline) {
      toast('组队服务未连接，请先启动 server.py');
      return false;
    }
    if (currentTeamUser) {
      action();
      return true;
    }
    pendingTeamAction = action;
    openAuthDialog('login');
    return false;
  }

  function finishTeamAuth(user, message) {
    currentTeamUser = user;
    teamServiceOnline = true;
    renderTeamAccount();
    const action = pendingTeamAction;
    pendingTeamAction = null;
    closeDialog();
    toast(message);
    loadTeamPosts();
    refreshPresence();
    if (action) window.setTimeout(action, 120);
  }

  function openAuthDialog(mode = 'login') {
    const isRegister = mode === 'register';
    const html = `
      <span class="dialog-kicker">TEAM ACCOUNT · 站内组队</span>
      <h2 class="dialog-title" id="dialogTitle">${isRegister ? '创建你的组队账号' : '登录后继续组队'}</h2>
      <p class="dialog-lead">登录后才能发布招募、申请加入和管理申请。账号只用于本站组队功能，不会公开展示联系方式。</p>
      <div class="auth-tabs" role="tablist" aria-label="登录或注册">
        <button class="auth-tab ${isRegister ? '' : 'is-active'}" type="button" data-auth-mode="login" role="tab" aria-selected="${!isRegister}">登录</button>
        <button class="auth-tab ${isRegister ? 'is-active' : ''}" type="button" data-auth-mode="register" role="tab" aria-selected="${isRegister}">注册</button>
      </div>
      <form id="authForm" novalidate>
        <div class="form-grid" style="margin-top:16px">
          ${isRegister ? `
            <label class="field"><span>姓名 / 昵称 <em>*</em></span><input name="name" type="text" maxlength="20" required placeholder="比如：林同学"></label>
            <label class="field"><span>学院 <em>*</em></span><input name="college" type="text" maxlength="40" required placeholder="比如：水利水电学院"></label>
          ` : ''}
          <label class="field ${isRegister ? '' : 'full'}"><span>邮箱 <em>*</em></span><input name="email" type="email" maxlength="80" required autocomplete="email" placeholder="name@xaut.edu.cn"></label>
          <label class="field ${isRegister ? '' : 'full'}"><span>密码 <em>*</em></span><input name="password" type="password" minlength="8" maxlength="128" required autocomplete="${isRegister ? 'new-password' : 'current-password'}" placeholder="至少 8 位"></label>
          ${isRegister ? `
            <label class="field"><span>年级 <em>*</em></span>
              <select name="grade" required>
                <option value="">请选择</option>
                <option>大一</option><option>大二</option><option>大三</option><option>大四</option><option>研究生</option>
              </select>
            </label>
            <label class="field"><span>联系方式（选填）</span><input name="contact" type="text" maxlength="80" placeholder="微信 / 手机，仅申请对方可见"></label>
          ` : ''}
        </div>
        <p class="form-error" id="authError" hidden></p>
        <div class="dialog-actions">
          <button class="btn btn-ink btn-sm" type="submit">${isRegister ? '注册并登录' : '登录'}</button>
          <button class="btn btn-outline btn-sm" type="button" data-close-dialog>取消</button>
        </div>
      </form>
      ${isRegister ? '' : `
        <div class="auth-demo">
          <span>演示账号：<code>lin@xaut.edu.cn</code> / <code>xaut2027</code></span>
          <button class="account-btn" type="button" data-demo-login>填入</button>
        </div>
        <p class="auth-switch">还没有账号？<button type="button" data-auth-mode="register">立即注册</button></p>
      `}
      <p class="dialog-note">这是演示账号体系。正式上线前请接入学校统一身份认证，并配置 HTTPS、邮箱验证与更严格的权限策略。</p>
    `;
    openDialog(html, { wide: true });
    const form = $('#authForm');
    const error = $('#authError');
    const closePending = () => {
      if (!currentTeamUser) pendingTeamAction = null;
    };
    dialog.addEventListener('close', closePending, { once: true });

    dialogContent.querySelectorAll('[data-auth-mode]').forEach((button) => {
      button.addEventListener('click', () => openAuthDialog(button.dataset.authMode));
    });
    const demoButton = $('[data-demo-login]');
    if (demoButton) {
      demoButton.addEventListener('click', () => {
        form.querySelector('[name="email"]').value = 'lin@xaut.edu.cn';
        form.querySelector('[name="password"]').value = 'xaut2027';
      });
    }
    form.querySelectorAll('input, select').forEach((input) => {
      input.addEventListener('input', () => { error.hidden = true; });
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      if (!data.email || !data.password || (isRegister && (!data.name || !data.college || !data.grade))) {
        error.textContent = '请把带 * 的项目填写完整。';
        error.hidden = false;
        return;
      }
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      submit.textContent = '处理中…';
      try {
        const result = await teamApi(`/auth/${isRegister ? 'register' : 'login'}`, { method: 'POST', body: data });
        finishTeamAuth(result.user, isRegister ? '注册成功，欢迎加入组队广场' : '登录成功');
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
        submit.disabled = false;
        submit.textContent = isRegister ? '注册并登录' : '登录';
      }
    });
  }

  function openTeamForm(prefill = {}) {
    if (!teamServiceOnline) {
      toast('组队服务未连接，请先启动 server.py');
      return;
    }
    if (!currentTeamUser) {
      pendingTeamAction = () => openTeamForm(prefill);
      openAuthDialog('login');
      return;
    }
    const projectTitle = prefill.project || '';
    const html = `
      <span class="dialog-kicker">TEAM UP · 发布招募</span>
      <h2 class="dialog-title" id="dialogTitle">发布一条组队招募</h2>
      <p class="dialog-lead">把“我们正在做什么、缺谁、能给什么”说清楚。联系方式不会公开展示，只有申请通过后才向对方展示。</p>
      <form id="teamPostForm" novalidate>
        <div class="form-grid" style="margin-top:18px">
          <label class="field full"><span>项目方向 <em>*</em></span><input name="title" type="text" maxlength="80" required placeholder="一句话说明项目在做什么" value="${escapeHtml(projectTitle)}"></label>
          <label class="field full"><span>项目介绍 <em>*</em></span><textarea name="description" maxlength="1000" required placeholder="现在做到哪一步、已有谁、为什么需要新队友"></textarea></label>
          <div class="field full">
            <span>招募角色 <em>*</em></span>
            <div class="tag-picker" id="teamRolePicker" role="group" aria-label="选择招募角色">
              <button class="tag-choice" type="button" data-team-role="技术" aria-pressed="false">技术</button>
              <button class="tag-choice" type="button" data-team-role="设计" aria-pressed="false">设计</button>
              <button class="tag-choice" type="button" data-team-role="商业" aria-pressed="false">商业</button>
              <button class="tag-choice" type="button" data-team-role="科研" aria-pressed="false">科研</button>
            </div>
          </div>
          <label class="field full"><span>已有技能 / 资源</span><input name="skills" type="text" maxlength="120" placeholder="用顿号分隔，如：Python、数据可视化、导师实验条件"></label>
          <label class="field"><span>每周投入</span>
            <select name="commitment">
              <option>每周 5 小时以内</option>
              <option selected>每周 5–10 小时</option>
              <option>每周 10 小时以上</option>
            </select>
          </label>
          <label class="field"><span>校区</span>
            <select name="campus"><option>曲江校区</option><option>金花校区</option><option>莲湖校区</option><option>不限校区</option></select>
          </label>
        </div>
        <p class="form-error" id="teamPostError" hidden></p>
        <div class="dialog-actions">
          <button class="btn btn-ink btn-sm" type="submit">发布招募</button>
          <button class="btn btn-outline btn-sm" type="button" data-close-dialog>取消</button>
        </div>
      </form>
      <p class="dialog-note">发布后会立即出现在组队广场，并保存在后端数据库。请勿填写身份证号、家庭住址等敏感信息。</p>
    `;
    openDialog(html, { wide: true });
    const form = $('#teamPostForm');
    const error = $('#teamPostError');
    const roleButtons = $$('[data-team-role]');
    const selectedRoles = new Set();
    roleButtons.forEach((button) => {
      button.addEventListener('click', () => {
        const role = button.dataset.teamRole;
        if (selectedRoles.has(role)) selectedRoles.delete(role);
        else selectedRoles.add(role);
        button.classList.toggle('is-active', selectedRoles.has(role));
        button.setAttribute('aria-pressed', String(selectedRoles.has(role)));
        error.hidden = true;
      });
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      if (!data.title || !data.description) {
        error.textContent = '项目方向和项目介绍都要填写。';
        error.hidden = false;
        return;
      }
      if (!selectedRoles.size) {
        error.textContent = '至少选择一个招募角色。';
        error.hidden = false;
        return;
      }
      const skills = String(data.skills || '').split(/[，,、/]+/).map((item) => item.trim()).filter(Boolean).slice(0, 8);
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      submit.textContent = '发布中…';
      try {
        await teamApi('/team-posts', {
          method: 'POST',
          body: {
            title: data.title,
            description: data.description,
            roles: Array.from(selectedRoles),
            skills,
            commitment: data.commitment,
            campus: data.campus
          }
        });
        closeDialog();
        toast('招募已发布到组队广场');
        await loadTeamPosts();
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
        submit.disabled = false;
        submit.textContent = '发布招募';
      }
    });
  }

  function openApplyDialog(post) {
    if (!currentTeamUser) {
      pendingTeamAction = () => openApplyDialog(post);
      openAuthDialog('login');
      return;
    }
    if (post.has_applied) {
      toast('你已经申请过这条招募');
      return;
    }
    const html = `
      <span class="dialog-kicker">APPLY · 申请加入</span>
      <h2 class="dialog-title" id="dialogTitle">申请加入「${escapeHtml(post.title)}」</h2>
      <p class="dialog-lead">先写清楚你能补上什么、愿意投入多少。联系方式只会保存在申请中，招募方通过申请后才会看到。</p>
      <div class="contact-card">
        <div class="team-avatar" style="--hue:${hueFromString(post.owner_name)}">${escapeHtml(teamInitial(post.owner_name))}</div>
        <div><strong>${escapeHtml(post.owner_name)} · ${escapeHtml(post.owner_college)}</strong><span>${(post.roles || []).map((role) => escapeHtml(role)).join(' / ')} · ${escapeHtml(post.commitment)}</span></div>
      </div>
      <form id="applyForm" novalidate>
        <div class="form-grid" style="margin-top:18px">
          <label class="field"><span>申请角色 <em>*</em></span>
            <select name="role" required>${(post.roles || []).map((role) => `<option>${escapeHtml(role)}</option>`).join('')}</select>
          </label>
          <label class="field"><span>联系方式 <em>*</em></span><input name="contact" type="text" maxlength="80" required value="${escapeHtml(currentTeamUser.contact || '')}" placeholder="微信 / 手机"></label>
          <label class="field full"><span>申请说明 <em>*</em></span><textarea name="message" maxlength="500" required placeholder="你会什么、做过什么、每周能投入多少，以及想先做哪一步。"></textarea></label>
        </div>
        <p class="form-error" id="applyError" hidden></p>
        <div class="dialog-actions">
          <button class="btn btn-ink btn-sm" type="submit">发送申请</button>
          <button class="btn btn-outline btn-sm" type="button" data-close-dialog>取消</button>
        </div>
      </form>
      <p class="dialog-note">申请会保存在后端数据库。招募方通过后，双方才能看到彼此的联系方式。</p>
    `;
    openDialog(html, { wide: true });
    const form = $('#applyForm');
    const error = $('#applyError');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      if (!data.role || !data.contact || !data.message) {
        error.textContent = '请把申请角色、联系方式和申请说明填写完整。';
        error.hidden = false;
        return;
      }
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      submit.textContent = '发送中…';
      try {
        await teamApi(`/team-posts/${post.id}/apply`, { method: 'POST', body: data });
        closeDialog();
        toast('申请已发送，等待招募方处理');
        await loadTeamPosts();
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
        submit.disabled = false;
        submit.textContent = '发送申请';
      }
    });
  }

  async function openManageDialog(post) {
    try {
      const data = await teamApi(`/team-posts/${post.id}/applications`);
      const applications = data.applications || [];
      const cards = applications.length ? applications.map((application) => `
        <article class="application-card" data-application-card="${application.id}">
          <div class="application-head">
            <div class="application-person">
              <div class="application-avatar" style="--hue:${hueFromString(application.applicant_name)}">${escapeHtml(teamInitial(application.applicant_name))}</div>
              <div><strong>${escapeHtml(application.applicant_name)}</strong><span>${escapeHtml(application.applicant_college)} · ${escapeHtml(application.applicant_grade)} · 申请 ${escapeHtml(application.role)}</span></div>
            </div>
            <span class="app-status ${application.status}">${applicationStatusLabel(application.status)}</span>
          </div>
          <p class="application-message">${escapeHtml(application.message)}</p>
          <p class="application-contact">联系方式：<b>${application.contact ? escapeHtml(application.contact) : '通过申请后可见'}</b></p>
          ${application.status === 'pending' ? `
            <div class="application-actions">
              <button class="btn btn-ink btn-sm" type="button" data-application-action="accepted" data-application-id="${application.id}">通过申请</button>
              <button class="btn btn-outline btn-sm" type="button" data-application-action="rejected" data-application-id="${application.id}">暂不匹配</button>
            </div>
          ` : ''}
        </article>
      `).join('') : '<div class="app-empty">还没有收到申请。把招募分享给同学，或者再完善一下项目介绍。</div>';

      const html = `
        <span class="dialog-kicker">MANAGE · 招募管理</span>
        <h2 class="dialog-title" id="dialogTitle">${escapeHtml(post.title)}</h2>
        <p class="dialog-lead">共收到 ${applications.length} 份申请。通过申请后，双方才能看到彼此的联系方式；请确认对方角色与投入时间再通过。</p>
        <div class="dialog-actions" style="margin-top:14px">
          <button class="btn btn-outline btn-sm" type="button" data-toggle-post-status="${post.status === 'open' ? 'closed' : 'open'}">
            ${post.status === 'open' ? '标记为已组队' : '重新开放招募'}
          </button>
          <button class="btn btn-text btn-sm" type="button" data-close-dialog>关闭</button>
        </div>
        <div class="application-list">${cards}</div>
      `;
      openDialog(html, { wide: true });
      dialogContent.querySelector('[data-toggle-post-status]')?.addEventListener('click', async (event) => {
        const nextStatus = event.currentTarget.dataset.togglePostStatus;
        event.currentTarget.disabled = true;
        try {
          await teamApi(`/team-posts/${post.id}`, { method: 'PATCH', body: { status: nextStatus } });
          toast(nextStatus === 'closed' ? '已标记为组队完成' : '已重新开放招募');
          await loadTeamPosts();
          await openManageDialog({ ...post, status: nextStatus });
        } catch (err) {
          toast(err.message);
          event.currentTarget.disabled = false;
        }
      });
      dialogContent.querySelectorAll('[data-application-action]').forEach((button) => {
        button.addEventListener('click', async () => {
          button.disabled = true;
          try {
            await teamApi(`/applications/${button.dataset.applicationId}`, {
              method: 'PATCH',
              body: { status: button.dataset.applicationAction }
            });
            toast(button.dataset.applicationAction === 'accepted' ? '已通过申请，可以联系对方了' : '已标记为暂不匹配');
            await loadTeamPosts();
            await openManageDialog(post);
          } catch (err) {
            toast(err.message);
            button.disabled = false;
          }
        });
      });
    } catch (error) {
      toast(error.message);
    }
  }

  async function openMyPosts() {
    if (!currentTeamUser) return;
    try {
      const data = await teamApi('/me/posts');
      const posts = data.posts || [];
      const rows = posts.length ? posts.map((post) => `
        <div class="my-row">
          <div class="my-row-copy">
            <strong>${escapeHtml(post.title)}</strong>
            <span>${postStatusLabel(post.status)} · 收到 ${post.application_count} 份申请</span>
          </div>
          <div class="my-row-actions">
            <button type="button" data-manage-my-post="${post.id}">查看申请</button>
          </div>
        </div>
      `).join('') : '<div class="app-empty">你还没有发布过招募。</div>';
      openDialog(`
        <span class="dialog-kicker">MY POSTS · 我的发布</span>
        <h2 class="dialog-title" id="dialogTitle">我的招募</h2>
        <p class="dialog-lead">管理申请、查看联系方式，或把已组队的招募重新开放。</p>
        <div class="my-list">${rows}</div>
        <div class="dialog-actions"><button class="btn btn-outline btn-sm" type="button" data-close-dialog>关闭</button></div>
      `, { wide: true });
      const byId = new Map(posts.map((post) => [String(post.id), post]));
      dialogContent.querySelectorAll('[data-manage-my-post]').forEach((button) => {
        button.addEventListener('click', () => {
          const post = byId.get(button.dataset.manageMyPost);
          if (post) openManageDialog(post);
        });
      });
    } catch (error) {
      toast(error.message);
    }
  }

  async function openMyApplications() {
    if (!currentTeamUser) return;
    try {
      const data = await teamApi('/me/applications');
      const applications = data.applications || [];
      const cards = applications.length ? applications.map((application) => `
        <article class="application-card">
          <div class="application-head">
            <div class="application-person">
              <div class="application-avatar" style="--hue:${hueFromString(application.owner_name)}">${escapeHtml(teamInitial(application.owner_name))}</div>
              <div><strong>${escapeHtml(application.post_title)}</strong><span>${escapeHtml(application.owner_name)} · ${escapeHtml(application.owner_college)} · 申请 ${escapeHtml(application.role)}</span></div>
            </div>
            <span class="app-status ${application.status}">${applicationStatusLabel(application.status)}</span>
          </div>
          <p class="application-message">${escapeHtml(application.message)}</p>
          ${application.status === 'accepted' ? `<p class="application-contact">对方联系方式：<b>${escapeHtml(application.owner_contact)}</b></p>` : '<p class="application-contact">通过后才会显示对方联系方式。</p>'}
        </article>
      `).join('') : '<div class="app-empty">你还没有申请过招募。</div>';
      openDialog(`
        <span class="dialog-kicker">MY APPLICATIONS · 我的申请</span>
        <h2 class="dialog-title" id="dialogTitle">我的申请</h2>
        <p class="dialog-lead">这里会显示招募方是否通过申请。通过后，双方的联系方式才会互相可见。</p>
        <div class="application-list">${cards}</div>
        <div class="dialog-actions"><button class="btn btn-outline btn-sm" type="button" data-close-dialog>关闭</button></div>
      `, { wide: true });
    } catch (error) {
      toast(error.message);
    }
  }

  async function logoutTeam() {
    try {
      await teamApi('/auth/logout', { method: 'POST', body: {} });
    } catch (error) {
      // Clear local state even if the session already expired.
    }
    currentTeamUser = null;
    renderTeamAccount();
    toast('已退出组队账号');
    await loadTeamPosts();
    await refreshPresence();
  }

  if (teamAccountActions) {
    teamAccountActions.addEventListener('click', (event) => {
      const button = event.target.closest('[data-team-action]');
      if (!button) return;
      const action = button.dataset.teamAction;
      if (action === 'login') openAuthDialog('login');
      if (action === 'my-posts') openMyPosts();
      if (action === 'my-applications') openMyApplications();
      if (action === 'logout') logoutTeam();
    });
  }

  if (teamGrid) {
    teamGrid.addEventListener('click', (event) => {
      const applyButton = event.target.closest('[data-apply-post]');
      if (applyButton) {
        const post = allTeamPosts.find((item) => String(item.id) === applyButton.dataset.applyPost);
        if (post) requireTeamAuth(() => openApplyDialog(post));
        return;
      }
      const manageButton = event.target.closest('[data-manage-post]');
      if (manageButton) {
        const post = allTeamPosts.find((item) => String(item.id) === manageButton.dataset.managePost);
        if (post) requireTeamAuth(() => openManageDialog(post));
      }
    });
  }

  $('#teamFilters')?.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-team-filter]');
    if (!chip) return;
    teamState.filter = chip.dataset.teamFilter;
    renderTeam();
  });

  teamSearch?.addEventListener('input', () => {
    teamState.query = teamSearch.value;
    renderTeam();
  });

  const publishTeamHandler = () => openTeamForm();
  $('#publishTeam')?.addEventListener('click', publishTeamHandler);
  $('#teamEmptyPublish')?.addEventListener('click', publishTeamHandler);

  initTeam();

  async function initTeam() {
    try {
      const data = await teamApi('/auth/me');
      currentTeamUser = data.user;
    } catch (error) {
      currentTeamUser = null;
    }
    renderTeamAccount();
    await loadTeamPosts();
    await refreshPresence();
    startTeamSync();
  }

  /* ---------------- review simulator ---------------- */
  const REVIEW_CRITERIA = [
    { key: 'value', name: '选题价值', hint: '真实需求与问题定义', weight: 25 },
    { key: 'feasible', name: '方案可行', hint: '技术路线与资源匹配', weight: 25 },
    { key: 'innovation', name: '创新特色', hint: '与现有做法的差异', weight: 20 },
    { key: 'team', name: '团队分工', hint: '角色互补与交付能力', weight: 15 },
    { key: 'outcome', name: '成果转化', hint: '可验证的交付物', weight: 15 }
  ];
  const REVIEW_PRESETS = {
    start: { value: 55, feasible: 50, innovation: 48, team: 52, outcome: 44 },
    default: { value: 78, feasible: 72, innovation: 68, team: 74, outcome: 66 },
    strong: { value: 92, feasible: 88, innovation: 86, team: 90, outcome: 84 }
  };
  const REVIEW_ADVICE = {
    value: '先补 5 个真实用户或场景访谈，把“我觉得”变成“他们上一次遇到这个问题是什么时候”。',
    feasible: '把研究内容压缩到 3 个可交付模块，明确数据来源、实验条件和至少一条 Plan B。',
    innovation: '用“现有做法—仍有缺口—我们的改动”三句话写创新点，别用形容词代替对比。',
    team: '补一位互补角色，把分工写到“谁在什么时间交付什么”，而不是只写负责哪一块。',
    outcome: '把成果从“论文 / 报告”扩展为可验证的样机、数据、软著或用户合同，并写清验收标准。'
  };
  let reviewValues = { ...REVIEW_PRESETS.default };

  const reviewSliders = $('#reviewSliders');
  function renderReviewSliders() {
    reviewSliders.innerHTML = REVIEW_CRITERIA.map((criterion) => `
      <div class="slider-row">
        <div class="slider-label">
          <div class="slider-name">
            <strong>${escapeHtml(criterion.name)} <small style="font-weight:400">${criterion.weight}%</small></strong>
            <small>${escapeHtml(criterion.hint)}</small>
          </div>
          <output class="slider-value" for="review-${criterion.key}" id="output-${criterion.key}">${reviewValues[criterion.key]}<small>分</small></output>
        </div>
        <input id="review-${criterion.key}" type="range" min="0" max="100" step="1" value="${reviewValues[criterion.key]}" data-criterion="${criterion.key}" aria-label="${escapeHtml(criterion.name)}，权重 ${criterion.weight}%" aria-valuetext="${reviewValues[criterion.key]} 分">
      </div>
    `).join('');
    reviewSliders.querySelectorAll('input[type="range"]').forEach((input) => {
      updateSliderFill(input);
      input.addEventListener('input', () => {
        const key = input.dataset.criterion;
        reviewValues[key] = Number(input.value);
        updateSliderFill(input);
        const output = $(`#output-${key}`);
        if (output) output.innerHTML = `${input.value}<small>分</small>`;
        input.setAttribute('aria-valuetext', `${input.value} 分`);
        $$('.mini-chip').forEach((chip) => chip.classList.remove('is-active'));
        updateReview();
      });
    });
  }

  function updateSliderFill(input) {
    const value = Number(input.value);
    input.style.setProperty('--fill', `${value}%`);
  }

  const radarGrid = $('#radarGrid');
  const radarPoly = $('#radarPoly');
  const radarDots = $('#radarDots');
  const radarLabels = $('#radarLabels');
  const radarChart = $('#radarChart');

  function radarPoint(index, value, radius = 112) {
    const centerX = 180;
    const centerY = 168;
    const angle = (-90 + index * 72) * (Math.PI / 180);
    return [
      centerX + Math.cos(angle) * radius * value,
      centerY + Math.sin(angle) * radius * value
    ];
  }

  function renderRadarGrid() {
    const levels = [0.25, 0.5, 0.75, 1];
    radarGrid.innerHTML = [
      ...levels.map((level) => {
        const points = REVIEW_CRITERIA.map((criterion, index) => radarPoint(index, level).join(',')).join(' ');
        return `<polygon class="radar-grid" points="${points}"/>`;
      }),
      ...REVIEW_CRITERIA.map((criterion, index) => {
        const [x, y] = radarPoint(index, 1);
        return `<line class="radar-axis" x1="180" y1="168" x2="${x}" y2="${y}"/>`;
      })
    ].join('');
  }

  function updateRadar() {
    const points = REVIEW_CRITERIA.map((criterion, index) => radarPoint(index, reviewValues[criterion.key] / 100).join(',')).join(' ');
    radarPoly.setAttribute('points', points);
    radarDots.innerHTML = REVIEW_CRITERIA.map((criterion, index) => {
      const [x, y] = radarPoint(index, reviewValues[criterion.key] / 100);
      return `<circle cx="${x}" cy="${y}" r="3.2" fill="#f0c67a" stroke="#2b1a47" stroke-width="1.5"/>`;
    }).join('');
    radarLabels.innerHTML = REVIEW_CRITERIA.map((criterion, index) => {
      const [x, y] = radarPoint(index, 1, 146);
      const anchor = Math.abs(x - 180) < 12 ? 'middle' : (x < 180 ? 'end' : 'start');
      return `<text x="${x}" y="${y}" text-anchor="${anchor}" class="radar-label">${escapeHtml(criterion.name)}<tspan x="${x}" dy="15" class="radar-val">${reviewValues[criterion.key]}</tspan></text>`;
    }).join('');
  }

  function reviewTotal() {
    return REVIEW_CRITERIA.reduce((sum, criterion) => sum + reviewValues[criterion.key] * criterion.weight / 100, 0);
  }

  function reviewTier(total) {
    if (total >= 85) return { label: '冲优梯队', className: 'tier-high', message: '整体完成度很高。现在比“再加内容”更重要的是把证据链收紧，准备好评委追问。' };
    if (total >= 75) return { label: '较有竞争力', className: 'tier-mid', message: '方向和方法已经有基础。再补一块最薄的地方，就能从“不错”走到“记得住”。' };
    if (total >= 60) return { label: '仍有打磨空间', className: 'tier-low', message: '骨架有了，但还需要更硬的证据和更清楚的交付物。先改最短的那块板。' };
    return { label: '先补关键短板', className: 'tier-low', message: '先别急着润色文字。用一周时间补访谈、压方案、找互补队友，比反复改格式更有效。' };
  }

  let lastDiagnosis = '';

  function updateReview() {
    const total = reviewTotal();
    const display = Number.isInteger(total) ? String(total) : total.toFixed(1);
    $('#scoreValue').textContent = display;
    $('#scoreBar').style.width = `${total}%`;
    const tier = reviewTier(total);
    const tierElement = $('#scoreTier');
    tierElement.textContent = tier.label;
    tierElement.className = `score-tier ${tier.className}`;

    let lowestCriterion = REVIEW_CRITERIA[0];
    REVIEW_CRITERIA.forEach((criterion) => {
      if (reviewValues[criterion.key] < reviewValues[lowestCriterion.key]) lowestCriterion = criterion;
    });
    let highestCriterion = REVIEW_CRITERIA[0];
    REVIEW_CRITERIA.forEach((criterion) => {
      if (reviewValues[criterion.key] > reviewValues[highestCriterion.key]) highestCriterion = criterion;
    });
    const allStrong = REVIEW_CRITERIA.every((criterion) => reviewValues[criterion.key] >= 82);
    let diagnosis;
    if (allStrong) {
      diagnosis = `这版方案整体已经比较完整。优势在「${highestCriterion.name}」，下一步把优势变成可验证的证据，并提前准备三个最尖锐的追问。`;
    } else {
      diagnosis = `当前最该补的是「${lowestCriterion.name}」（${reviewValues[lowestCriterion.key]} 分）。${REVIEW_ADVICE[lowestCriterion.key]} 你的相对优势在「${highestCriterion.name}」，答辩时记得用一个真实场景把它讲出来。`;
    }
    lastDiagnosis = `模拟评审得分：${display} / 100（${tier.label}）\n` +
      REVIEW_CRITERIA.map((criterion) => `· ${criterion.name}（权重 ${criterion.weight}%）：${reviewValues[criterion.key]} 分`).join('\n') +
      `\n\n诊断：${diagnosis}\n\n说明：本结果仅为个人自查的模拟参考，不代表任何官方评审结果。`;
    $('#diagnosisText').textContent = diagnosis;
    radarChart.setAttribute('aria-label', `五项评审维度雷达图，总分 ${display} 分`);
    updateRadar();
  }

  renderReviewSliders();
  renderRadarGrid();
  updateReview();

  $('#resetReview').addEventListener('click', () => {
    reviewValues = { ...REVIEW_PRESETS.default };
    renderReviewSliders();
    updateReview();
    $$('.mini-chip').forEach((chip) => chip.classList.toggle('is-active', chip.dataset.reviewPreset === 'default'));
    toast('已恢复到示例评分');
  });

  $$('[data-review-preset]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const preset = REVIEW_PRESETS[chip.dataset.reviewPreset];
      if (!preset) return;
      reviewValues = { ...preset };
      renderReviewSliders();
      updateReview();
      $$('.mini-chip').forEach((item) => item.classList.toggle('is-active', item === chip));
    });
  });

  $('#copyReview').addEventListener('click', () => {
    copyText(lastDiagnosis, '诊断意见已复制');
  });

  /* ---------------- checklist ---------------- */
  const CHECK_GROUPS = [
    {
      title: '选题与价值',
      number: 'A',
      note: '把“想做什么”变成“为谁解决什么”',
      items: [
        { id: 'one-line', text: '我能用一句话说清：为谁解决什么问题', hint: '去掉所有形容词，只保留人、场景和问题。' },
        { id: 'real-scene', text: '选题来自真实场景、课程或实验室，有初步访谈或数据', hint: '至少有 3 次访谈或 1 组现场观察记录。' },
        { id: 'prior-art', text: '我查过近 3 年文献、专利或竞品，知道别人做到哪', hint: '能说出 3 个已有方案和它们各自的局限。' }
      ]
    },
    {
      title: '方案与可行',
      number: 'B',
      note: '让评委相信：这件事你们一年内做得完',
      items: [
        { id: 'modules', text: '研究内容拆成 3–4 个可交付模块', hint: '每个模块都有输入、动作和输出，而不是一句“继续研究”。' },
        { id: 'route', text: '技术路线有输入、方法、输出和备选方案', hint: '关键实验失败时，Plan B 是什么？' },
        { id: 'schedule', text: '进度表覆盖申报期，关键节点可检查', hint: '至少写清 3 个里程碑和对应时间。' },
        { id: 'budget', text: '预算与任务匹配，不买“用不上的设备”', hint: '每一项预算都能对应一个具体任务或测试。' }
      ]
    },
    {
      title: '团队与保障',
      number: 'C',
      note: '不是凑人数，是把盲区补上',
      items: [
        { id: 'roles', text: '团队角色互补，每人有明确交付物', hint: '写成“谁在什么时间交付什么”更好。' },
        { id: 'mentor', text: '已与导师沟通，知道能提供的实验条件', hint: '导师是否愿意签字、能否提供设备/场地/数据？' },
        { id: 'risk', text: '有风险预案：数据、设备、成员变动', hint: '最可能失败的环节是什么，提前准备替代方案。' }
      ]
    },
    {
      title: '成果与规范',
      number: 'D',
      note: '让“做成了”可以被检查',
      items: [
        { id: 'outcomes', text: '预期成果可验证：报告 / 论文 / 专利 / 样机 / 软著 / 营收', hint: '每个成果都写清验收标准，而不只是“完成”。' },
        { id: 'format', text: '格式、引用、签字、附件已按学院通知逐项核对', hint: '文件命名、页数、盖章、签字一个都别漏。' }
      ]
    }
  ];

  const CHECK_KEY = 'xut_checklist_v1';
  let checkedItems = storage.get(CHECK_KEY, {});
  if (!checkedItems || typeof checkedItems !== 'object' || Array.isArray(checkedItems)) checkedItems = {};
  const checkList = $('#checkList');
  const progressRing = $('#progressRing');
  const checkPercent = $('#checkPercent');
  const checkFraction = $('#checkFraction');
  const checkMessage = $('#checkMessage');
  const checkNext = $('#checkNext');
  const headerCheckCount = $('#headerCheckCount');
  const checkItems = CHECK_GROUPS.flatMap((group) => group.items);
  let previousCheckedCount = checkItems.filter((item) => checkedItems[item.id]).length;

  function renderChecklist() {
    checkList.innerHTML = CHECK_GROUPS.map((group) => `
      <section class="check-group">
        <div class="check-group-head">
          <h3><span>${group.number}</span>${escapeHtml(group.title)}</h3>
          <small>${escapeHtml(group.note)}</small>
        </div>
        ${group.items.map((item) => `
          <label class="check-item ${checkedItems[item.id] ? 'is-done' : ''}">
            <input type="checkbox" data-check-id="${escapeHtml(item.id)}" ${checkedItems[item.id] ? 'checked' : ''}>
            <span class="check-item-copy">
              <strong>${escapeHtml(item.text)}</strong>
              <small>${escapeHtml(item.hint)}</small>
            </span>
          </label>
        `).join('')}
      </section>
    `).join('');
    updateChecklistSummary();
  }

  function updateChecklistSummary() {
    const count = checkItems.filter((item) => checkedItems[item.id]).length;
    const percent = Math.round((count / checkItems.length) * 100);
    progressRing.style.setProperty('--p', String(percent));
    checkPercent.textContent = `${percent}%`;
    checkFraction.textContent = `${count} / ${checkItems.length}`;
    headerCheckCount.textContent = `${count}/${checkItems.length}`;
    if (count === 0) {
      checkMessage.textContent = '从第一项开始，给申报书做一次体检。';
    } else if (count < 4) {
      checkMessage.textContent = '已经动起来了。先把“问题”和“证据”这两件事说清楚。';
    } else if (count < 8) {
      checkMessage.textContent = '骨架正在成形。接下来重点检查技术路线、进度和预算。';
    } else if (count < checkItems.length) {
      checkMessage.textContent = '已经很接近可提交状态，别在格式和附件上掉链子。';
    } else {
      checkMessage.textContent = '12 项全部完成。再按学院模板完整核对一次，就可以提交了。';
    }
    const nextItem = checkItems.find((item) => !checkedItems[item.id]);
    checkNext.textContent = nextItem ? nextItem.text : '全部完成：按学院模板核对格式、签字与附件';
    checkList.querySelectorAll('.check-item').forEach((label) => {
      const input = $('input', label);
      if (!input) return;
      label.classList.toggle('is-done', input.checked);
    });
    previousCheckedCount = count;
  }

  checkList.addEventListener('change', (event) => {
    const input = event.target.closest('[data-check-id]');
    if (!input) return;
    const before = checkItems.filter((item) => checkedItems[item.id]).length;
    if (input.checked) checkedItems[input.dataset.checkId] = true;
    else delete checkedItems[input.dataset.checkId];
    storage.set(CHECK_KEY, checkedItems);
    const after = checkItems.filter((item) => checkedItems[item.id]).length;
    updateChecklistSummary();
    if (after === checkItems.length && before < checkItems.length) {
      burstConfetti();
      toast('12 项全部完成，可以进入最后核对');
    }
  });

  let resetArmed = false;
  let resetTimer = null;
  const resetCheckButton = $('#resetCheck');
  const resetCheckOriginal = resetCheckButton.textContent;

  resetCheckButton.addEventListener('click', () => {
    if (!resetArmed) {
      resetArmed = true;
      resetCheckButton.textContent = '再点一次，确认重置';
      resetCheckButton.style.color = '#f0b09f';
      clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        resetArmed = false;
        resetCheckButton.textContent = resetCheckOriginal;
        resetCheckButton.style.color = '';
      }, 3200);
      return;
    }
    clearTimeout(resetTimer);
    resetArmed = false;
    resetCheckButton.textContent = resetCheckOriginal;
    resetCheckButton.style.color = '';
    checkedItems = {};
    storage.set(CHECK_KEY, checkedItems);
    renderChecklist();
    toast('自查清单已重置');
  });

  $('#downloadCheck').addEventListener('click', () => {
    const count = checkItems.filter((item) => checkedItems[item.id]).length;
    const percent = Math.round((count / checkItems.length) * 100);
    const pending = checkItems.filter((item) => !checkedItems[item.id]);
    const completed = checkItems.filter((item) => checkedItems[item.id]);
    const lines = [
      '创在西理 · 大创申报提交前自查报告',
      '================================',
      `生成时间：${formatDateTime(new Date())}`,
      `完成进度：${count} / ${checkItems.length}（${percent}%）`,
      '',
      '【待完成】',
      ...(pending.length
        ? pending.flatMap((item) => [`[ ] ${item.text}`, `    提示：${item.hint}`])
        : ['全部完成。建议再按学院模板核对一次格式与附件。']),
      '',
      '【已完成】',
      ...(completed.length ? completed.map((item) => `[✓] ${item.text}`) : ['暂无']),
      '',
      '说明：',
      '1. 本报告由本地网页根据勾选状态生成，不构成官方审核结论。',
      '2. 申报资格、时间、模板和评审规则，请以西安理工大学教务处及所在学院正式通知为准。',
      '3. 请再次核对签字、盖章、附件、文件命名和提交格式。'
    ];
    downloadText('西理工大创申报自检报告.txt', lines.join('\r\n'));
  });

  renderChecklist();

  /* ---------------- community ---------------- */
  const COMMUNITY_KEY = 'xut_community_v1';
  const POST_TAGS = ['经验帖', '提问', '组队', '资源'];
  const seedNow = Date.now();

  function createSeedPosts() {
    return [
      {
        id: 'post-seed-1',
        name: '金花路的梧桐',
        tag: '经验帖',
        content: '去年答辩前，我把 PPT 从“我们做了什么”改成了“我们解决了谁的什么问题”，评委追问明显少了。一个小建议：每一页只留一个判断句，剩下的交给你的嘴。',
        createdAt: seedNow - 1000 * 60 * 60 * 2,
        likes: 46,
        liked: false,
        replies: [
          { id: 'r1', name: '曲江晚风', content: '“一页一个判断句”太有用了，今晚就改。', createdAt: seedNow - 1000 * 60 * 55 },
          { id: 'r2', name: '匿名西理工人', content: '答辩时最怕念 PPT，评委也怕。', createdAt: seedNow - 1000 * 60 * 30 }
        ]
      },
      {
        id: 'post-seed-2',
        name: '大二在逃印包人',
        tag: '提问',
        content: '大二，想用“印刷包装 + AR”做书院门文创，会不会被评委觉得太“软”？技术上我们只能做轻量小程序。想听听做过数字媒体项目的同学怎么看。',
        createdAt: seedNow - 1000 * 60 * 60 * 5,
        likes: 18,
        liked: false,
        replies: [
          { id: 'r3', name: '书院门常客', content: '关键不是 AR 软不软，而是你有没有真实商户/游客需求。先访谈 10 个人再决定。', createdAt: seedNow - 1000 * 60 * 90 }
        ]
      },
      {
        id: 'post-seed-3',
        name: '曲江六楼',
        tag: '组队',
        content: '水利模型 + 前端可视化，已有导师意向。现在 3 人，缺 1 位会做数据大屏/交互的同学，曲江校区优先。项目方向是灌区节水监测，不画饼，先跑一个地块。',
        createdAt: seedNow - 1000 * 60 * 60 * 24,
        likes: 27,
        liked: false,
        replies: []
      },
      {
        id: 'post-seed-4',
        name: '图书馆常驻',
        tag: '资源',
        content: '整理了一份大创申报书写作顺序（不是模板）：先写“问题—方法—产出”一页逻辑图，再展开背景和进度；预算最后写，每一项都对应一个任务。需要的同学可以照着搭自己的框架。',
        createdAt: seedNow - 1000 * 60 * 60 * 48,
        likes: 63,
        liked: false,
        replies: [
          { id: 'r4', name: '材料搬砖人', content: '补充：先把预期成果写成可验收的，再倒推研究内容，会顺很多。', createdAt: seedNow - 1000 * 60 * 60 * 30 }
        ]
      },
      {
        id: 'post-seed-5',
        name: '材料搬砖人',
        tag: '经验帖',
        content: '避坑：预算里不要出现“买一台万能设备”。评委问“这个设备具体解决哪个实验环节”，答不上来就很扣分。宁可写测试费、耗材费、少量加工费，也别堆设备。',
        createdAt: seedNow - 1000 * 60 * 60 * 72,
        likes: 39,
        liked: false,
        replies: []
      },
      {
        id: 'post-seed-6',
        name: '匿名西理工人',
        tag: '提问',
        content: '想请教一下：大创中期检查如果实验数据不理想，应该如实写还是先修饰一下？导师说“如实”，但还是有点慌。',
        createdAt: seedNow - 1000 * 60 * 60 * 4,
        likes: 12,
        liked: false,
        replies: [
          { id: 'r5', name: '过路人', content: '如实写 + 分析原因 + 给调整方案。评委更怕你假装数据很好。', createdAt: seedNow - 1000 * 60 * 60 * 3 }
        ]
      }
    ];
  }

  let posts = storage.get(COMMUNITY_KEY, null);
  if (!Array.isArray(posts) || posts.length === 0) {
    posts = createSeedPosts();
    storage.set(COMMUNITY_KEY, posts);
  }
  const postList = $('#postList');
  const feedEmpty = $('#feedEmpty');
  const feedState = { filter: '全部', sort: 'new' };
  const openReplies = new Set();
  let selectedPostTag = '经验帖';
  let lastPostName = '';

  function renderPosts() {
    let visible = posts.filter((post) => feedState.filter === '全部' || post.tag === feedState.filter);
    if (feedState.sort === 'hot') {
      visible = [...visible].sort((a, b) => (b.likes || 0) - (a.likes || 0) || b.createdAt - a.createdAt);
    } else {
      visible = [...visible].sort((a, b) => b.createdAt - a.createdAt);
    }
    postList.innerHTML = visible.map((post) => {
      const replies = Array.isArray(post.replies) ? post.replies : [];
      const repliesOpen = openReplies.has(post.id);
      return `
        <article class="post-card" data-post-id="${escapeHtml(post.id)}">
          <header class="post-head">
            <div class="post-avatar" style="--hue:${hueFromString(post.name || '西理工人')}" aria-hidden="true">${escapeHtml((post.name || '西').slice(0, 1))}</div>
            <div class="post-author">
              <strong>${escapeHtml(post.name || '匿名西理工人')}</strong>
              <span>${escapeHtml(timeAgo(post.createdAt || Date.now()))} · ${escapeHtml(post.tag)}</span>
            </div>
            <span class="post-tag" data-tag="${escapeHtml(post.tag)}">${escapeHtml(post.tag)}</span>
          </header>
          <p class="post-body">${escapeHtml(post.content)}</p>
          <div class="post-actions">
            <button class="post-action ${post.liked ? 'is-liked' : ''}" type="button" data-like-post="${escapeHtml(post.id)}" aria-pressed="${Boolean(post.liked)}" aria-label="点赞这条帖子">
              <svg class="icon" aria-hidden="true"><use href="#i-heart"/></svg>
              <span>${Number(post.likes) || 0}</span>
            </button>
            <button class="post-action" type="button" data-reply-post="${escapeHtml(post.id)}" aria-expanded="${repliesOpen}" aria-label="回应这条帖子">
              <svg class="icon" aria-hidden="true"><use href="#i-message"/></svg>
              回应 <span>${replies.length}</span>
            </button>
          </div>
          ${repliesOpen ? `
            <div class="replies">
              ${replies.map((reply) => `
                <div class="reply-item"><strong>${escapeHtml(reply.name)}</strong><p>${escapeHtml(reply.content)}</p></div>
              `).join('')}
              <form class="reply-form" data-reply-form="${escapeHtml(post.id)}">
                <input type="text" maxlength="120" placeholder="写一句真实的回应…" aria-label="回应内容" required>
                <button type="submit">发送</button>
              </form>
            </div>
          ` : ''}
        </article>
      `;
    }).join('');
    feedEmpty.hidden = visible.length > 0;
    postList.hidden = visible.length === 0;
    $$('.chip[data-feed-filter]').forEach((chip) => {
      const active = chip.dataset.feedFilter === feedState.filter;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
  }

  function savePosts() {
    storage.set(COMMUNITY_KEY, posts);
  }

  postList.addEventListener('click', (event) => {
    const likeButton = event.target.closest('[data-like-post]');
    if (likeButton) {
      const post = posts.find((item) => item.id === likeButton.dataset.likePost);
      if (!post) return;
      post.liked = !post.liked;
      post.likes = Math.max(0, (Number(post.likes) || 0) + (post.liked ? 1 : -1));
      likeButton.classList.toggle('is-liked', post.liked);
      likeButton.setAttribute('aria-pressed', String(post.liked));
      const count = likeButton.querySelector('span');
      if (count) count.textContent = String(post.likes);
      savePosts();
      return;
    }
    const replyButton = event.target.closest('[data-reply-post]');
    if (replyButton) {
      const postId = replyButton.dataset.replyPost;
      if (openReplies.has(postId)) openReplies.delete(postId);
      else openReplies.add(postId);
      renderPosts();
      if (openReplies.has(postId)) {
        window.requestAnimationFrame(() => {
          const form = postList.querySelector(`[data-reply-form="${postId}"]`);
          if (form) form.querySelector('input').focus();
        });
      }
    }
  });

  postList.addEventListener('submit', (event) => {
    const form = event.target.closest('[data-reply-form]');
    if (!form) return;
    event.preventDefault();
    const postId = form.dataset.replyForm;
    const post = posts.find((item) => item.id === postId);
    if (!post) return;
    const input = form.querySelector('input');
    const content = input.value.trim();
    if (!content) {
      toast('先写一点内容再发送');
      return;
    }
    if (!Array.isArray(post.replies)) post.replies = [];
    post.replies.push({
      id: `reply-${Date.now()}`,
      name: lastPostName || '匿名西理工人',
      content,
      createdAt: Date.now()
    });
    openReplies.add(postId);
    savePosts();
    renderPosts();
    window.requestAnimationFrame(() => {
      const nextForm = postList.querySelector(`[data-reply-form="${postId}"]`);
      if (nextForm) nextForm.querySelector('input').focus();
    });
    toast('回应已保存到本机');
  });

  $('#feedFilters').addEventListener('click', (event) => {
    const chip = event.target.closest('[data-feed-filter]');
    if (!chip) return;
    feedState.filter = chip.dataset.feedFilter;
    renderPosts();
  });

  $('#feedSort').addEventListener('change', (event) => {
    feedState.sort = event.target.value;
    renderPosts();
  });

  const postName = $('#postName');
  const postContent = $('#postContent');
  const postCount = $('#postCount');
  const postTagPicker = $('#postTagPicker');

  postContent.addEventListener('input', () => {
    postCount.textContent = `${postContent.value.length} / 280`;
  });

  postTagPicker.addEventListener('click', (event) => {
    const choice = event.target.closest('[data-post-tag]');
    if (!choice) return;
    selectedPostTag = choice.dataset.postTag;
    $$('.tag-choice', postTagPicker).forEach((button) => {
      const active = button === choice;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  });

  $('#postForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const content = postContent.value.trim();
    if (content.length < 5) {
      toast('再多写一点吧，至少 5 个字');
      postContent.focus();
      return;
    }
    const name = postName.value.trim() || '匿名西理工人';
    lastPostName = name;
    const newPost = {
      id: `post-${Date.now()}`,
      name,
      tag: POST_TAGS.includes(selectedPostTag) ? selectedPostTag : '经验帖',
      content,
      createdAt: Date.now(),
      likes: 0,
      liked: false,
      replies: []
    };
    posts.unshift(newPost);
    savePosts();
    feedState.filter = '全部';
    feedState.sort = 'new';
    $('#feedSort').value = 'new';
    renderPosts();
    event.target.reset();
    postContent.value = '';
    postCount.textContent = '0 / 280';
    selectedPostTag = '经验帖';
    $$('.tag-choice', postTagPicker).forEach((button, index) => {
      const active = index === 0;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    toast('已发布到本机交流区');
    postList.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
  });

  $$('.hot-tags [data-hot-tag]').forEach((button) => {
    button.addEventListener('click', () => {
      const tag = button.dataset.hotTag;
      const prefix = `#${tag}# `;
      if (!postContent.value.includes(prefix)) postContent.value = `${prefix}${postContent.value}`;
      postContent.focus();
      postContent.setSelectionRange(postContent.value.length, postContent.value.length);
      postCount.textContent = `${postContent.value.length} / 280`;
    });
  });

  renderPosts();

  /* ---------------- reveal helper for footer year ---------------- */
  $('#year').textContent = String(new Date().getFullYear());

  /* ---------------- confetti ---------------- */
  const confettiCanvas = $('#confettiCanvas');
  const confettiContext = confettiCanvas.getContext('2d');
  let confettiFrame = null;

  function resizeConfetti() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    confettiCanvas.width = Math.floor(window.innerWidth * dpr);
    confettiCanvas.height = Math.floor(window.innerHeight * dpr);
    confettiContext.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener('resize', resizeConfetti);
  resizeConfetti();

  function burstConfetti() {
    if (reduceMotion) return;
    if (confettiFrame) window.cancelAnimationFrame(confettiFrame);
    const colors = ['#dfae5b', '#f0c67a', '#6c4bb4', '#c34b38', '#2f7f7a', '#f4efe5'];
    const width = window.innerWidth;
    const height = window.innerHeight;
    const particles = Array.from({ length: 110 }, () => ({
      x: width * (0.25 + Math.random() * 0.5),
      y: height * (0.25 + Math.random() * 0.15),
      vx: (Math.random() - 0.5) * 9,
      vy: -5 - Math.random() * 7,
      size: 4 + Math.random() * 5,
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.2,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 1
    }));
    const start = performance.now();
    const draw = (now) => {
      const elapsed = now - start;
      confettiContext.clearRect(0, 0, width, height);
      particles.forEach((particle) => {
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.vy += 0.22;
        particle.vx *= 0.992;
        particle.rotation += particle.spin;
        particle.life = Math.max(0, 1 - elapsed / 2600);
        confettiContext.save();
        confettiContext.globalAlpha = particle.life;
        confettiContext.translate(particle.x, particle.y);
        confettiContext.rotate(particle.rotation);
        confettiContext.fillStyle = particle.color;
        confettiContext.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size * 0.55);
        confettiContext.restore();
      });
      if (elapsed < 2600) confettiFrame = window.requestAnimationFrame(draw);
      else {
        confettiContext.clearRect(0, 0, width, height);
        confettiFrame = null;
      }
    };
    confettiFrame = window.requestAnimationFrame(draw);
  }

  /* ---------------- deadline / route wizard ---------------- */
  let wizardState = { step: 0, year: '', interest: '', hours: '' };

  function topicByIdSafe(id) {
    return TOPICS.find((topic) => topic.id === id);
  }

  function wizardResultData() {
    const interest = wizardState.interest;
    const trackMap = {
      research: { name: '创新训练项目', icon: '研', note: '把一个问题研究透，用实验、调研或仿真回答它。' },
      product: { name: '创业训练项目', icon: '创', note: '把原型放到真实用户面前，验证需求、成本和可持续性。' },
      business: { name: '创业训练项目', icon: '业', note: '先跑通一门小生意，再考虑是否进入创业实践。' }
    };
    const track = trackMap[interest] || trackMap.research;
    const topicIds = interest === 'research'
      ? ['water-irrigation', 'pump-health', 'in-situ-measure']
      : interest === 'product'
        ? ['kiwi-sorter', 'green-pack', 'campus-access']
        : ['kiwi-sorter', 'green-pack', 'city-ar'];
    const topics = topicIds.map(topicByIdSafe).filter(Boolean);
    const yearActions = {
      '大一': [
        '先加入一支高年级团队，承担一个明确的小模块；不要急着独自当负责人。',
        '本月参加 1 次实验室开放日或项目组会，看看真实的大创在做什么。',
        '把“想做什么”写成 3 个问题，找 2 位学长学姐各聊 20 分钟。'
      ],
      '大二': [
        '可以作为核心成员申报，尽快补齐 1 个与你互补的角色。',
        '带 1 页想法约导师做一次 20 分钟验证，别只问“能不能带”。',
        '用 2 周完成 5 次用户/场景访谈，再决定最终题目。'
      ],
      '大三': [
        '争取做负责人，把大创与学科竞赛、毕业设计串成一条线。',
        '先锁定实验条件、数据来源和导师可提供的支持。',
        '把申报书拆成 3 个里程碑倒排，留出至少 2 周缓冲。'
      ],
      '大四': [
        '时间有限，优先加入成熟团队，或选择能复用毕设数据的延伸题目。',
        '提前确认结题时间与求职、升学的时间冲突。',
        '把个人任务压缩到一个可独立交付的模块。'
      ],
      '研究生': [
        '研究生通常不能作为项目负责人，更适合作为技术指导或合作者。',
        '帮助本科生团队补齐实验设计、数据规范和文献综述。',
        '以学院正式通知为准，确认团队主体资格和参与方式。'
      ]
    };
    const actions = [...(yearActions[wizardState.year] || yearActions['大二'])];
    if (wizardState.hours === 'low') {
      actions.push('每周投入 5 小时以内：只承担 1 个可交付模块，别承诺做负责人。');
    } else if (wizardState.hours === 'high') {
      actions.push('每周投入 10 小时以上：可以挑战完整闭环，但要给实验返工留出机动时间。');
    } else {
      actions.push('每周投入 5–10 小时：把时间固定到日历上，比“有空就做”更靠谱。');
    }
    const extraNote = interest === 'business' && ['大三', '大四'].includes(wizardState.year)
      ? '如果项目已有注册主体、真实营收或合同，可以再向学院了解创业实践项目的申报条件。'
      : '赛道名称和条件以学校当年通知为准，这里只是帮你缩小选择范围。';
    return { track, topics, actions: actions.slice(0, 4), extraNote };
  }

  function wizardMarkup() {
    const dots = [0, 1, 2].map((step) => `<i class="${wizardState.step === step ? 'is-active' : ''}"></i>`).join('');
    if (wizardState.step === 0) {
      return `
        <div class="wizard-head">
          <span class="dialog-kicker">30 SEC · 申报路线向导</span>
          <div class="wizard-steps" aria-hidden="true">${dots}</div>
        </div>
        <h2 class="dialog-title" id="dialogTitle">先认识一下你</h2>
        <p class="dialog-lead">三个问题，帮你把“我该从哪开始”缩成一条能执行的路线。</p>
        <p class="wizard-question">你现在是？</p>
        <p class="wizard-sub">不同年级，适合的起点不一样。</p>
        <div class="wizard-options">
          ${['大一', '大二', '大三', '大四', '研究生'].map((year) => `
            <label class="wizard-option">
              <input type="radio" name="wizardYear" value="${year}" ${wizardState.year === year ? 'checked' : ''}>
              <span>${year}<small>${year === '研究生' ? '技术指导 / 合作者' : '本科生'}</small></span>
            </label>
          `).join('')}
        </div>
        <div class="wizard-actions">
          <button class="btn btn-outline btn-sm" type="button" data-close-dialog>先不做了</button>
          <button class="btn btn-ink btn-sm" type="button" data-wizard-next ${wizardState.year ? '' : 'disabled'}>下一步 <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></button>
        </div>
      `;
    }
    if (wizardState.step === 1) {
      return `
        <div class="wizard-head">
          <span class="dialog-kicker">30 SEC · 申报路线向导</span>
          <div class="wizard-steps" aria-hidden="true">${dots}</div>
        </div>
        <h2 class="dialog-title" id="dialogTitle">你更想把什么做成？</h2>
        <p class="dialog-lead">没有标准答案。选你现在最想投入的那个，路线会随之调整。</p>
        <p class="wizard-question">我更想……</p>
        <div class="wizard-options">
          <label class="wizard-option"><input type="radio" name="wizardInterest" value="research" ${wizardState.interest === 'research' ? 'checked' : ''}><span>研究一个问题<small>实验 / 调研 / 仿真</small></span></label>
          <label class="wizard-option"><input type="radio" name="wizardInterest" value="product" ${wizardState.interest === 'product' ? 'checked' : ''}><span>做出一个产品<small>原型 / 用户 / 迭代</small></span></label>
          <label class="wizard-option"><input type="radio" name="wizardInterest" value="business" ${wizardState.interest === 'business' ? 'checked' : ''}><span>跑通一门生意<small>市场 / 成本 / 运营</small></span></label>
        </div>
        <p class="wizard-question" style="margin-top:22px">每周能投入多少？</p>
        <div class="wizard-options">
          <label class="wizard-option"><input type="radio" name="wizardHours" value="low" ${wizardState.hours === 'low' ? 'checked' : ''}><span>5 小时以内<small>稳一点，小步走</small></span></label>
          <label class="wizard-option"><input type="radio" name="wizardHours" value="mid" ${wizardState.hours === 'mid' ? 'checked' : ''}><span>5–10 小时<small>比较常见的节奏</small></span></label>
          <label class="wizard-option"><input type="radio" name="wizardHours" value="high" ${wizardState.hours === 'high' ? 'checked' : ''}><span>10 小时以上<small>冲一冲完整闭环</small></span></label>
        </div>
        <div class="wizard-actions">
          <button class="btn btn-outline btn-sm" type="button" data-wizard-back>上一步</button>
          <button class="btn btn-ink btn-sm" type="button" data-wizard-generate ${wizardState.interest && wizardState.hours ? '' : 'disabled'}>生成路线 <svg class="icon" aria-hidden="true"><use href="#i-spark"/></svg></button>
        </div>
      `;
    }
    const result = wizardResultData();
    return `
      <div class="wizard-head">
        <span class="dialog-kicker">YOUR ROUTE · 路线已生成</span>
        <div class="wizard-steps" aria-hidden="true">${dots}</div>
      </div>
      <h2 class="dialog-title" id="dialogTitle">你的申报路线，长这样。</h2>
      <p class="dialog-lead">${escapeHtml(wizardState.year)} · 每周投入 ${wizardState.hours === 'low' ? '5 小时以内' : wizardState.hours === 'high' ? '10 小时以上' : '5–10 小时'}。先从最匹配的赛道和 3 个动作开始。</p>
      <div class="wizard-result">
        <div class="result-track">
          <div class="result-track-icon" aria-hidden="true">${result.track.icon}</div>
          <div><span>推荐先了解</span><strong>${result.track.name}</strong></div>
        </div>
        <div class="result-section">
          <h4>为什么是这条</h4>
          <p>${escapeHtml(result.track.note)}</p>
        </div>
        <div class="result-section">
          <h4>3 个可以继续拆的选题</h4>
          <div class="result-topics">
            ${result.topics.map((topic) => `
              <button class="result-topic" type="button" data-result-topic="${escapeHtml(topic.id)}">
                <span>${topic.num}</span>${escapeHtml(topic.title)}
                <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg>
              </button>
            `).join('')}
          </div>
        </div>
        <div class="result-section">
          <h4>本周先做的 4 件小事</h4>
          <ol class="result-list">${result.actions.slice(0, 4).map((action) => `<li>${escapeHtml(action)}</li>`).join('')}</ol>
        </div>
        <div class="result-actions">
          <button class="btn btn-ink btn-sm" type="button" data-wizard-topics>去选题库看看 <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></button>
          <button class="btn btn-outline btn-sm" type="button" data-wizard-restart>重新选一次</button>
        </div>
      </div>
      <p class="dialog-note">${escapeHtml(result.extraNote)} 本路线由页面规则生成，仅作个人规划参考；正式申报请以学校和学院通知为准。</p>
    `;
  }

  function paintWizard() {
    dialogContent.innerHTML = wizardMarkup();
    const card = $('.dialog-card', dialog);
    if (card) card.scrollTop = 0;
    bindWizard();
  }

  function openRouteWizard() {
    wizardState = { step: 0, year: '', interest: '', hours: '' };
    openDialog(wizardMarkup(), { wide: true });
    bindWizard();
  }

  function bindWizard() {
    const nextButton = $('[data-wizard-next]', dialogContent);
    if (nextButton) {
      nextButton.addEventListener('click', () => {
        if (!wizardState.year) return;
        wizardState.step = 1;
        paintWizard();
      });
    }
    dialogContent.querySelectorAll('input[name="wizardYear"]').forEach((input) => {
      input.addEventListener('change', () => {
        wizardState.year = input.value;
        if (nextButton) nextButton.disabled = false;
      });
    });

    const generateButton = $('[data-wizard-generate]', dialogContent);
    dialogContent.querySelectorAll('input[name="wizardInterest"]').forEach((input) => {
      input.addEventListener('change', () => {
        wizardState.interest = input.value;
        if (generateButton) generateButton.disabled = !(wizardState.interest && wizardState.hours);
      });
    });
    dialogContent.querySelectorAll('input[name="wizardHours"]').forEach((input) => {
      input.addEventListener('change', () => {
        wizardState.hours = input.value;
        if (generateButton) generateButton.disabled = !(wizardState.interest && wizardState.hours);
      });
    });
    if (generateButton) {
      generateButton.addEventListener('click', () => {
        if (!wizardState.interest || !wizardState.hours) return;
        wizardState.step = 2;
        paintWizard();
      });
    }

    const backButton = $('[data-wizard-back]', dialogContent);
    if (backButton) {
      backButton.addEventListener('click', () => {
        wizardState.step = 0;
        paintWizard();
      });
    }
    const restartButton = $('[data-wizard-restart]', dialogContent);
    if (restartButton) {
      restartButton.addEventListener('click', () => {
        wizardState = { step: 0, year: '', interest: '', hours: '' };
        paintWizard();
      });
    }
    const topicsButton = $('[data-wizard-topics]', dialogContent);
    if (topicsButton) {
      topicsButton.addEventListener('click', () => {
        closeDialog();
        window.setTimeout(() => {
          $('#topics').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
        }, 80);
      });
    }
    dialogContent.querySelectorAll('[data-result-topic]').forEach((button) => {
      button.addEventListener('click', () => openTopic(button.dataset.resultTopic));
    });
  }

  document.addEventListener('click', (event) => {
    const routeButton = event.target.closest('[data-open-route]');
    if (routeButton) {
      event.preventDefault();
      closeMenu();
      openRouteWizard();
      return;
    }
    const closeButton = event.target.closest('[data-close-dialog]');
    if (closeButton) {
      event.preventDefault();
      closeDialog();
    }
  });

  /* ---------------- init ---------------- */
  updateScrollUI();
})();

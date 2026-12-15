(() => {
  'use strict';

  const POLL_MS = 30000;
  let started = false;

  // Include the creation timestamp to distinguish reused IDs after a database reset.
  const orderKey = order => `${Number(order.id)}:${String(order.created_at || '')}`;

  function updateState(previous, orders) {
    const keys = orders.map(orderKey);
    const available = new Set(keys);
    if (!previous) {
      return { state: { seen: keys, notices: [] }, added: 0 };
    }
    const seen = new Set(previous.seen);
    const fresh = keys.filter(key => !seen.has(key));
    const notices = previous.notices.filter(item => available.has(item.key));
    const newItems = fresh.map(key => ({ key, read: false }));
    return {
      state: { seen: [...new Set([...seen, ...keys])], notices: [...newItems, ...notices] },
      added: fresh.length
    };
  }

  function start({ user, loadOrders, viewOrder } = {}) {
    if (started || user?.role !== 'owner') return;
    const host = document.querySelector('.workspace-topbar-right');
    if (!host || typeof loadOrders !== 'function' || typeof viewOrder !== 'function') return;
    started = true;

    const storageKey = user.id == null ? null : `tintala.owner-notices.v1.${user.id}`;
    let state = null;
    let orders = new Map();
    let busy = false;
    let soundContext = null;
    let soundEnabled = false;
    let toastTimer;

    function readState() {
      try {
        if (!storageKey) return null;
        const data = JSON.parse(localStorage.getItem(storageKey));
        if (!data || !Array.isArray(data.seen) || !Array.isArray(data.notices)) return null;
        if (!data.seen.every(key => typeof key === 'string') ||
            !data.notices.every(item => item && typeof item.key === 'string' && typeof item.read === 'boolean')) return null;
        return data;
      } catch { return null; }
    }

    function saveState() {
      try {
        if (storageKey) localStorage.setItem(storageKey, JSON.stringify(state));
      } catch { /* Notifications still work in memory. */ }
    }

    const widget = document.createElement('div');
    widget.className = 'owner-notifications';
    widget.innerHTML = `
      <button type="button" class="owner-notifications-bell" aria-label="Order notifications"
              aria-expanded="false" aria-controls="ownerNotificationsPanel">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>
        </svg>
        <span class="owner-notifications-badge" hidden>0</span>
      </button>
      <section id="ownerNotificationsPanel" class="owner-notifications-panel" aria-label="New printing jobs" hidden>
        <div class="owner-notifications-stripe" aria-hidden="true"></div>
        <div class="owner-notifications-heading"><div><strong>Notifications</strong><small>New printing jobs</small></div>
          <button type="button" class="owner-notifications-mark">Mark all as read</button></div>
        <div class="owner-notifications-list"></div>
        <div class="owner-notifications-footer"><button type="button" class="owner-notifications-sound" aria-pressed="false">Sound: Off</button><small class="owner-notifications-status" role="status">Checking for orders...</small></div>
      </section>`;
    host.prepend(widget);
    const bell = widget.querySelector('.owner-notifications-bell');
    const badge = widget.querySelector('.owner-notifications-badge');
    const panel = widget.querySelector('.owner-notifications-panel');
    const list = widget.querySelector('.owner-notifications-list');
    const markAll = widget.querySelector('.owner-notifications-mark');
    const sound = widget.querySelector('.owner-notifications-sound');
    const status = widget.querySelector('.owner-notifications-status');
    const toast = document.createElement('div');
    toast.className = 'owner-notifications-toast';
    toast.setAttribute('role', 'status');
    toast.hidden = true;
    document.body.append(toast);

    function closePanel() {
      panel.hidden = true;
      bell.setAttribute('aria-expanded', 'false');
    }

    function render() {
      const notices = (state?.notices || []).filter(item => orders.has(item.key));
      const count = notices.filter(item => !item.read).length;
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = count === 0;
      bell.setAttribute('aria-label', `Order notifications, ${count} unread`);
      markAll.disabled = count === 0;
      list.replaceChildren();
      if (!notices.length) {
        const empty = document.createElement('p');
        empty.className = 'owner-notifications-empty';
        empty.textContent = 'No new printing jobs yet.';
        list.append(empty);
        return;
      }
      // Display unread entries first, followed by previously read entries.
      const sorted = [...notices].sort((a, b) => Number(a.read) - Number(b.read));
      for (const item of sorted.slice(0, 50)) {
        const order = orders.get(item.key);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'owner-notifications-item';
        if (!item.read) button.classList.add('is-unread');
        const title = document.createElement('strong');
        title.textContent = 'New printing job received';
        const details = document.createElement('span');
        details.textContent = `${order.customer_name || 'Customer'} · ${order.title || 'Print job'}`;
        const info = document.createElement('small');
        info.textContent = `${order.job_code || 'Order'} · ${order.paper_size || 'Paper'} · ${order.copies || 1} ${Number(order.copies) === 1 ? 'copy' : 'copies'}`;
        const action = document.createElement('span');
        action.className = 'owner-notifications-action';
        action.textContent = 'View Order';
        button.append(title, details, info, action);
        button.addEventListener('click', async () => {
          if (document.getElementById('jobDetailsDialog')) return;
          state = readState() || state;
          const notice = state.notices.find(entry => entry.key === item.key);
          if (notice) notice.read = true;
          saveState();
          render();
          closePanel();
          try { await viewOrder(Number(order.id)); }
          catch { status.textContent = 'Unable to open order. Please try again.'; }
        });
        list.append(button);
      }
    }

    function announce(count) {
      toast.textContent = count === 1 ? 'New printing job received!' : `${count} new printing jobs received!`;
      toast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.hidden = true; }, 6000);
      if (!soundEnabled || soundContext?.state !== 'running') return;
      try {
        const oscillator = soundContext.createOscillator();
        const volume = soundContext.createGain();
        oscillator.frequency.value = 740;
        volume.gain.setValueAtTime(0.06, soundContext.currentTime);
        volume.gain.exponentialRampToValueAtTime(0.001, soundContext.currentTime + 0.18);
        oscillator.connect(volume).connect(soundContext.destination);
        oscillator.start();
        oscillator.stop(soundContext.currentTime + 0.2);
      } catch { /* Sound failure must not interrupt notification delivery. */ }
    }

    async function check() {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const response = await loadOrders();
        if (!Array.isArray(response?.data)) throw new Error('Invalid order response');
        const unique = new Map();
        for (const order of response.data) {
          if (Number.isSafeInteger(Number(order?.id)) && Number(order.id) > 0) unique.set(orderKey(order), order);
        }
        const latest = [...unique.values()].sort((a, b) => Number(b.id) - Number(a.id));
        orders = new Map(latest.map(order => [orderKey(order), order]));
        const result = updateState(readState() || state, latest);
        state = result.state;
        saveState();
        render();
        status.textContent = 'Checks every 30 seconds';
        if (result.added) announce(result.added);
      } catch {
        status.textContent = 'Could not check orders. Will retry.';
      } finally { busy = false; }
    }

    bell.addEventListener('click', () => {
      if (!panel.hidden) { closePanel(); return; }
      panel.hidden = false;
      bell.setAttribute('aria-expanded', 'true');
      check();
    });
    markAll.addEventListener('click', () => {
      state = readState() || state;
      if (!state) return;
      state.notices.forEach(item => { item.read = true; });
      saveState();
      render();
    });
    sound.addEventListener('click', async () => {
      if (soundEnabled) {
        soundEnabled = false;
      } else {
        try {
          const Audio = window.AudioContext || window.webkitAudioContext;
          if (!Audio) throw new Error('Audio unavailable');
          soundContext ||= new Audio();
          await soundContext.resume();
          soundEnabled = soundContext.state === 'running';
        } catch { soundEnabled = false; }
      }
      sound.textContent = `Sound: ${soundEnabled ? 'On' : 'Off'}`;
      sound.setAttribute('aria-pressed', String(soundEnabled));
    });
    document.addEventListener('click', event => { if (!widget.contains(event.target)) closePanel(); });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !panel.hidden) { closePanel(); bell.focus(); }
    });
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    window.addEventListener('storage', event => {
      if (storageKey && event.key === storageKey && !busy) {
        const saved = readState();
        if (saved && JSON.stringify(saved) !== JSON.stringify(state)) { state = saved; render(); }
      }
    });
    window.setInterval(check, POLL_MS);
    check();
  }

  window.TintalaOwnerNotifications = { start };
})();

const origin = 'https://challenges.cloudflare.com';
let loading;

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = origin + '/turnstile/v0/api.js?render=explicit';
    script.async = true;
    const timeout = setTimeout(fail, 10000);
    function fail() {
      clearTimeout(timeout);
      script.remove();
      reject(new Error('Verification unavailable'));
    }
    script.onerror = fail;
    script.onload = () => {
      if (!window.turnstile) return fail();
      clearTimeout(timeout);
      resolve(window.turnstile);
    };
    document.head.append(script);
  }).catch((error) => { loading = undefined; throw error; });
  return loading;
}

export function createHaloTurnstile(container, sitekey, load = loadTurnstile) {
  if (!sitekey) return null;
  let widget, api, token, mounting;
  let generation = 0;
  function mount() {
    if (widget != null) return Promise.resolve();
    return mounting ??= (async () => {
      const view = generation;
      try {
        api = await load();
        if (view !== generation) return;
        const clearToken = () => { if (view === generation) token = undefined; };
        container.textContent = '';
        widget = api.render(container, {
          sitekey, size: 'compact', appearance: 'interaction-only', 'response-field': false,
          callback(value) { if (view === generation) token = value; },
          'expired-callback': clearToken,
          'timeout-callback': clearToken,
          'error-callback'() { clearToken(); return false; },
        });
      } catch {
        if (view === generation) container.textContent = 'Verification could not load. Try again.';
      } finally {
        if (view === generation) mounting = undefined;
      }
    })();
  }
  return {
    mount,
    takeToken() { const value = token; token = undefined; return value; },
    remove() {
      generation++;
      token = undefined;
      mounting = undefined;
      if (widget != null) api.remove(widget);
      widget = undefined;
      container.textContent = '';
    },
  };
}

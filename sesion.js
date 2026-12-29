// Sesión del equipo (fase 2; rehecha el 20/11/2026 con las observaciones de Luis). Va en TODAS las páginas del equipo:
//   <script src="sesion.js" data-pagina="inicio"></script>   (en consentimiento/ y nota/: src="../sesion.js")
// · Se entra con Usuario (luis, yiyi, kat, ipad…) + PIN de 6 números y "Entrar". Sin botones de personas ni teclado.
// · La clave maestra del estudio solo se pide al crear un PIN o en un aparato nuevo; al escribirla, el aparato queda registrado.
// · Cada perfil ve los módulos de su tipo de acceso: data-ver="nota panel" sale si tiene alguno; "dueno" = solo dueños.
// · Sin usarse: el iPad se cierra a las 8 horas (Luis, 12/12; antes 6); los demás perfiles, a las 48 horas (Luis, 25/11). Lo que estaba a medias no se pierde.
// · Al entrar otra persona, siempre llega al Inicio. "Cambiar de persona" solo está en el Inicio, y pregunta antes.
// · Toda petición al Apps Script lleva la sesión; el servidor revisa que valga y que el perfil tenga acceso.
// · Casita: los elementos con class="yp-casita" quedan fijos arriba (los estilos van aquí para que sean iguales en todas).
(function () {
  'use strict';
  var AS_URL = 'https://script.google.com/macros/s/AKfycbwJhAO5anQhZ_tzZ7f6jSE133AxFzSLU2rXkVH1vdtH9SlkMlbnvdjbez3786HIEhAf/exec';
  var yo = document.currentScript, PAG = (yo && yo.getAttribute('data-pagina')) || 'inicio';
  var INICIO = PAG === 'consentimiento' || PAG === 'nota' ? '../' : './';
  // Qué módulo pide cada página ('*' = todos; 'dueno' = solo dueños)
  var PAGINAS = { inicio: '*', ayuda: '*', consentimiento: 'consentimiento', fichas: 'fichas', nota: 'nota', panel: 'panel', clientas: 'clientas', config: 'config', perfiles: 'dueno', avisos: 'avisos', ligar: 'dueno', precios: 'precios catalogo pedidos', catalogo: 'catalogo', pedidos: 'pedidos', bazar: 'pedidos precios catalogo', citas: 'citas agendar', tareas: 'tareas', finanzas: 'finanzas', tablero: 'finanzas', caja: 'caja finanzas', pendientes: 'nota panel' };
  var HORA = 60 * 60 * 1000, LIMITE = { ipad: 8 * HORA, otro: 48 * HORA };
  var K = { clave: 'yp_pink_clave', sesion: 'yp_sesion', act: 'yp_actividad' };
  // Sin la clave del aparato, las páginas usan esta marca: el servidor deja pasar con la sesión con PIN (Pink.gs pinkCheckClave)
  var CON_SESION = 'con-sesion-pin';
  // Fuera de yiyipash.com (una copia en la computadora) no hay servidor: se comporta como dueño, sin pedir nada
  var SIN_SERVIDOR = !/(\.github\.io|(^|\.)yiyipash\.com|^localhost|^127\.0\.0\.1)$/.test(location.hostname);

  // (12/12) ¿El navegador deja guardar? Si no (memoria bloqueada), se avisa al entrar. La navegación privada de Safari sí deja
  // guardar mientras la pestaña siga abierta y no se puede detectar sin falsos avisos: por eso solo se avisa si falla de verdad.
  var SIN_MEMORIA = (function () { try { var k = 'yp_prueba_memoria'; localStorage.setItem(k, '1'); var ok = localStorage.getItem(k) === '1'; localStorage.removeItem(k); return !ok; } catch (e) { return true; } })();
  var ls = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} },
  };
  // Tema: Claro u Oscuro (Luis, 02/12; antes Normal / Rosa suave / Ciruela del 30/11). Un solo botón con sol y luna en el Inicio;
  // queda guardado en el aparato (yp_tema). Los valores viejos siguen valiendo: normal = Claro, ciruela u oscuro = Oscuro,
  // y "suave" (Rosa suave, que se quitó) pasa a Claro. Se aplica antes de pintar para que no parpadee.
  // La nota y el consentimiento siempre van en Claro (los ve la clienta y llevan la firma).
  var tema = function () { var t = ls.get('yp_tema'); return t === 'ciruela' || t === 'oscuro' ? 'ciruela' : 'normal'; };
  var SIN_TEMA = PAG === 'nota' || PAG === 'consentimiento';
  function ponerTema(t) {
    var h = document.documentElement;
    h.classList.remove('yp-suave', 'yp-ciruela', 'yp-oscuro');
    h.setAttribute('data-yp-pag', PAG);
    if (!SIN_TEMA && t !== 'normal') h.classList.add('yp-' + t);
  }
  ponerTema(tema());
  try { localStorage.removeItem('yp_perfiles'); localStorage.removeItem('yp_aparato'); } catch (e) {}   // de la primera versión
  function leerSesion() {
    try {
      var s = JSON.parse(ls.get(K.sesion) || 'null');
      if (!s || !s.token || !s.modulos) return null;          // sin "modulos" = sesión de la primera versión: se vuelve a entrar
      var exp = Number(String(s.token).split('.')[1]) || 0;
      return exp > Date.now() ? s : null;
    } catch (e) { return null; }
  }
  try { if (leerSesion() && !ls.get(K.clave)) ls.set(K.clave, CON_SESION); } catch (e) {}
  var limiteDe = function (s) { return s && s.clave_rol === 'ipad' ? LIMITE.ipad : LIMITE.otro; };
  // Módulos por persona (12/12, Luis): ni un Dueño los ve solo por serlo; los tiene que tener en su perfil (lo revisa también el servidor)
  var PERSONALES = ['finanzas', 'caja'];
  function puede(s, lista) {
    if (!s) return false;
    var l = String(lista || '').split(/\s+/).filter(Boolean);
    if (l.some(function (m) { return PERSONALES.indexOf(m) >= 0 && (s.modulos || []).indexOf(m) >= 0; })) return true;
    l = l.filter(function (m) { return PERSONALES.indexOf(m) < 0; });
    if (!l.length) return false;
    if (s.clave_rol === 'dueno') return true;
    return l.some(function (m) { return m === '*' || (m !== 'dueno' && s.modulos.indexOf(m) >= 0); });
  }

  // ── Toda petición al Apps Script lleva la sesión ─────────────────────
  // (12/12) Si el servidor contesta que no hay sesión válida ("Tu sesión ya no vale…" o "Clave de equipo incorrecta",
  // p. ej. el iPad pasó 8 h sin usarse o Safari en navegación privada borró la memoria), la página NO ve ese error:
  // sale la pantalla de Entrar encima (lo capturado sigue detrás), y al entrar la misma petición se manda otra vez con la
  // sesión nueva. Es seguro repetirla: el servidor la rechazó antes de hacer nada. "Sin acceso" no entra aquí.
  var fetch0 = window.fetch.bind(window);
  var SIN_SESION = /sesión ya no vale|Clave de equipo incorrecta/i;
  var AVISO_CERRADA = 'Tu sesión se cerró. Vuelve a entrar con tu PIN.';
  var esperaEntrar = null, soltarEntrar = null;
  function pedirEntrar() {
    if (!esperaEntrar) {
      esperaEntrar = new Promise(function (res) { soltarEntrar = res; });
      cerrar(AVISO_CERRADA);
    }
    return esperaEntrar;
  }
  function conSesion(init, forzar) {
    if (!init || typeof init.body !== 'string' || init.body.charAt(0) !== '{') return init;
    var s = leerSesion();
    if (!s) return init;
    try { var b = JSON.parse(init.body); if (!b.sesion || forzar) { b.sesion = s.token; return Object.assign({}, init, { body: JSON.stringify(b) }); } } catch (e) {}
    return init;
  }
  window.fetch = function (url, init) {
    var u = String(url && url.url || url || ''), api = /\/exec(\?|$)/.test(u);
    if (!api) return fetch0(url, init);
    var accion = ''; try { accion = String(JSON.parse(init.body).action || ''); } catch (e) {}
    var intento = function (n) {
      return fetch0(url, conSesion(init, n > 0)).then(function (r) {
        if (n > 1 || /^consent_perf_(entrar|crear_pin)$/.test(accion)) return r;
        return r.clone().json().then(function (j) {
          if (!(j && !j.ok && SIN_SESION.test(j.error || ''))) return r;
          return pedirEntrar().then(function () { return intento(n + 1); });
        }, function () { return r; });
      });
    };
    return intento(0);
  };
  function api(action, data) {
    var body = Object.assign({ action: action, clave: ls.get(K.clave) || '' }, data || {});
    return fetch0(AS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body), redirect: 'follow' })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.error || 'Error del servidor'); return j.data; });
  }

  // ── Estilos (todo con prefijo ys- / yp-) ─────────────────────────────
  var css = document.createElement('style');
  css.textContent = [
    // Rediseño "App limpia" (Luis, 13/12): una sola letra (Plus Jakarta Sans), gris claro y el rosa solo en lo importante.
    // Colores propios del menú y la pantalla de Entrar (--yp-*): valen también en la nota, que tiene otras variables.
    ':root{--yp-bg:#f5f5f7;--yp-s:#ffffff;--yp-fg:#18181b;--yp-mu:#5b5b66;--yp-ln:#e4e4e7;--yp-ac:#c42a6e;--yp-ac2:#fce7f1;--yp-on:#ffffff;',
    '--yp-font:"Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",sans-serif}',
    ':root.yp-ciruela{--yp-bg:#111113;--yp-s:#1b1b1f;--yp-fg:#f4f4f5;--yp-mu:#a1a1aa;--yp-ln:#2e2e33;--yp-ac:#f06ba8;--yp-ac2:#2a1c23;--yp-on:#111113}',
    '.ys-capa{position:fixed;inset:0;z-index:2147483000;background:var(--yp-bg);color:var(--yp-fg);font-family:var(--yp-font);font-size:15px;line-height:1.45;overflow:auto;',
    'padding:calc(18px + env(safe-area-inset-top,0px)) max(16px,env(safe-area-inset-right,0px)) 32px max(16px,env(safe-area-inset-left,0px))}',
    '.ys-in{max-width:400px;margin:0 auto;display:grid;gap:14px}',
    '.ys-marca{display:flex;align-items:center;gap:10px;margin-top:8px}.ys-marca img{width:44px;height:44px;border-radius:12px;display:block}',
    '.ys-marca b{display:block;font-size:16px;font-weight:800;letter-spacing:-.2px}.ys-marca small{color:var(--yp-mu);font-size:12.5px;font-weight:600}',
    '.ys-capa h1{margin:6px 0 0;font-size:26px;font-weight:800;letter-spacing:-.5px;color:var(--yp-fg)}',
    '.ys-hint{margin:0;color:var(--yp-mu);font-size:13.5px}',
    '.ys-aviso{margin:0;background:var(--yp-s);border:1px solid var(--yp-ln);border-left:4px solid var(--yp-ac);border-radius:12px;padding:10px 12px;font-size:13.5px;font-weight:600;color:var(--yp-fg)}',
    '.ys-card{background:var(--yp-s);border:1px solid var(--yp-ln);border-radius:16px;padding:16px;display:grid;gap:14px;box-shadow:0 1px 2px rgba(16,16,20,.05)}',
    '.ys-capa label{display:grid;gap:6px;font-size:13px;font-weight:700}',
    '.ys-capa label small{font-weight:500;color:var(--yp-mu)}',
    '.ys-capa input{font:inherit;font-size:16px;padding:12px 13px;border:1px solid var(--yp-ln);border-radius:10px;background:var(--yp-bg);color:var(--yp-fg);width:100%;box-sizing:border-box}',
    '.ys-capa input:focus{outline:none;border-color:var(--yp-ac);box-shadow:0 0 0 3px color-mix(in srgb,var(--yp-ac) 20%,transparent)}',
    '.ys-capa input.ys-pin:not(:placeholder-shown){letter-spacing:6px;font-variant-numeric:tabular-nums}',
    '.ys-btn{display:block;border:none;border-radius:12px;background:var(--yp-ac);color:var(--yp-on);font:inherit;font-weight:700;font-size:15px;padding:13px 14px;min-height:48px;cursor:pointer;text-align:center;text-decoration:none}',
    '.ys-btn.sec{background:var(--yp-s);color:var(--yp-fg);border:1px solid var(--yp-ln)}',
    '.ys-btn:disabled{opacity:.6}',
    '.ys-err{color:#b4232b;font-size:13.5px;margin:0;min-height:1.2em}.yp-ciruela .ys-err{color:#ff8a90}',
    '.ys-capa button:focus-visible,.ys-capa a:focus-visible,.ys-capa input:focus-visible{outline:3px solid var(--yp-ac);outline-offset:2px}',
    '.ys-quien{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-family:var(--yp-font);font-size:13px;color:var(--yp-mu)}',
    '.ys-chip{display:inline-flex;align-items:center;gap:6px;background:var(--yp-s);border:1px solid var(--yp-ln);border-radius:999px;padding:5px 11px;font-weight:600;color:var(--yp-fg)}',
    '.ys-chip::before{content:"";width:8px;height:8px;border-radius:50%;background:#22a06b}',
    '.ys-link{background:none;border:none;font:inherit;font-size:13px;font-weight:700;color:var(--yp-ac);cursor:pointer;padding:6px 4px;min-height:40px}',
    // Casita ⌂ y botón ☰: juntos, fijos arriba al bajar (sesion.js los junta en .yp-nav)
    '.yp-nav{position:sticky;top:calc(env(safe-area-inset-top,0px) + 8px);z-index:60;display:inline-flex;align-items:center;gap:8px;width:max-content;align-self:flex-start;margin:4px 0;vertical-align:middle}',
    '.yp-casita{position:sticky;top:calc(env(safe-area-inset-top,0px) + 8px);z-index:60;display:inline-flex;align-items:center;gap:6px;width:max-content;align-self:flex-start;',
    'font:700 14px var(--yp-font);color:var(--yp-fg);background:var(--yp-s);border:1px solid var(--yp-ln);border-radius:12px;padding:0 13px 0 11px;min-height:42px;text-decoration:none;box-shadow:0 1px 2px rgba(16,16,20,.06);margin:4px 0;box-sizing:border-box}',
    '.yp-nav .yp-casita{position:static;margin:0}',
    '.yp-casita svg{width:19px;height:19px;color:var(--yp-ac);flex:none}',
    '.yp-casita:focus-visible,.yp-menu-bt:focus-visible{outline:3px solid var(--yp-ac);outline-offset:2px}',
    '.yp-menu-bt{display:inline-grid;place-items:center;width:42px;height:42px;flex:none;padding:0;border:1px solid var(--yp-ln);border-radius:12px;background:var(--yp-s);color:var(--yp-fg);cursor:pointer;box-shadow:0 1px 2px rgba(16,16,20,.06);box-sizing:border-box}',
    '.yp-menu-bt svg{width:22px;height:22px;display:block}',
    // Menú ☰ (cajón lateral). En pantallas anchas (iPad acostado, computadora) se queda fijo a la izquierda.
    '.yp-velo{position:fixed;inset:0;z-index:2147482000;background:rgba(9,9,11,.45);opacity:0;pointer-events:none;transition:opacity .2s}',
    '.yp-velo.on{opacity:1;pointer-events:auto}',
    '.yp-cajon{position:fixed;top:0;left:0;bottom:0;z-index:2147482001;width:min(310px,86vw);display:flex;flex-direction:column;background:var(--yp-s);color:var(--yp-fg);',
    'border-right:1px solid var(--yp-ln);font-family:var(--yp-font);font-size:15px;line-height:1.35;transform:translateX(-104%);visibility:hidden;transition:transform .22s ease-out,visibility 0s .22s;',
    'padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);box-sizing:border-box;box-shadow:8px 0 30px rgba(0,0,0,.12)}',
    '.yp-cajon.on{transform:none;visibility:visible;transition:transform .22s ease-out}',
    '@media (prefers-reduced-motion:reduce){.yp-cajon,.yp-velo{transition:none!important}}',
    '.yp-cajon *{box-sizing:border-box}',
    '.yp-cj-top{display:flex;align-items:center;gap:10px;padding:14px 8px 10px 16px}',
    '.yp-cj-top img{width:38px;height:38px;border-radius:10px;display:block}',
    '.yp-cj-top span{flex:1;min-width:0;line-height:1.15}.yp-cj-top b{display:block;font-size:15.5px;font-weight:800;letter-spacing:-.2px}.yp-cj-top small{font-size:12px;color:var(--yp-mu);font-weight:600}',
    '.yp-cj-x{width:44px;height:44px;display:grid;place-items:center;border:none;background:none;color:var(--yp-mu);cursor:pointer;border-radius:10px}',
    '.yp-cj-x svg{width:22px;height:22px}',
    '.yp-cj-yo{display:flex;align-items:center;gap:10px;margin:0 12px 8px;padding:9px 10px;border:1px solid var(--yp-ln);border-radius:14px}',
    '.yp-cj-ava{width:36px;height:36px;border-radius:50%;flex:none;display:grid;place-items:center;background:var(--yp-ac2);color:var(--yp-ac);font-weight:800;font-size:15px;text-transform:uppercase}',
    '.yp-cj-yo>span:not(.yp-cj-ava){flex:1;min-width:0;line-height:1.2}.yp-cj-yo b{display:block;font-size:14.5px}.yp-cj-yo small{color:var(--yp-mu);font-size:12.5px}',
    '.yp-cj-tema{width:40px;height:40px;flex:none;border-radius:50%;border:1px solid var(--yp-ln);background:none;color:var(--yp-fg);display:grid;place-items:center;cursor:pointer;padding:0}',
    '.yp-cj-tema svg{width:18px;height:18px}.yp-ciruela .yp-cj-tema{color:#ffd27a}',
    '.yp-cj-lista{flex:1;overflow:auto;overscroll-behavior:contain;padding:2px 8px 12px}',
    '.yp-cj-lista a,.yp-cj-lista summary{display:flex;align-items:center;gap:12px;min-height:44px;padding:0 10px;border-radius:10px;color:var(--yp-fg);text-decoration:none;font-weight:500;cursor:pointer}',
    '.yp-cj-lista summary{font-weight:700;list-style:none;margin-top:2px}.yp-cj-lista summary::-webkit-details-marker{display:none}',
    '.yp-cj-lista svg{width:20px;height:20px;flex:none;color:var(--yp-mu)}',
    '.yp-cj-lista .yp-cj-t{flex:1;min-width:0}',
    '.yp-cj-lista .yp-cj-fl{width:16px;height:16px;transition:transform .15s}.yp-cj-lista details[open]>summary .yp-cj-fl{transform:rotate(90deg)}',
    '.yp-cj-sub{margin:0 0 4px 21px;padding-left:9px;border-left:1px solid var(--yp-ln)}',
    '.yp-cj-lista a:hover,.yp-cj-lista summary:hover{background:color-mix(in srgb,var(--yp-fg) 5%,transparent)}',
    '.yp-cj-lista a[aria-current=page]{background:var(--yp-ac2);color:var(--yp-ac);font-weight:700}.yp-cj-lista a[aria-current=page] svg{color:var(--yp-ac)}',
    '.yp-cj-lista a:focus-visible,.yp-cj-lista summary:focus-visible,.yp-cj-x:focus-visible,.yp-cj-tema:focus-visible,.yp-cj-pie button:focus-visible{outline:3px solid var(--yp-ac);outline-offset:-3px}',
    '.yp-cj-n{min-width:24px;height:22px;padding:0 7px;border-radius:999px;background:var(--yp-ac);color:#fff;font-size:12px;font-weight:800;display:grid;place-items:center}',
    '.yp-ciruela .yp-cj-n{color:#111113}',
    '.yp-cj-pie{border-top:1px solid var(--yp-ln);padding:6px 12px 10px}',
    '.yp-cj-pie button{display:flex;align-items:center;gap:8px;min-height:44px;border:none;background:none;color:var(--yp-ac);font:700 14px var(--yp-font);cursor:pointer;padding:0 6px;border-radius:10px}',
    '.yp-cj-pie svg{width:18px;height:18px}',
    '@media (min-width:1000px){html.yp-lateral .yp-cajon{transform:none;visibility:visible;box-shadow:none;z-index:65;width:260px;transition:none}',
    'html.yp-lateral body{margin-left:260px!important}html.yp-lateral .yp-menu-bt,html.yp-lateral .yp-cj-x,html.yp-lateral .yp-velo{display:none!important}}',
    '[data-ver].ys-oculto{display:none!important}',
    // ── Temas: cambian los colores base de cada página (--bg, --surface, --fg…) ──
    '.ys-tema{display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;padding:0;border:1px solid var(--yp-ln);border-radius:999px;background:var(--yp-s);color:var(--yp-fg);cursor:pointer}',
    '.ys-tema svg{width:18px;height:18px;display:block}',
    '.ys-tema:focus-visible{outline:3px solid var(--yp-ac);outline-offset:2px}',
    // Oscuro (la clase se sigue llamando yp-ciruela para no perder lo que cada aparato ya tenía guardado). Desde el 13/12, gris neutro.
    ':root.yp-ciruela{color-scheme:dark;--bg:#111113;--surface:#1b1b1f;--fg:#f4f4f5;--mu:#a1a1aa;--line:#2e2e33;--soft:#2a1c23;--accent:#e0478c;--accent2:#f06ba8;--on-accent:#ffffff;',
    '--ok:#5fd39a;--ok-bg:#15301f;--ok2:#15301f;--bad:#ff7b82;--bad-bg:#3a1a1d;--bad2:#3a1a1d;--warn:#f3c15c;--warn2:#352a12;--warn-bg:#352a12;--warn-fg:#f3c15c;',
    '--gris:#2a2a2f;--gris-fg:#c4c4cc;--c3:#18181b;--sb:#18181b;--wa2:#15301f;--team-soft:#26262b}',
    ':root.yp-ciruela body{background:var(--bg);color:var(--fg)}',
    ':root.yp-ciruela{--k-11573a:#a0bcb0;--k-1d4f80:#a5b9cc;--k-1d6b5c:#a5c4be;--k-1f6b47:#a5c4b5;--k-555:#bbbbbb;--k-5b3a9a:#bdb0d7;--k-5d6b62:#bec4c0;--k-6a3ba8:#c3b1dc;--k-6b4000:#c4b399;--k-7a4b00:#cab799;--k-7a5a0c:#cabd9e;--k-8a3712:#d0afa0;--k-8a5200:#d0ba99;--k-8a5a00:#d0bd99;--k-8a6414:#d0c1a1;--k-8f1d22:#d2a5a7;--k-a3245f:#daa7bf;--k-b82a6c:#e3aac4;--k-d8f2e6:#3b3639;--k-e0f4ef:#3c363a;--k-e8efe9:#3d3539;--k-ece3fb:#3e333c;--k-eee:#3e353a;--k-eee4e8:#3e3439;--k-efe4fb:#3f343c;--k-f3eaee:#3f353a;--k-f8eecd:#403535;--k-fde2e2:#413338;--k-fde4ef:#41343a;--k-ffe1ee:#41333a;--k-fff0d6:#413636;--k-fff4dd:#413638;--k-fff7e6:#413739;--k-fff7fb:#41373c;--k-fffaf0:#41373b}',
    ':root.yp-ciruela h1{color:var(--fg)}',
    ':root.yp-ciruela .logo{background:#ffe1ee;border-radius:12px;padding:4px 8px}',
    ':root.yp-ciruela[data-yp-pag=tareas]{--c:#b89af0;--c2:#3b2c58;--c3:#211a2c}',
    ':root.yp-ciruela[data-yp-pag=citas]{--c:#7fb6ee;--c2:#233a52;--c3:#18222e}',
    ':root.yp-ciruela[data-yp-pag=pedidos],:root.yp-ciruela[data-yp-pag=catalogo],:root.yp-ciruela[data-yp-pag=precios],:root.yp-ciruela[data-yp-pag=bazar]{--c:#ff9a66;--c2:#4a2a1c;--c3:#2a1a14}',
    ':root.yp-ciruela[data-yp-pag=config]{--conf:#a9b8d4;--conf2:#3a3f52}',
    '.yp-ciruela .m-cons{--c:#ff8cc0;--c2:#4f2a3d}.yp-ciruela .m-vent{--c:#ff9a66;--c2:#4a2a1c}.yp-ciruela .m-cli{--c:#c99cf5;--c2:#3c2a52}.yp-ciruela .m-ayu{--c:#5fd3bd;--c2:#173a34}',
    '.yp-ciruela .m-conf{--c:#a9b8d4;--c2:#3a3f52}.yp-ciruela .m-av{--c:#5fd39a;--c2:#173a2a}.yp-ciruela .m-cit{--c:#7fb6ee;--c2:#233a52}.yp-ciruela .m-tar{--c:#b89af0;--c2:#3b2c58}',
    '.yp-ciruela .op.hay b,.yp-ciruela .op.hay small{color:#1d1218}',
    '.yp-ciruela .yp-fotos-bt button{background:#1b1b1f;color:#f4f4f5;border-color:#2e2e33}',
    '.yp-ciruela .ys-tema{color:#ffd27a}',
    '.yp-ciruela .yp-foto{background:#18181b;border-color:#2e2e33}',
    '.yp-wa{display:block;text-align:center;text-decoration:none;border-radius:12px;padding:12px 14px;font:700 14px var(--yp-font);background:#1f8a5b;color:#fff;border:none}',
    '.yp-wa[aria-disabled="true"]{background:#e8efe9;color:#5d6b62;pointer-events:none}.yp-wa:focus-visible{outline:3px solid var(--yp-ac);outline-offset:2px}',
    '.yp-fotos{display:grid;gap:8px}.yp-fotos-bt{display:flex;gap:8px;flex-wrap:wrap}',
    '.yp-fotos-bt button{flex:1 1 140px;font:600 14px var(--yp-font);color:var(--yp-fg);background:var(--yp-s);border:1px solid var(--yp-ln);border-radius:12px;padding:11px 10px;cursor:pointer}',
    '.yp-fotos-bt button:focus-visible{outline:3px solid var(--yp-ac);outline-offset:2px}',
    '.yp-fotos-l{display:flex;gap:8px;flex-wrap:wrap}.yp-fotos-l:empty{display:none}',
    '.yp-foto{position:relative;width:64px;height:64px;border-radius:10px;overflow:hidden;border:1px solid var(--yp-ln);background:var(--yp-bg)}',
    '.yp-foto img{width:100%;height:100%;object-fit:cover;display:block}',
    '.yp-foto button{position:absolute;top:2px;right:2px;width:24px;height:24px;border-radius:50%;border:none;background:rgba(59,31,46,.75);color:#fff;font-size:14px;line-height:24px;padding:0;cursor:pointer}',
  ].join('');
  document.head.appendChild(css);

  var capa = null;
  function abrirCapa(html) {
    if (!capa) { capa = document.createElement('div'); capa.className = 'ys-capa'; capa.setAttribute('role', 'dialog'); capa.setAttribute('aria-modal', 'true'); }
    capa.innerHTML = '<div class="ys-in">' + html + '</div>';
    (document.body || document.documentElement).appendChild(capa);
    try { document.documentElement.style.overflow = 'hidden'; } catch (e) {}
    return capa;
  }
  var capaAbierta = function () { return !!(capa && capa.parentNode); };
  function cerrarCapa() { if (capa && capa.parentNode) capa.parentNode.removeChild(capa); try { document.documentElement.style.overflow = ''; } catch (e) {} }
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var q = function (sel) { return capa.querySelector(sel); };
  var soloNumeros = function (el) { el.addEventListener('input', function () { var v = el.value.replace(/\D/g, '').slice(0, 6); if (v !== el.value) el.value = v; }); };
  var pinFacil = function (p) { return /^(\d)\1{5}$/.test(p) || '0123456789'.indexOf(p) >= 0 || '9876543210'.indexOf(p) >= 0; };
  var errClave = function (m) { return /Clave de equipo|clave maestra/i.test(m); };

  // ── Entrar: usuario + PIN ────────────────────────────────────────────
  var paso = { usuario: '', pin: '', clave: '', aviso: '' };
  function pantallaEntrar(aviso, err) {
    paso.aviso = aviso || '';
    var nuevo = false;   // (Luis, 20/11) entrar ya no pide la clave del aparato: basta usuario + PIN. La clave maestra solo se pide al crear un PIN.
    abrirCapa((paso.aviso ? '<p class="ys-aviso">' + esc(paso.aviso) + '</p>' : '') +
      (SIN_MEMORIA ? '<p class="ys-aviso">Este navegador no está guardando nada (¿navegación privada?). El aparato no recordará tu sesión: usa Safari o Chrome normal.</p>' : '') +
      '<div class="ys-marca"><img src="' + INICIO + 'icono-192.png" alt=""><span><b>Yiyi Pash</b><small>Sistema del equipo</small></span></div>' +
      '<h1>Entrar</h1><form class="ys-card" id="ysF" autocomplete="off">' +
      '<label>Usuario<input type="text" id="ysU" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="Ej. luis" value="' + esc(paso.usuario) + '"></label>' +
      '<label>PIN<input type="password" id="ysP" class="ys-pin" inputmode="numeric" placeholder="6 números"></label>' +
      (nuevo ? '<label>Clave maestra del estudio <small>Este aparato es nuevo: la escribe Luis o Yoltic una sola vez.</small><input type="password" id="ysC" value="' + esc(paso.clave) + '"></label>' : '') +
      '<button class="ys-btn" id="ysB">Entrar</button><p class="ys-err" id="ysE" role="alert">' + esc(err || '') + '</p></form>');
    soloNumeros(q('#ysP'));
    (paso.usuario ? q('#ysP') : q('#ysU')).focus();
    q('#ysF').onsubmit = function (e) {
      e.preventDefault();
      var u = q('#ysU').value.trim(), p = q('#ysP').value, c = q('#ysC') ? q('#ysC').value : '';
      if (!u) { q('#ysE').textContent = 'Escribe tu usuario.'; return q('#ysU').focus(); }
      if (!/^\d{6}$/.test(p)) { q('#ysE').textContent = 'El PIN son 6 números.'; return q('#ysP').focus(); }
      if (q('#ysC') && !c) { q('#ysE').textContent = 'Falta la clave maestra del estudio.'; return q('#ysC').focus(); }
      paso.usuario = u; paso.pin = p; paso.clave = c;
      q('#ysB').disabled = true; q('#ysB').textContent = 'Revisando…'; q('#ysE').textContent = '';
      api('consent_perf_entrar', { usuario: u, pin: p, clave: c || ls.get(K.clave) || '' }).then(function (r) {
        if (r.crear) return primeraVez(r.usuario);
        entro(r);
      }).catch(function (x) {
        if (errClave(x.message)) { if (!c) ls.del(K.clave); return pantallaEntrar(paso.aviso, c ? 'La clave maestra no es correcta.' : 'La clave de este aparato cambió. Escribe la clave maestra.'); }
        q('#ysB').disabled = false; q('#ysB').textContent = 'Entrar';
        q('#ysE').textContent = /Failed to fetch|NetworkError|Load failed/i.test(x.message) ? 'No hay conexión. Revisa el internet e intenta otra vez.' : x.message;
        if (/PIN/.test(x.message)) { q('#ysP').value = ''; q('#ysP').focus(); }
      });
    };
  }
  // Primera vez (o PIN reiniciado): el PIN que escribió es el nuevo; se confirma y Luis o Yoltic ponen la clave maestra
  function primeraVez(usuario) {
    if (pinFacil(paso.pin)) { paso.pin = ''; return pantallaEntrar(paso.aviso, 'Hola, ' + usuario + '. Es tu primera vez: ese PIN es muy fácil de adivinar. Elige otro.'); }
    var yaClave = !!paso.clave;          // (ya no se escribe al entrar: aquí siempre se pide)
    abrirCapa('<h1>Hola, ' + esc(usuario) + '</h1><p class="ys-hint">Es tu primera vez (o te reiniciaron el PIN). El PIN que escribiste será el tuyo.</p>' +
      '<form class="ys-card" id="ysF" autocomplete="off">' +
      '<label>Escribe tu PIN otra vez<input type="password" id="ysP2" class="ys-pin" inputmode="numeric" placeholder="6 números"></label>' +
      (yaClave ? '' : '<label>Clave maestra del estudio <small>La escribe Luis o Yoltic.</small><input type="password" id="ysC"></label>') +
      '<button class="ys-btn" id="ysB">Crear mi PIN y entrar</button><button class="ys-btn sec" type="button" id="ysV">Volver</button>' +
      '<p class="ys-err" id="ysE" role="alert"></p></form>');
    soloNumeros(q('#ysP2')); q('#ysP2').focus();
    q('#ysV').onclick = function () { paso.pin = ''; pantallaEntrar(paso.aviso); };
    q('#ysF').onsubmit = function (e) {
      e.preventDefault();
      var p2 = q('#ysP2').value, c = yaClave ? paso.clave : q('#ysC').value;
      if (p2 !== paso.pin) { paso.pin = ''; return pantallaEntrar(paso.aviso, 'Los dos PIN no son iguales. Empieza otra vez.'); }
      if (!c) { q('#ysE').textContent = 'Falta la clave maestra del estudio.'; return q('#ysC').focus(); }
      q('#ysB').disabled = true; q('#ysB').textContent = 'Creando…'; q('#ysE').textContent = '';
      api('consent_perf_crear_pin', { usuario: usuario, pin: paso.pin, clave_general: c, clave: c }).then(function (s) { paso.clave = c; entro(s); })
        .catch(function (x) { q('#ysB').disabled = false; q('#ysB').textContent = 'Crear mi PIN y entrar'; q('#ysE').textContent = errClave(x.message) ? 'La clave maestra no es correcta.' : x.message; });
    };
  }
  function entro(s) {
    if (paso.clave) ls.set(K.clave, paso.clave);           // el aparato queda registrado
    else if (!ls.get(K.clave)) ls.set(K.clave, CON_SESION);
    ls.set(K.sesion, JSON.stringify(s));
    ls.set(K.act, String(Date.now()));
    if (s.colab && s.clave_rol !== 'ipad') { ls.set('yp_elaboro_id', s.colab.id); ls.set('yp_elaboro_alias', s.colab.alias); }
    else { ls.del('yp_elaboro_id'); ls.del('yp_elaboro_alias'); }
    paso = { usuario: '', pin: '', clave: '', aviso: '' };
    // La misma persona (se le cerró por tiempo): sigue donde estaba. Si la sesión se cerró sola (tiempo o el servidor ya no la
    // aceptó), quien entre también sigue en la página con lo capturado, si tiene acceso (Luis, 12/12). Otra persona por
    // "Cambiar de persona": siempre al Inicio.
    if (seguirAqui || (sesionAlAbrir && sesionAlAbrir.id === s.id)) {
      seguirAqui = false; sesionAlAbrir = s; cerrarCapa(); aplicar(s);
      if (soltarEntrar) { var f = soltarEntrar; esperaEntrar = soltarEntrar = null; f(s); }   // repite lo que el servidor rechazó
      return;
    }
    if (PAG === 'inicio') return location.reload();
    location.replace(INICIO);
  }

  // ── Permisos y "quién está" ──────────────────────────────────────────
  function aplicar(s) {
    window.YP_SESION = s;
    document.querySelectorAll('[data-ver]').forEach(function (el) { el.classList.toggle('ys-oculto', !puede(s, el.getAttribute('data-ver'))); });
    if (!puede(s, PAGINAS[PAG] || 'dueno')) {
      abrirCapa('<h1>Tu perfil no tiene acceso a esta parte</h1><p class="ys-hint">Entraste como ' + esc(s.usuario || s.nombre) + '. Si lo necesitas, pídele a Luis o Yoltic que te lo den.</p>' +
        '<a class="ys-btn" href="' + INICIO + '">Ir al Inicio</a>');
      return;
    }
    if (PAG === 'inicio') pintarQuien(s);
    pintarMenu(s);
    try { document.dispatchEvent(new CustomEvent('yp-sesion', { detail: s })); } catch (e) {}
  }
  var ROL_TXT = { 'Dueño': 'Dueño', 'iPad': 'iPad del estudio' };
  var LUNA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7z"/></svg>';
  var SOL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>';
  function pintarQuien(s) {
    var sal = document.getElementById('saludo');
    if (sal) sal.textContent = 'Hola, ' + (s.usuario || s.nombre);
    var box = document.getElementById('ysQuien');
    if (!box) { box = document.createElement('div'); box.id = 'ysQuien'; box.className = 'ys-quien'; if (sal && sal.parentNode) sal.parentNode.insertBefore(box, sal.nextSibling); else document.body.insertBefore(box, document.body.firstChild); }
    box.innerHTML = '<span class="ys-chip">' + esc(s.usuario || s.nombre) + ' · ' + esc(ROL_TXT[s.rol] || s.rol) + '</span>' +
      '<button class="ys-tema" type="button" id="ysTema"></button><button class="ys-link" type="button" id="ysCambiar">Cambiar de persona</button>';
    var bt = document.getElementById('ysTema');
    // En Claro se ve la luna (toca para Oscuro); en Oscuro se ve el sol (toca para Claro)
    var pintarTema = function () {
      var osc = tema() === 'ciruela';
      bt.innerHTML = osc ? SOL : LUNA;
      bt.setAttribute('aria-label', osc ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
      bt.title = osc ? 'Tema claro' : 'Tema oscuro';
    };
    pintarTema(); bt._pintar = pintarTema;
    bt.onclick = function () { ls.set('yp_tema', tema() === 'ciruela' ? 'normal' : 'ciruela'); ponerTema(tema()); pintarTema(); var s2 = leerSesion(); if (s2 && cajon) pintarMenu(s2); };
    document.getElementById('ysCambiar').onclick = function () {
      if (confirm('¿Seguro que quieres cerrar tu sesión y cambiar de persona?')) cerrar('');
    };
  }

  // ── Menú ☰ (Luis, 13/12: rediseño "App limpia") ──────────────────────
  // Todos los módulos, agrupados, en un cajón que sale de la izquierda; cada quien ve solo lo de su perfil (mismas reglas que data-ver).
  // El botón ☰ queda junto a la casita ⌂ en todas las páginas. Los números salen de lo que el Inicio ya contó (yp_inicio_cuentas).
  // En pantallas anchas (iPad acostado o computadora) el menú se queda fijo a la izquierda; en la nota y el consentimiento no.
  var IC = {
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    clip: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v3H9z"/><path d="M9 11h6M9 15h4"/>', pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>',
    heart: '<path d="M20.8 5.6a5 5 0 00-7.1 0L12 7.3l-1.7-1.7a5 5 0 00-7.1 7.1L12 21.5l8.8-8.8a5 5 0 000-7.1z"/>', nota: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    cobrar: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2"/>', hist: '<path d="M3 12a9 9 0 103-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>', folder: '<path d="M3 6a2 2 0 012-2h5l2 2h7a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',
    box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>', camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14c2.2.6 3.5 2.6 3.5 6"/>',
    msg: '<path d="M21 12a8.5 8.5 0 01-12.6 7.4L3 21l1.6-5.2A8.5 8.5 0 1121 12z"/>', link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', task: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 12l3 3 5-6"/>',
    junta: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M2 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M14 14.6c.6-.1 1.3-.1 2-.1 3.3 0 6 2.2 6 5.5"/>',
    dinero: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5v5M18 9.5v5"/>',
    conf: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
    caja: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9v.01M18 15v.01"/>',
    grafica: '<path d="M4 20V11M10 20V5M16 20v-8M3 20h18"/>',
    book: '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 19V5M8 7h7"/>', right: '<path d="M9 6l6 6-6 6"/>', salir: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
  };
  var ico = function (n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[n] + '</svg>'; };
  // [texto, liga (desde el Inicio), quién lo ve (como data-ver), ícono, número, página]
  var MENU = [
    ['Consentimientos', 'clip', [['Generar consentimiento', 'consentimiento/', 'consentimiento', 'clip', '', 'consentimiento'], ['Por firmar', 'consentimiento/?ver=firmar', 'consentimiento', 'pen', 'f', 'consentimiento'], ['Fichas del día', 'fichas.html', 'fichas', 'heart', '', 'fichas']]],
    ['Ventas', 'nota', [['Nueva nota', 'nota/', 'nota', 'nota', '', 'nota'], ['Por cobrar', 'nota/?ver=cobrar', 'nota', 'cobrar', 'c', 'nota'], ['Deben', 'pendientes.html', 'nota panel', 'dinero', 'deb', 'pendientes'], ['Por entregar', 'pendientes.html#entregar', 'nota panel', 'box', 'ent', 'pendientes'],   // 21/12
      ['Notas del día', 'panel.html', 'panel', 'hist', '', 'panel'], ['Precios', 'precios.html', 'precios catalogo', 'tag', '', 'precios'],
      ['Catálogo', 'catalogo.html', 'catalogo', 'folder', '', 'catalogo'], ['Pedidos', 'pedidos.html', 'pedidos', 'box', 'ped', 'pedidos'], ['Bazar: precios rápidos', 'bazar.html', 'pedidos precios catalogo', 'camera', '', 'bazar']]],
    ['Clientas', 'users', [['Expediente', 'fichas.html#buscar', 'fichas', 'search', '', 'fichas'], ['Datos y Pink Club', 'clientas.html', 'clientas', 'users', '', 'clientas'], ['Avisos por WhatsApp', 'avisos.html', 'avisos', 'msg', 'a', 'avisos'], ['Notas por ligar', 'ligar.html', 'dueno', 'link', '', 'ligar']]],
    ['Agenda', 'cal', [['Citas', 'citas.html', 'citas agendar', 'cal', 'cit', 'citas']]],
    ['Equipo', 'task', [['Tareas', 'tareas.html', 'tareas', 'task', 'tar', 'tareas'], ['Junta', 'tareas.html#junta', 'dueno', 'junta', '', 'tareas']]],
    ['Finanzas', 'dinero', [['Ventas por forma de pago', 'finanzas.html', 'finanzas', 'dinero', '', 'finanzas'], ['Panel: ventas y gastos', 'tablero.html', 'finanzas', 'grafica', '', 'tablero'], ['Conteo de caja', 'caja.html', 'caja finanzas', 'caja', '', 'caja']]],   // Panel (tablero): 18/12
    ['Configuración', 'conf', [['Configuración', 'config.html', 'config dueno', 'conf', '', 'config'], ['Notas anteriores', 'panel.html?ver=anteriores', 'dueno', 'hist', '', 'panel'], ['Manual y reglamento', 'ayuda.html', '*', 'book', '', 'ayuda']]],
  ];
  var LATERAL = !SIN_TEMA;
  if (LATERAL) document.documentElement.classList.add('yp-lateral');
  document.documentElement.setAttribute('data-pag', PAG || '');   // para el acomodo ancho de estilo.css (16/12)
  var anchoLateral = function () { return LATERAL && window.matchMedia && matchMedia('(min-width:1000px)').matches; };
  try { matchMedia('(min-width:1000px)').addEventListener('change', function () { var s = leerSesion(); if (s && cajon) { cerrarMenu(); pintarMenu(s); } }); } catch (e) {}
  function cuentasMenu(s) {
    var g = {}; try { g = JSON.parse(ls.get('yp_inicio_cuentas') || '{}') || {}; } catch (e) {}
    var d = new Date(), hoy = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    var t = g['tar_' + (s && s.id)] || null;
    return { f: g.f || 0, c: g.c || 0, a: g.a || 0, ped: (g.ped && g.ped.n) || 0, deb: (g.pag && g.pag.deben) || 0, ent: (g.pag && g.pag.entregar) || 0,
      cit: g.cit && g.cit.f === hoy ? g.cit.hoy || 0 : 0, tar: t && t.f === hoy ? (t.hoy || 0) + (t.vencidas || 0) + (t.revisar || 0) : 0 };
  }
  // ¿Cuál renglón es esta página? Si hay varios de la misma página, el que coincide con ?ver= o #…; si no, el que no lleva nada.
  function esAqui(it, todos) {
    if (it[5] !== PAG) return false;
    var extra = (it[1].match(/[?#].*$/) || [''])[0], aqui = location.search + location.hash;
    var mismos = todos.filter(function (x) { return x[5] === PAG; });
    var conExtra = mismos.filter(function (x) { var e = (x[1].match(/[?#].*$/) || [''])[0]; return e && aqui.indexOf(e) >= 0; });
    return conExtra.length ? conExtra[0] === it : !extra;
  }
  var cajon = null, velo = null, btAbrio = null;
  function pintarMenu(s) {
    if (!document.body) return;
    if (!cajon) {
      velo = document.createElement('div'); velo.className = 'yp-velo';
      cajon = document.createElement('nav'); cajon.className = 'yp-cajon'; cajon.id = 'ypCajon'; cajon.setAttribute('aria-label', 'Menú');
      document.body.appendChild(velo); document.body.appendChild(cajon);
      velo.onclick = cerrarMenu;
      cajon.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrarMenu(); });
    }
    var n = cuentasMenu(s), todos = [].concat.apply([], MENU.map(function (g) { return g[2]; }));
    var num = function (k) { return n[k] ? '<span class="yp-cj-n" aria-label="' + n[k] + ' pendientes">' + n[k] + '</span>' : ''; };
    var abiertos = anchoLateral();
    var lista = '<a href="' + INICIO + '"' + (PAG === 'inicio' ? ' aria-current="page"' : '') + '>' + ico('home') + '<span class="yp-cj-t">Inicio</span></a>';
    MENU.forEach(function (g) {
      var its = g[2].filter(function (it) { return puede(s, it[2]); });
      if (!its.length) return;
      var suma = its.reduce(function (a, it) { return a + (it[4] ? n[it[4]] : 0); }, 0);
      var aquiDentro = its.some(function (it) { return esAqui(it, todos); });
      lista += '<details' + (abiertos || aquiDentro ? ' open' : '') + '><summary>' + ico(g[1]) + '<span class="yp-cj-t">' + g[0] + '</span>' +
        (suma ? '<span class="yp-cj-n" aria-label="' + suma + ' pendientes">' + suma + '</span>' : '') + '<svg class="yp-cj-fl" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' + IC.right + '</svg></summary><div class="yp-cj-sub">' +
        its.map(function (it) { return '<a href="' + INICIO + it[1] + '"' + (esAqui(it, todos) ? ' aria-current="page"' : '') + '>' + ico(it[3]) + '<span class="yp-cj-t">' + it[0] + '</span>' + (it[4] ? num(it[4]) : '') + '</a>'; }).join('') + '</div></details>';
    });
    var quien = s.usuario || s.nombre || '';
    cajon.innerHTML = '<div class="yp-cj-top"><img src="' + INICIO + 'icono-192.png" alt=""><span><b>Yiyi Pash</b><small>Sistema del equipo</small></span>' +
      '<button class="yp-cj-x" type="button" aria-label="Cerrar menú">' + ico('x') + '</button></div>' +
      '<div class="yp-cj-yo"><span class="yp-cj-ava" aria-hidden="true">' + esc(quien.charAt(0)) + '</span><span><b>' + esc(quien) + '</b><small>' + esc(ROL_TXT[s.rol] || s.rol || '') + '</small></span>' +
      (SIN_TEMA ? '' : '<button class="yp-cj-tema" type="button"></button>') + '</div>' +
      '<div class="yp-cj-lista">' + lista + '</div>' +
      (PAG === 'inicio' ? '<div class="yp-cj-pie"><button type="button" id="ysCambiar2">' + ico('salir') + 'Cambiar de persona</button></div>' : '');
    cajon.querySelector('.yp-cj-x').onclick = cerrarMenu;
    var bt = cajon.querySelector('.yp-cj-tema');
    if (bt) {
      var pt = function () { var o = tema() === 'ciruela'; bt.innerHTML = o ? SOL : LUNA; bt.setAttribute('aria-label', o ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'); bt.title = o ? 'Tema claro' : 'Tema oscuro'; };
      pt(); bt.onclick = function () { ls.set('yp_tema', tema() === 'ciruela' ? 'normal' : 'ciruela'); ponerTema(tema()); pt(); var b2 = document.getElementById('ysTema'); if (b2 && b2._pintar) b2._pintar(); };
    }
    var cb = document.getElementById('ysCambiar2');
    if (cb) cb.onclick = function () { if (confirm('¿Seguro que quieres cerrar tu sesión y cambiar de persona?')) { cerrarMenu(); cerrar(''); } };
    if (!cajon.classList.contains('on')) cajon.setAttribute('aria-hidden', anchoLateral() ? 'false' : 'true');
    ponerBotones();
  }
  function abrirMenu(e) {
    var s = leerSesion(); if (!s || !cajon) return;
    btAbrio = e && e.currentTarget;
    pintarMenu(s);                                   // números al día
    cajon.classList.add('on'); velo.classList.add('on'); cajon.removeAttribute('aria-hidden');
    document.querySelectorAll('.yp-menu-bt').forEach(function (b) { b.setAttribute('aria-expanded', 'true'); });
    var a = cajon.querySelector('a[aria-current]') || cajon.querySelector('a'); if (a) a.focus({ preventScroll: true });
  }
  function cerrarMenu() {
    if (!cajon || !cajon.classList.contains('on')) return;
    cajon.classList.remove('on'); velo.classList.remove('on');
    if (!anchoLateral()) cajon.setAttribute('aria-hidden', 'true');
    document.querySelectorAll('.yp-menu-bt').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
    if (btAbrio && btAbrio.focus) btAbrio.focus({ preventScroll: true });
  }
  // Pone ☰ junto a cada casita (y conecta el ☰ que ya trae el Inicio). La casita lleva el dibujo de la casa.
  function ponerBotones() {
    document.querySelectorAll('.yp-casita:not([data-yp-lista])').forEach(function (c) {
      c.setAttribute('data-yp-lista', '1');
      if (/^\s*⌂\s*Inicio\s*$/.test(c.textContent)) c.innerHTML = ico('home') + '<span>Inicio</span>';
      var nav = document.createElement('span'); nav.className = 'yp-nav';
      var b = document.createElement('button'); b.type = 'button'; b.className = 'yp-menu-bt';
      c.parentNode.insertBefore(nav, c); nav.appendChild(b); nav.appendChild(c);
    });
    document.querySelectorAll('.yp-menu-bt:not([data-yp-lista])').forEach(function (b) {
      b.setAttribute('data-yp-lista', '1');
      if (!b.innerHTML.trim()) b.innerHTML = ico('menu');
      b.setAttribute('aria-label', 'Abrir menú'); b.setAttribute('aria-controls', 'ypCajon'); b.setAttribute('aria-expanded', 'false');
      b.addEventListener('click', abrirMenu);
    });
  }
  var seguirAqui = false;
  function cerrar(aviso) {
    seguirAqui = !!aviso;             // se cerró sola (con aviso) → al entrar sigue aquí; "Cambiar de persona" (sin aviso) → al Inicio
    ls.del(K.sesion);
    window.YP_SESION = null;
    pantallaEntrar(aviso);
  }

  // ── Tiempo sin usarse: iPad 8 h, los demás 48 h ───────────────────────
  var ultimo = 0;
  function actividad() { var t = Date.now(); if (t - ultimo > 20000) { ultimo = t; if (leerSesion()) ls.set(K.act, String(t)); } }
  function vencida(s) { var a = Number(ls.get(K.act)) || 0; return !!(s && a && Date.now() - a > limiteDe(s)); }
  var avisoTiempo = function (s) { return 'Tu sesión se cerró porque ' + (s && s.clave_rol === 'ipad' ? 'el iPad estuvo 8 horas' : 'el aparato estuvo 48 horas') + ' sin usarse. Vuelve a entrar con tu PIN.'; };
  function revisarHora() { var s = leerSesion(); if (s && vencida(s) && !capaAbierta()) cerrar(avisoTiempo(s)); }
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, actividad, { passive: true, capture: true }); });
  setInterval(revisarHora, 30000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) revisarHora(); });

  // ── Arranque ─────────────────────────────────────────────────────────
  var sesionAlAbrir = null;
  function arrancar() {
    if (SIN_SERVIDOR) return aplicar({ id: 'PRF-000', usuario: 'Demo', nombre: 'Demo', rol: 'Dueño', clave_rol: 'dueno', modulos: [], colab: null });
    var s = leerSesion(), aviso = '';
    if (s && vencida(s)) { aviso = avisoTiempo(s); sesionAlAbrir = s; seguirAqui = true; ls.del(K.sesion); s = null; }
    if (!s) return pantallaEntrar(aviso);
    sesionAlAbrir = s;
    actividad();
    aplicar(s);
    refrescar(s);
  }
  // Al abrir cada página: el servidor dice qué ve ahora este perfil (un dueño pudo cambiar sus accesos o reiniciar su PIN)
  function refrescar(s) {
    api('consent_perf_yo', { sesion: s.token }).then(function (r) {
      var antes = JSON.stringify([s.usuario, s.rol, s.clave_rol, s.modulos]);
      var n = Object.assign({}, s, { usuario: r.usuario, nombre: r.nombre, rol: r.rol, clave_rol: r.clave_rol, modulos: r.modulos });
      if (JSON.stringify([n.usuario, n.rol, n.clave_rol, n.modulos]) === antes) return;
      ls.set(K.sesion, JSON.stringify(n)); sesionAlAbrir = n;
      if (!capaAbierta()) aplicar(n);
    }).catch(function (x) { if (SIN_SESION.test(x.message) && !capaAbierta()) cerrar(AVISO_CERRADA); });
  }
  // ── Avance guardado de un formulario (Luis, 20/11): si sales a medias y regresas al mismo registro, sigue ahí.
  // Vive en esta pestaña y es de quien lo empezó. YP.avance(form, clave) → { restaurar() → true si había, borrar() }
  function avance(form, clave) {
    var k = 'yp_borr_' + PAG + '_' + clave + '_' + ((leerSesion() || {}).id || 'x');
    var campos = function () { return [].slice.call(form.querySelectorAll('input,textarea,select')).filter(function (e) { return e.id && e.type !== 'file' && e.type !== 'password'; }); };
    var leerV = function () { var o = {}; campos().forEach(function (e) { o[e.id] = (e.type === 'checkbox' || e.type === 'radio') ? e.checked : e.value; }); return o; };
    var base = JSON.stringify(leerV());
    var guardar = function () { try { var v = JSON.stringify(leerV()); if (v === base) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (x) {} };
    if (form._ypAvance) { form.removeEventListener('input', form._ypAvance); form.removeEventListener('change', form._ypAvance); }
    form._ypAvance = guardar; form.addEventListener('input', guardar); form.addEventListener('change', guardar);
    return {
      restaurar: function () {
        var o = null; try { o = JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (x) {}
        if (!o) return false;
        campos().forEach(function (e) { if (!(e.id in o)) return; if (e.type === 'checkbox' || e.type === 'radio') e.checked = !!o[e.id]; else e.value = o[e.id]; });
        return true;
      },
      borrar: function () { try { sessionStorage.removeItem(k); } catch (x) {} base = JSON.stringify(leerV()); },
    };
  }
  // ── Fotos (Luis, 20/11): en todo campo de fotos del equipo, "Tomar foto" (abre la cámara) o "Adjuntar foto" (galería).
  // Se van juntando; cada una se puede quitar. Las páginas leen la lista con YP.fotos(input) y la vacían con YP.fotosLimpiar(input).
  function mejorarFotos(inp) {
    if (inp._ypFotos) return;
    inp._ypFotos = [];
    var caja = document.createElement('div'); caja.className = 'yp-fotos';
    caja.innerHTML = '<div class="yp-fotos-bt"><button type="button" data-c="1">📷 Tomar foto</button><button type="button">🖼️ Adjuntar foto</button></div><div class="yp-fotos-l" aria-live="polite"></div>';
    var cam = document.createElement('input'); cam.type = 'file'; cam.accept = 'image/*'; cam.setAttribute('capture', 'environment'); cam.hidden = true; cam.tabIndex = -1;
    inp.hidden = true; inp.tabIndex = -1;
    inp.parentNode.insertBefore(caja, inp.nextSibling); caja.appendChild(cam);
    var lista = caja.querySelector('.yp-fotos-l');
    inp._ypPintar = function () {
      lista.innerHTML = '';
      inp._ypFotos.forEach(function (f, i) {
        var d = document.createElement('div'); d.className = 'yp-foto';
        var im = document.createElement('img'); im.alt = 'Foto ' + (i + 1); im.src = URL.createObjectURL(f); im.onload = function () { URL.revokeObjectURL(im.src); };
        var x = document.createElement('button'); x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Quitar foto ' + (i + 1));
        x.onclick = function (e) { e.preventDefault(); inp._ypFotos.splice(i, 1); inp._ypPintar(); inp.dispatchEvent(new Event('change', { bubbles: true })); };
        d.appendChild(im); d.appendChild(x); lista.appendChild(d);
      });
    };
    var sumar = function (el) { [].slice.call(el.files || []).forEach(function (f) { inp._ypFotos.push(f); }); el.value = ''; inp._ypPintar(); };
    caja.querySelector('.yp-fotos-bt').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; e.preventDefault();
      (b.getAttribute('data-c') ? cam : inp).click();
    });
    cam.addEventListener('change', function (e) { e.stopPropagation(); sumar(cam); inp.dispatchEvent(new Event('change', { bubbles: true })); });
    inp.addEventListener('change', function () { if (inp.files && inp.files.length) sumar(inp); });
  }
  function buscarFotos(raiz) { [].slice.call((raiz || document).querySelectorAll('input[type=file][accept^="image"]:not([capture])')).forEach(mejorarFotos); }
  try { new MutationObserver(function () { buscarFotos(); if (cajon) ponerBotones(); }).observe(document.documentElement, { childList: true, subtree: true }); } catch (e) {}
  var fotosDe = function (inp) { if (!inp) return []; if (!inp._ypFotos) mejorarFotos(inp); return inp._ypFotos.slice(); };
  var fotosLimpiar = function (inp) { if (inp && inp._ypFotos) { inp._ypFotos = []; inp._ypPintar(); } if (inp) inp.value = ''; };

  // ── WhatsApp libre (Luis, 22/11): botón para escribirle a una clienta (al tutor si es menor), con un saludo que se puede borrar.
  // No se guarda nada. YP.whatsapp(contenedor, idClienta) pone el botón; pide el número antes, para que el toque abra WhatsApp directo.
  var WA_CACHE = {};
  function whatsapp(caja, id) {
    if (!caja) return;
    caja.innerHTML = '';
    if (!id) return;
    var a = document.createElement('a'); a.className = 'yp-wa'; a.target = '_blank'; a.rel = 'noopener';
    a.setAttribute('aria-disabled', 'true'); a.textContent = '💬 Enviar WhatsApp…';
    caja.appendChild(a);
    var k = String(id).toUpperCase();
    (WA_CACHE[k] || (WA_CACHE[k] = api('consent_wa_numero', { id: id, sesion: (leerSesion() || {}).token }).catch(function (x) { delete WA_CACHE[k]; throw x; }))).then(function (d) {
      if (caja.firstChild !== a) return;
      if (!d.wa) { a.textContent = 'Sin WhatsApp registrado'; return; }
      a.href = d.link; a.removeAttribute('aria-disabled');
      a.textContent = '💬 Enviar WhatsApp' + (d.menor ? ' a ' + (d.nombre || 'su tutor') + (d.parentesco ? ' (' + String(d.parentesco).toLowerCase() + ')' : ' (tutor)') : '');
    }).catch(function (x) { if (caja.firstChild === a) a.textContent = /acceso/i.test(x.message) ? 'WhatsApp: tu perfil no tiene acceso' : 'No se pudo cargar el WhatsApp'; });
  }

  // ── Correos (Luis, 26/12): botones @gmail.com, @outlook.com… debajo de cada campo de correo, y aviso si parece mal escrito (gmail.xom).
  // Se ponen solos en todo <input type="email">. Al tocar uno, el campo avisa con el evento 'yp-correo' (la nota lo usa para agregarlo).
  var DOMINIOS = ['gmail.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'yahoo.com', 'live.com'];
  var DOM_BIEN = DOMINIOS.concat(['yahoo.com.mx', 'live.com.mx', 'hotmail.es', 'outlook.es', 'yahoo.es', 'ymail.com', 'msn.com', 'me.com', 'mac.com', 'aol.com', 'proton.me', 'protonmail.com', 'prodigy.net.mx']);
  function distancia(a, b) {
    var f = [], i, j; for (j = 0; j <= b.length; j++) f[j] = j;
    for (i = 1; i <= a.length; i++) { var ant = f[0]; f[0] = i; for (j = 1; j <= b.length; j++) { var t = f[j]; f[j] = Math.min(f[j] + 1, f[j - 1] + 1, ant + (a[i - 1] === b[j - 1] ? 0 : 1)); ant = t; } }
    return f[b.length];
  }
  // Regresa el correo como probablemente era, o '' si se ve bien
  function correoDuda(correo) {
    var m = /^([^\s@]+)@([^\s@]+)$/.exec(String(correo || '').trim()); if (!m) return '';
    var d = m[2].toLowerCase(), mejor = '', min = 3;
    if (DOM_BIEN.indexOf(d) >= 0) return '';
    if (/^gmail(\.|$)/.test(d)) return m[1] + '@gmail.com';
    DOM_BIEN.forEach(function (x) { if (x.length < 8) return; var k = distancia(d, x); if (k < min) { min = k; mejor = x; } });
    return mejor ? m[1] + '@' + mejor : '';
  }
  function mejorarCorreo(inp) {
    if (inp._ypCorreo) return; inp._ypCorreo = true;
    if (!document.getElementById('yp-dom-css')) {
      var st = document.createElement('style'); st.id = 'yp-dom-css';
      st.textContent = '.yp-dom{display:flex;flex-wrap:wrap;gap:6px 5px;margin-top:6px}.yp-dom button{width:auto;margin:0;min-height:36px;padding:6px 8px;border:1px solid rgba(120,110,130,.35);border-radius:999px;background:transparent;color:inherit;font-family:inherit;font-size:12px;font-weight:600;line-height:1.2;cursor:pointer;box-shadow:none}'
        + '.yp-duda{display:flex;flex-wrap:wrap;align-items:center;gap:8px;width:100%;margin-top:6px;padding:9px 11px;border-radius:10px;background:#fff4d6;color:#5b4100;font-size:12.5px;font-weight:500;line-height:1.35;text-transform:none;letter-spacing:0}.yp-duda[hidden]{display:none}.yp-duda b{overflow-wrap:anywhere}.yp-duda button{width:auto;margin:0;min-height:36px;padding:6px 12px;border:1px solid #c79a2b;border-radius:999px;background:#fff;color:#5b4100;font-family:inherit;font-size:12.5px;font-weight:600;cursor:pointer;box-shadow:none}';
      document.head.appendChild(st);
    }
    var caja = document.createElement('div'), duda = document.createElement('div'), bien = '';
    caja.className = 'yp-dom'; duda.className = 'yp-duda'; duda.hidden = true; duda.setAttribute('role', 'status');
    caja.innerHTML = DOMINIOS.map(function (d) { return '<button type="button" data-d="' + d + '">@' + d + '</button>'; }).join('');
    var donde = inp.closest('.email-add-row') || inp;
    donde.insertAdjacentElement('afterend', caja); caja.insertAdjacentElement('afterend', duda);
    var avisa = function (n) { inp.dispatchEvent(new Event(n, { bubbles: true })); };
    var revisar = function () {
      var s = inp.hasAttribute('data-sin-duda') || inp.value.trim() === bien ? '' : correoDuda(inp.value);
      duda.hidden = !s; duda.innerHTML = '';
      if (!s) return;
      var t = document.createElement('span'), b1 = document.createElement('button'), b2 = document.createElement('button'), n = document.createElement('b');
      t.textContent = '¿Quisiste decir '; n.textContent = s; t.appendChild(n); t.appendChild(document.createTextNode('?'));
      b1.type = b2.type = 'button'; b1.textContent = 'Sí, corregir'; b2.textContent = 'No, así está bien';
      b1.onclick = function () { inp.value = s; avisa('input'); avisa('change'); };
      b2.onclick = function () { bien = inp.value.trim(); duda.hidden = true; };
      [t, b1, b2].forEach(function (x) { duda.appendChild(x); });
    };
    caja.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return; e.preventDefault();
      var antes = inp.value.trim().split('@')[0].replace(/\s+/g, '');
      if (!antes) { inp.focus(); duda.hidden = false; duda.textContent = 'Escribe primero lo que va antes de la @ y luego toca el botón.'; return; }
      inp.value = antes + '@' + b.getAttribute('data-d'); avisa('input'); avisa('change'); avisa('yp-correo');
    });
    inp.addEventListener('change', revisar);
    inp.addEventListener('input', function () { if (!duda.hidden) revisar(); });
  }
  function buscarCorreos() { [].slice.call(document.querySelectorAll('input[type=email]')).forEach(mejorarCorreo); }

  window.YP = { correoDuda: correoDuda, sesion: leerSesion, cambiar: function () { cerrar(''); }, puede: function (m) { return puede(leerSesion(), m); }, avance: avance, fotos: fotosDe, fotosLimpiar: fotosLimpiar, whatsapp: whatsapp };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { arrancar(); buscarFotos(); buscarCorreos(); }); else { arrancar(); buscarFotos(); buscarCorreos(); }
})();
